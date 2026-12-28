import {
  computeDepthOfFieldRange,
  computeExposureEvDelta,
  computeHyperfocalMeters,
  computeReciprocalSafeShutter,
  computeSensorCoCMm,
  kelvinToRgbGains,
} from './optics.ts';
import type {
  AspectRatioMode,
  CameraCapabilities,
  CameraHardwareLens,
  CaptureResultItem,
  ConcurrentCameraPair,
  LensId,
  LiveTelemetry,
  ManualCameraSettings,
  TapFocusResult,
} from './types.ts';

/**
 * Physically accurate Samsung Galaxy S24 (SM-S921B/U) camera array profile.
 * Used as the baseline hardware model on Web / Expo Go / Demo Mode and non-Android platforms.
 */
export const S24_LENS_PROFILES: Record<LensId, CameraHardwareLens> = {
  ultrawide: {
    id: 'ultrawide',
    label: 'Ultra Wide 13mm',
    cameraId: '2',
    logicalCameraId: '0',
    physicalCameraId: '2',
    facing: 'back',
    focalLengthMm: 2.2,
    equiv35mm: 13,
    aperture: 2.2,
    sensorWidthMm: 5.6,
    sensorHeightMm: 4.2,
    maxWidth: 4000,
    maxHeight: 3000,
    megapixels: 12.0,
    rawSupported: true,
    rawWidth: 4000,
    rawHeight: 3000,
    manualSensorSupported: true,
    isoRange: [50, 3200],
    exposureRangeSec: [1 / 12000, 30],
    minFocusDistanceMeters: 0.15,
    minFocusDistanceDiopters: 6.67,
    hyperfocalDistanceDiopters: 1.9,
    oisSupported: false,
    hardwareLevel: 'LEVEL_3',
    aeCompRangeEv: [-3.0, 3.0],
    aeCompStepEv: 0.1,
  },
  wide: {
    id: 'wide',
    label: 'Wide 24mm',
    cameraId: '0',
    logicalCameraId: '0',
    physicalCameraId: '5',
    facing: 'back',
    focalLengthMm: 5.4,
    equiv35mm: 24,
    aperture: 1.8,
    sensorWidthMm: 8.16,
    sensorHeightMm: 6.12,
    maxWidth: 8160,
    maxHeight: 6120,
    megapixels: 50.0,
    rawSupported: true,
    rawWidth: 4080,
    rawHeight: 3060,
    manualSensorSupported: true,
    isoRange: [50, 3200],
    exposureRangeSec: [1 / 12000, 30],
    minFocusDistanceMeters: 0.08,
    minFocusDistanceDiopters: 12.5,
    hyperfocalDistanceDiopters: 0.42,
    oisSupported: true,
    hardwareLevel: 'LEVEL_3',
    aeCompRangeEv: [-3.0, 3.0],
    aeCompStepEv: 0.1,
  },
  tele3x: {
    id: 'tele3x',
    label: 'Tele 3x 69mm',
    cameraId: '52',
    logicalCameraId: '0',
    physicalCameraId: '52',
    facing: 'back',
    focalLengthMm: 7.0,
    equiv35mm: 69,
    aperture: 2.4,
    sensorWidthMm: 3.65,
    sensorHeightMm: 2.74,
    maxWidth: 3648,
    maxHeight: 2736,
    megapixels: 10.0,
    rawSupported: true,
    rawWidth: 3648,
    rawHeight: 2736,
    manualSensorSupported: true,
    isoRange: [50, 3200],
    exposureRangeSec: [1 / 12000, 30],
    minFocusDistanceMeters: 0.25,
    minFocusDistanceDiopters: 4.0,
    hyperfocalDistanceDiopters: 0.15,
    oisSupported: true,
    hardwareLevel: 'LEVEL_3',
    aeCompRangeEv: [-3.0, 3.0],
    aeCompStepEv: 0.1,
  },
  front: {
    id: 'front',
    label: 'Front 26mm',
    cameraId: '1',
    logicalCameraId: '1',
    physicalCameraId: null,
    facing: 'front',
    focalLengthMm: 3.3,
    equiv35mm: 26,
    aperture: 2.2,
    sensorWidthMm: 4.54,
    sensorHeightMm: 3.42,
    maxWidth: 4000,
    maxHeight: 3000,
    megapixels: 12.0,
    rawSupported: true,
    rawWidth: 4000,
    rawHeight: 3000,
    manualSensorSupported: true,
    isoRange: [50, 3200],
    exposureRangeSec: [1 / 12000, 0.25],
    minFocusDistanceMeters: 0.15,
    minFocusDistanceDiopters: 6.67,
    hyperfocalDistanceDiopters: 0.78,
    oisSupported: false,
    hardwareLevel: 'FULL',
    aeCompRangeEv: [-3.0, 3.0],
    aeCompStepEv: 0.1,
  },
};

export const S24_CONCURRENT_PAIRS: ConcurrentCameraPair[] = [
  {
    id: 'wide+front',
    primaryLensId: 'wide',
    secondaryLensId: 'front',
    primaryCameraId: '0',
    secondaryCameraId: '1',
    mode: 'concurrent_device',
    logicalCameraId: null,
    label: 'Wide 24mm + Front 26mm (Dual Device)',
  },
  {
    id: 'wide+ultrawide',
    primaryLensId: 'wide',
    secondaryLensId: 'ultrawide',
    primaryCameraId: '5',
    secondaryCameraId: '2',
    mode: 'logical_substream',
    logicalCameraId: '0',
    label: 'Wide 24mm + Ultra Wide 13mm (Multi-Cam)',
  },
  {
    id: 'wide+tele3x',
    primaryLensId: 'wide',
    secondaryLensId: 'tele3x',
    primaryCameraId: '5',
    secondaryCameraId: '52',
    mode: 'logical_substream',
    logicalCameraId: '0',
    label: 'Wide 24mm + Tele 3x 69mm (Multi-Cam)',
  },
];

export const S24_SIMULATED_CAPABILITIES: CameraCapabilities = {
  platform: 'simulator',
  isSimulated: true,
  deviceManufacturer: 'Samsung',
  deviceModel: 'Galaxy S24 (Simulated Optical Profile)',
  isGalaxyS24Family: true,
  apiLevel: 35,
  hardwareLevel: 'LEVEL_3',
  supportsRaw: true,
  supportsManualSensor: true,
  supportsConcurrentCameras: true,
  lenses: [
    S24_LENS_PROFILES.ultrawide,
    S24_LENS_PROFILES.wide,
    S24_LENS_PROFILES.tele3x,
    S24_LENS_PROFILES.front,
  ],
  concurrentPairs: S24_CONCURRENT_PAIRS,
};

export const DEFAULT_MANUAL_SETTINGS: ManualCameraSettings = {
  lensId: 'wide',
  secondaryLensId: null,
  concurrentMode: false,
  concurrentLayout: 'pip',
  iso: null,
  shutterSpeedSec: null,
  evCompensation: 0,
  focusDistanceMeters: null,
  whiteBalanceKelvin: null,
  whiteBalanceTint: 0,
  oisEnabled: true,
  noiseReductionMode: 'high_quality',
  edgeMode: 'fast',
  captureFormat: 'raw_plus_jpeg',
  bracketingMode: 'off',
  aspectRatio: '4:3',
  styleCategory: 'street',
};

/**
 * Pure-TS UTF-8 encoder (works identically on Web, React Native Hermes, and Node.js without TextEncoder).
 */
function encodeUtf8(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + (((code - 0xd800) << 10) | (next - 0xdc00));
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(out);
}

/**
 * Pure-TS FIPS 180-4 SHA-256 hex digest (zero Node/browser runtime dependencies).
 */
export function sha256Hex(input: string): string {
  const bytes = encodeUtf8(input);
  const k = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (v: number, n: number) => (v >>> n) | (v << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + k[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

function cropDimensionsForAspect(
  baseWidth: number,
  baseHeight: number,
  aspect: AspectRatioMode,
): { width: number; height: number } {
  const ratio = aspect === '16:9' ? 16 / 9 : aspect === '3:2' ? 3 / 2 : aspect === '1:1' ? 1 : 4 / 3;
  const currentRatio = baseWidth / baseHeight;
  if (Math.abs(currentRatio - ratio) < 0.02) {
    return { width: baseWidth, height: baseHeight };
  }
  if (ratio > currentRatio) {
    return { width: baseWidth, height: Math.round(baseWidth / ratio) };
  }
  return { width: Math.round(baseHeight * ratio), height: baseHeight };
}

/**
 * Real-time Galaxy S24 optical telemetry & capture simulator.
 * Responds dynamically to ISO, shutter speed, EV compensation, focus distance, Kelvin/Tint WB,
 * lens optics, and ambient scene brightness (`sceneEv100`).
 */
export class S24OpticalSimulator {
  private settings: ManualCameraSettings = { ...DEFAULT_MANUAL_SETTINGS };
  private sceneEv100 = 11.5; // Overcast urban daylight (~São Paulo street daylight)
  private subjectDistanceMeters = 2.5;
  private tapPoint: TapFocusResult = { x: 0.5, y: 0.5, lockAe: false };
  private frameCounter = 0;
  private captureSeq = 0;

  getCapabilities(): CameraCapabilities {
    return S24_SIMULATED_CAPABILITIES;
  }

  getSettings(): ManualCameraSettings {
    return { ...this.settings };
  }

  setSceneBrightnessEv100(ev100: number): void {
    this.sceneEv100 = Math.min(18, Math.max(-4, ev100));
  }

  setSubjectDistanceMeters(meters: number): void {
    this.subjectDistanceMeters = Math.max(0.08, meters);
  }

  applySettings(patch: Partial<ManualCameraSettings>): ManualCameraSettings {
    const lens = S24_LENS_PROFILES[patch.lensId ?? this.settings.lensId] ?? S24_LENS_PROFILES.wide;
    const merged: ManualCameraSettings = {
      ...this.settings,
      ...patch,
      lensId: lens.id,
    };

    if (merged.iso !== null) {
      merged.iso = Math.round(Math.min(lens.isoRange[1], Math.max(lens.isoRange[0], merged.iso)));
    }
    if (merged.shutterSpeedSec !== null) {
      merged.shutterSpeedSec = Math.min(
        lens.exposureRangeSec[1],
        Math.max(lens.exposureRangeSec[0], merged.shutterSpeedSec),
      );
    }
    merged.evCompensation = Math.min(3, Math.max(-3, merged.evCompensation));
    if (merged.whiteBalanceKelvin !== null) {
      merged.whiteBalanceKelvin = Math.round(Math.min(10000, Math.max(2200, merged.whiteBalanceKelvin)));
    }
    merged.whiteBalanceTint = Math.min(50, Math.max(-50, merged.whiteBalanceTint));

    this.settings = merged;
    return this.getSettings();
  }

  setTapFocusAndMeter(x: number, y: number, lockAe: boolean = false): TapFocusResult {
    this.tapPoint = {
      x: Math.min(1, Math.max(0, x)),
      y: Math.min(1, Math.max(0, y)),
      lockAe,
    };
    return { ...this.tapPoint };
  }

  /**
   * Computes a realistic live telemetry snapshot including 64-bin Luma + RGB histograms,
   * Zebra highlight clipping %, shadow crushing %, Sobel focus sharpness score, and DOF metrics.
   */
  sampleTelemetry(nowMs: number = Date.now()): LiveTelemetry {
    this.frameCounter += 1;
    const lens = S24_LENS_PROFILES[this.settings.lensId] ?? S24_LENS_PROFILES.wide;
    const cocMm = computeSensorCoCMm(lens.sensorWidthMm, lens.sensorHeightMm);
    const hyperfocalMeters = computeHyperfocalMeters(lens.focalLengthMm, lens.aperture, cocMm);

    // Solve Auto Exposure when ISO or shutter is null
    const targetMeterEv = this.sceneEv100 - this.settings.evCompensation;
    let effectiveIso: number;
    let effectiveShutterSec: number;

    if (this.settings.iso !== null && this.settings.shutterSpeedSec !== null) {
      effectiveIso = this.settings.iso;
      effectiveShutterSec = this.settings.shutterSpeedSec;
    } else if (this.settings.iso !== null && this.settings.shutterSpeedSec === null) {
      effectiveIso = this.settings.iso;
      const idealShutter =
        (lens.aperture * lens.aperture) / (Math.pow(2, targetMeterEv) * (effectiveIso / 100));
      effectiveShutterSec = Math.min(
        lens.exposureRangeSec[1],
        Math.max(lens.exposureRangeSec[0], idealShutter),
      );
    } else if (this.settings.iso === null && this.settings.shutterSpeedSec !== null) {
      effectiveShutterSec = this.settings.shutterSpeedSec;
      const idealIso =
        (100 * (lens.aperture * lens.aperture)) / (effectiveShutterSec * Math.pow(2, targetMeterEv));
      effectiveIso = Math.round(Math.min(lens.isoRange[1], Math.max(lens.isoRange[0], idealIso)));
    } else {
      // Full Auto AE prioritizes safe handheld shutter and low ISO
      const baseShutter = computeReciprocalSafeShutter(lens.equiv35mm, this.settings.oisEnabled && lens.oisSupported);
      const isoAtBase = (100 * (lens.aperture * lens.aperture)) / (baseShutter * Math.pow(2, targetMeterEv));
      if (isoAtBase < lens.isoRange[0]) {
        effectiveIso = lens.isoRange[0];
        effectiveShutterSec = Math.min(
          lens.exposureRangeSec[1],
          Math.max(
            lens.exposureRangeSec[0],
            (lens.aperture * lens.aperture) / (Math.pow(2, targetMeterEv) * (effectiveIso / 100)),
          ),
        );
      } else {
        effectiveIso = Math.round(Math.min(lens.isoRange[1], Math.max(lens.isoRange[0], isoAtBase)));
        effectiveShutterSec = Math.min(
          lens.exposureRangeSec[1],
          Math.max(
            lens.exposureRangeSec[0],
            (lens.aperture * lens.aperture) / (Math.pow(2, targetMeterEv) * (effectiveIso / 100)),
          ),
        );
      }
    }

    const exposureDeltaEv = computeExposureEvDelta(
      effectiveIso,
      effectiveShutterSec,
      lens.aperture,
      this.sceneEv100,
    );

    const effectiveKelvin = this.settings.whiteBalanceKelvin ?? 5500;
    const wbGains = kelvinToRgbGains(effectiveKelvin, this.settings.whiteBalanceTint);
    const meanGain = (wbGains.r + wbGains.gEven + wbGains.b) / 3;
    const rShiftEv = Math.log2(wbGains.r / meanGain);
    const gShiftEv = Math.log2(wbGains.gEven / meanGain);
    const bShiftEv = Math.log2(wbGains.b / meanGain);

    // Subtle organic shimmer for live viewfinder feeling (bounded to ±0.03 EV)
    const shimmer = Math.sin(this.frameCounter * 0.35) * 0.025;
    const noiseSpread = 1 + Math.max(0, Math.log2(effectiveIso / 100)) * 0.06;

    const buildChannelHistogram = (channelEvShift: number): { bins: number[]; clipPct: number; crushPct: number; mean: number } => {
      const raw = new Array<number>(64).fill(0);
      const totalShift = (exposureDeltaEv + channelEvShift + shimmer) * 7.2;

      // Realistic urban/landscape scene with shadow, midtone, and highlight lobes
      const lobes = [
        { center: 16 + totalShift, sigma: 6.2 * noiseSpread, weight: 0.38 },
        { center: 31 + totalShift, sigma: 8.5 * noiseSpread, weight: 0.85 },
        { center: 47 + totalShift, sigma: 6.0 * noiseSpread, weight: 0.42 },
      ];

      let totalMass = 0;
      let weightedBinSum = 0;
      for (let i = 0; i < 64; i++) {
        let density = 0;
        for (const lobe of lobes) {
          const dist = i - lobe.center;
          density += lobe.weight * Math.exp(-(dist * dist) / (2 * lobe.sigma * lobe.sigma));
        }
        // Accumulate out-of-range energy into the clipping/crushing edge bins (0 and 63)
        if (i === 0) {
          for (let under = -24; under < 0; under++) {
            for (const lobe of lobes) {
              const dist = under - lobe.center;
              density += lobe.weight * Math.exp(-(dist * dist) / (2 * lobe.sigma * lobe.sigma));
            }
          }
        } else if (i === 63) {
          for (let over = 64; over <= 88; over++) {
            for (const lobe of lobes) {
              const dist = over - lobe.center;
              density += lobe.weight * Math.exp(-(dist * dist) / (2 * lobe.sigma * lobe.sigma));
            }
          }
        }
        raw[i] = density;
        totalMass += density;
        weightedBinSum += density * (i / 63);
      }

      const safeTotal = Math.max(1e-6, totalMass);
      const peak = Math.max(1e-6, ...raw);
      const bins = raw.map((v) => Math.round((v / peak) * 1000) / 1000);
      const clipPct = Math.round(((raw[62] + raw[63]) / safeTotal) * 10000) / 100;
      const crushPct = Math.round(((raw[0] + raw[1]) / safeTotal) * 10000) / 100;
      const mean = Math.round((weightedBinSum / safeTotal) * 1000) / 1000;

      return { bins, clipPct, crushPct, mean };
    };

    const red = buildChannelHistogram(rShiftEv);
    const green = buildChannelHistogram(gShiftEv);
    const blue = buildChannelHistogram(bShiftEv);
    const luma = buildChannelHistogram(0);

    // Focus sharpness score (0..100): peaks when focused near subject distance or within DOF
    const focusDistanceMeters = this.settings.focusDistanceMeters ?? this.subjectDistanceMeters;
    const dof = computeDepthOfFieldRange(focusDistanceMeters, hyperfocalMeters);

    let focusSharpnessScore: number;
    if (this.settings.focusDistanceMeters === null) {
      // Continuous AF locked near subject with slight tap offset micro-variation
      focusSharpnessScore = 88.5 + Math.cos(this.frameCounter * 0.25) * 1.8;
    } else {
      const targetDiopter = 1 / this.subjectDistanceMeters;
      const currentDiopter = Number.isFinite(focusDistanceMeters) && focusDistanceMeters > 0
        ? 1 / focusDistanceMeters
        : 0;
      const diopterErr = Math.abs(targetDiopter - currentDiopter);
      focusSharpnessScore = 94 * Math.exp(-diopterErr * 1.35) + 6;
    }

    const safeShutter = computeReciprocalSafeShutter(
      lens.equiv35mm,
      this.settings.oisEnabled && lens.oisSupported,
    );

    return {
      timestampMs: nowMs,
      lensId: lens.id,
      lumaHistogram: luma.bins,
      redHistogram: red.bins,
      greenHistogram: green.bins,
      blueHistogram: blue.bins,
      highlightClippingPct: luma.clipPct,
      shadowCrushingPct: luma.crushPct,
      focusSharpnessScore: Math.round(Math.min(100, Math.max(0, focusSharpnessScore)) * 10) / 10,
      meanLuma: luma.mean,
      effectiveIso,
      effectiveShutterSec,
      effectiveAperture: lens.aperture,
      effectiveKelvin,
      focusDistanceMeters,
      hyperfocalMeters: Math.round(hyperfocalMeters * 1000) / 1000,
      estimatedEv100: Math.round(this.sceneEv100 * 100) / 100,
      exposureDeltaEv: Math.round(exposureDeltaEv * 100) / 100,
      dofNearMeters: Math.round(dof.nearMeters * 1000) / 1000,
      dofFarMeters: dof.farMeters === 'infinity' ? 'infinity' : Math.round(dof.farMeters * 1000) / 1000,
      handheldRisk: effectiveShutterSec > safeShutter * 1.05,
    };
  }

  /**
   * Simulates capturing still image(s) respecting `captureFormat`, `bracketingMode`,
   * `aspectRatio`, and `concurrentMode`, returning realistic items with SHA-256 hex digests.
   */
  capturePhoto(now: Date = new Date()): CaptureResultItem[] {
    this.captureSeq += 1;
    const telemetry = this.sampleTelemetry(now.getTime());
    const primaryLens = S24_LENS_PROFILES[this.settings.lensId] ?? S24_LENS_PROFILES.wide;
    const capturedAtIso = now.toISOString();
    const groupId = `sim-grp-${now.getTime()}-${this.captureSeq}`;

    const evOffsets =
      this.settings.bracketingMode === 'aeb_2ev'
        ? [-2, 0, 2]
        : this.settings.bracketingMode === 'aeb_1ev'
          ? [-1, 0, 1]
          : [0];

    const formats: Array<'jpeg' | 'raw_dng'> =
      this.settings.captureFormat === 'raw_plus_jpeg'
        ? ['raw_dng', 'jpeg']
        : this.settings.captureFormat === 'raw_dng'
          ? ['raw_dng']
          : ['jpeg'];

    const items: CaptureResultItem[] = [];

    const pushAsset = (
      lens: CameraHardwareLens,
      format: 'jpeg' | 'raw_dng',
      evOffset: number,
      idx: number,
    ) => {
      const baseW = format === 'raw_dng' && lens.rawWidth ? lens.rawWidth : lens.maxWidth;
      const baseH = format === 'raw_dng' && lens.rawHeight ? lens.rawHeight : lens.maxHeight;
      const dims =
        format === 'raw_dng'
          ? { width: baseW, height: baseH }
          : cropDimensionsForAspect(baseW, baseH, this.settings.aspectRatio);

      const shutterForEv = Math.min(
        lens.exposureRangeSec[1],
        Math.max(lens.exposureRangeSec[0], telemetry.effectiveShutterSec * Math.pow(2, evOffset)),
      );

      const ext = format === 'raw_dng' ? 'dng' : 'jpg';
      const evSlug = evOffset > 0 ? `_p${evOffset}ev` : evOffset < 0 ? `_m${Math.abs(evOffset)}ev` : '';
      const filename = `OBT_${now.getTime()}_${this.captureSeq}_${lens.id}${evSlug}_${idx}.${ext}`;
      const filePath = `/simulated/obtura-captures/${filename}`;

      // Realistic file sizes: ~16-bit DNG ~1.5 bytes/px; high-quality JPEG ~0.32 bytes/px
      const pixels = dims.width * dims.height;
      const sizeBytes = Math.round(format === 'raw_dng' ? pixels * 1.55 : pixels * 0.34);

      const digestInput = JSON.stringify({
        filename,
        lensId: lens.id,
        format,
        dims,
        iso: telemetry.effectiveIso,
        shutterForEv,
        kelvin: this.settings.whiteBalanceKelvin,
        evOffset,
        capturedAtIso,
      });

      items.push({
        id: `sim-${this.captureSeq}-${lens.id}-${format}-${idx}`,
        uri: `obtura-sim://captures/${filename}`,
        filePath,
        format,
        mimeType: format === 'raw_dng' ? 'image/x-adobe-dng' : 'image/jpeg',
        lensId: lens.id,
        width: dims.width,
        height: dims.height,
        sizeBytes,
        sha256: sha256Hex(digestInput),
        iso: telemetry.effectiveIso,
        shutterSpeedSec: shutterForEv,
        aperture: lens.aperture,
        focalLengthMm: lens.focalLengthMm,
        equiv35mm: lens.equiv35mm,
        whiteBalanceKelvin: this.settings.whiteBalanceKelvin,
        evOffset,
        capturedAtIso,
        groupId,
        simulated: true,
      });
    };

    let idx = 0;
    for (const evOffset of evOffsets) {
      for (const fmt of formats) {
        pushAsset(primaryLens, fmt, evOffset, idx++);
      }
    }

    if (this.settings.concurrentMode && this.settings.secondaryLensId) {
      const secondaryLens = S24_LENS_PROFILES[this.settings.secondaryLensId];
      if (secondaryLens && secondaryLens.id !== primaryLens.id) {
        pushAsset(secondaryLens, 'jpeg', 0, idx++);
      }
    }

    return items;
  }
}

export const defaultSimulator = new S24OpticalSimulator();
