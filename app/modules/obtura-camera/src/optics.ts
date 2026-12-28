/**
 * Pure optical & photographic exposure math utilities for Obtura.
 * Used identically by the Galaxy S24 UI HUD, photography school exercises, and optical simulator.
 */

const FULL_FRAME_COC_MM = 0.03;

/**
 * Computes the sensor Circle of Confusion (CoC) in millimeters using the Zeiss d/1500 formula.
 */
export function computeSensorCoCMm(sensorWidthMm: number, sensorHeightMm: number): number {
  const diagonal = Math.hypot(Math.max(0.1, sensorWidthMm), Math.max(0.1, sensorHeightMm));
  return diagonal / 1500;
}

/**
 * Computes hyperfocal distance in meters:
 *   H = (f^2 / (N * c) + f) / 1000
 *
 * @param focalLengthMm Physical focal length in millimeters
 * @param aperture Lens f-number (e.g. 1.8, 2.2, 2.4, 8)
 * @param sensorCoCMm Circle of confusion in millimeters (defaults to 0.03mm full-frame standard)
 */
export function computeHyperfocalMeters(
  focalLengthMm: number,
  aperture: number,
  sensorCoCMm: number = FULL_FRAME_COC_MM,
): number {
  const f = Math.max(0.1, focalLengthMm);
  const n = Math.max(0.5, aperture);
  const c = Math.max(0.0005, sensorCoCMm);
  const hyperfocalMm = (f * f) / (n * c) + f;
  return hyperfocalMm / 1000;
}

/**
 * Computes near and far Depth of Field limits in meters for a given focus distance and hyperfocal distance.
 * When focused at or beyond the hyperfocal distance (or Infinity), `farMeters` is `'infinity'`.
 */
export function computeDepthOfFieldRange(
  focusMeters: number,
  hyperfocalMeters: number,
): { nearMeters: number; farMeters: number | 'infinity' } {
  const h = Math.max(0.01, hyperfocalMeters);
  if (!Number.isFinite(focusMeters) || focusMeters <= 0) {
    return {
      nearMeters: h,
      farMeters: 'infinity',
    };
  }

  const nearMeters = (h * focusMeters) / (h + focusMeters);
  if (focusMeters >= h - 1e-9) {
    return {
      nearMeters,
      farMeters: 'infinity',
    };
  }

  const farMeters = (h * focusMeters) / (h - focusMeters);
  return {
    nearMeters,
    farMeters,
  };
}

/**
 * Tanner Helland Planckian locus RGB approximation normalized to 0..1.
 */
function planckianRgb(kelvin: number): [number, number, number] {
  const temp = kelvin / 100;

  let red: number;
  if (temp <= 66) {
    red = 255;
  } else {
    red = Math.min(255, Math.max(0, 329.698727446 * Math.pow(temp - 60, -0.1332047592)));
  }

  let green: number;
  if (temp <= 66) {
    green = Math.min(255, Math.max(0, 99.4708025861 * Math.log(temp) - 161.1195681661));
  } else {
    green = Math.min(255, Math.max(0, 288.1221695283 * Math.pow(temp - 60, -0.0755148492)));
  }

  let blue: number;
  if (temp >= 66) {
    blue = 255;
  } else if (temp <= 19) {
    blue = 0;
  } else {
    blue = Math.min(255, Math.max(0, 138.5177312231 * Math.log(temp - 10) - 305.0447927307));
  }

  return [red / 255, green / 255, blue / 255];
}

/**
 * Converts a manual White Balance Kelvin setting (2200K–10000K) and green/magenta Tint (-50..+50)
 * into Camera2 `RggbChannelVector`-compatible RGB channel gains.
 *
 * Mirrors `ProCameraController.kelvinToRggbChannelVector` on Android:
 * - 5500K, tint 0 -> neutral `{ r: 1, gEven: 1, gOdd: 1, b: 1 }`
 * - 2800K (tungsten WB) -> boosts blue relative to red (cooler in daylight, neutral under tungsten)
 * - 8000K (shade WB) -> boosts red relative to blue (warmer in daylight, neutral in shade)
 * - Positive tint (magenta) reduces green gain; negative tint (green) boosts green gain.
 */
export function kelvinToRgbGains(
  kelvin: number,
  tint: number = 0,
): { r: number; gEven: number; gOdd: number; b: number } {
  const clampedK = Math.min(10000, Math.max(2200, kelvin));
  const clampedTint = Math.min(50, Math.max(-50, tint));

  const [ir, ig, ib] = planckianRgb(clampedK);
  const [rr, rg, rb] = planckianRgb(5500);

  const invR = rr / Math.max(0.05, ir);
  const invG = rg / Math.max(0.05, ig);
  const invB = rb / Math.max(0.05, ib);

  const tintScale = Math.pow(2, -clampedTint / 100);
  const rawR = invR / invG;
  const rawG = 1.0 * tintScale;
  const rawB = invB / invG;

  const minChannel = Math.max(0.25, Math.min(rawR, rawG, rawB));
  const clampGain = (v: number) => Math.round(Math.min(4, Math.max(0.5, v / minChannel)) * 10000) / 10000;

  const g = clampGain(rawG);
  return {
    r: clampGain(rawR),
    gEven: g,
    gOdd: g,
    b: clampGain(rawB),
  };
}

/**
 * Formats a shutter speed duration in seconds into a photographer-friendly label:
 * e.g. `1/4000s`, `1/250s`, `1/60s`, `1/2s`, `0.8s`, `1.5s`, `4s`, `30s`.
 */
export function formatShutterSpeed(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return 'Auto';

  if (sec < 0.55) {
    const denom = Math.max(1, Math.round(1 / sec));
    return `1/${denom}s`;
  }

  if (sec < 1) {
    return `${Math.round(sec * 10) / 10}s`;
  }

  const rounded = Math.round(sec * 10) / 10;
  if (Math.abs(rounded - Math.round(rounded)) < 0.05) {
    return `${Math.round(rounded)}s`;
  }
  return `${rounded.toFixed(1)}s`;
}

/**
 * Computes the slowest handheld shutter speed (in seconds) that avoids camera shake
 * using the reciprocal focal length rule (`1 / equiv35mm`), granting 2 conservative stops
 * (4x slower, capped at 0.5s) when Optical Image Stabilization (OIS) is active.
 */
export function computeReciprocalSafeShutter(equiv35mm: number, oisEnabled: boolean): number {
  const safeFocal = Math.max(1, equiv35mm);
  const baseShutter = 1 / safeFocal;
  if (!oisEnabled) {
    return baseShutter;
  }
  return Math.min(0.5, baseShutter * 4);
}

/**
 * Computes exposure deviation in EV stops relative to the ambient scene luminance (`targetEv100`).
 *
 * Positive values (`+EV`) mean the selected ISO/shutter/aperture overexposes the scene (brighter);
 * negative values (`-EV`) mean underexposure (darker); `0` means metered exposure matches `targetEv100`.
 */
export function computeExposureEvDelta(
  iso: number,
  shutterSec: number,
  aperture: number,
  targetEv100: number,
): number {
  const safeIso = Math.max(1, iso);
  const safeShutter = Math.max(1e-7, shutterSec);
  const safeAperture = Math.max(0.5, aperture);

  const cameraEv100 = Math.log2((safeAperture * safeAperture) / safeShutter) - Math.log2(safeIso / 100);
  return targetEv100 - cameraEv100;
}
