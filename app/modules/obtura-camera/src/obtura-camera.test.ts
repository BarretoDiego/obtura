import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, test } from 'node:test';
import {
  DEFAULT_MANUAL_SETTINGS,
  S24_LENS_PROFILES,
  S24OpticalSimulator,
  applyCameraSettings,
  capturePhoto,
  computeDepthOfFieldRange,
  computeExposureEvDelta,
  computeHyperfocalMeters,
  computeReciprocalSafeShutter,
  computeSensorCoCMm,
  formatShutterSpeed,
  getCameraCapabilities,
  isNativeCamera2Available,
  kelvinToRgbGains,
  setTapFocusAndMeter,
  sha256Hex,
  startTelemetryStream,
} from './index.ts';

describe('Optics & Photographic Math', () => {
  test('computeHyperfocalMeters matches exact hyperfocal equation for full-frame and S24 Wide', () => {
    // Full-frame 24mm f/8 (default CoC 0.03mm): (576 / 0.24 + 24) / 1000 = 2.424m
    const ff24 = computeHyperfocalMeters(24, 8);
    assert.ok(Math.abs(ff24 - 2.424) < 0.001, `Expected ~2.424m, got ${ff24}`);

    // Galaxy S24 Wide 5.4mm f/1.8 with sensor diagonal CoC (d/1500)
    const s24Wide = S24_LENS_PROFILES.wide;
    const coc = computeSensorCoCMm(s24Wide.sensorWidthMm, s24Wide.sensorHeightMm);
    const s24H = computeHyperfocalMeters(s24Wide.focalLengthMm, s24Wide.aperture, coc);
    assert.ok(s24H > 2.0 && s24H < 3.0, `Expected S24 wide hyperfocal ~2.4m, got ${s24H}`);
  });

  test('computeDepthOfFieldRange handles near focus, hyperfocal focus, and infinity', () => {
    const H = 2.4;

    // Focused at hyperfocal distance -> near is H/2, far is infinity
    const atH = computeDepthOfFieldRange(H, H);
    assert.ok(Math.abs(atH.nearMeters - 1.2) < 1e-6);
    assert.equal(atH.farMeters, 'infinity');

    // Focused closer than hyperfocal (1.2m) -> near = 0.8m, far = 2.4m
    const closer = computeDepthOfFieldRange(1.2, H);
    assert.ok(Math.abs(closer.nearMeters - 0.8) < 1e-6);
    assert.equal(typeof closer.farMeters, 'number');
    assert.ok(Math.abs((closer.farMeters as number) - 2.4) < 1e-6);

    // Focused at infinity -> near = H, far = infinity
    const inf = computeDepthOfFieldRange(Number.POSITIVE_INFINITY, H);
    assert.ok(Math.abs(inf.nearMeters - H) < 1e-6);
    assert.equal(inf.farMeters, 'infinity');
  });

  test('kelvinToRgbGains produces neutral daylight at 5500K, blue boost at 2800K, red boost at 8000K, and tint shift', () => {
    const daylight = kelvinToRgbGains(5500, 0);
    assert.ok(Math.abs(daylight.r - 1.0) < 0.01);
    assert.ok(Math.abs(daylight.gEven - 1.0) < 0.01);
    assert.equal(daylight.gEven, daylight.gOdd);
    assert.ok(Math.abs(daylight.b - 1.0) < 0.01);

    const tungsten = kelvinToRgbGains(2800, 0);
    assert.ok(tungsten.b > tungsten.r, `2800K WB should boost blue over red: ${JSON.stringify(tungsten)}`);

    const shade = kelvinToRgbGains(8000, 0);
    assert.ok(shade.r > shade.b, `8000K WB should boost red over blue: ${JSON.stringify(shade)}`);

    const greenTint = kelvinToRgbGains(5500, -30);
    const magentaTint = kelvinToRgbGains(5500, 30);
    assert.ok(
      greenTint.gEven / greenTint.r > magentaTint.gEven / magentaTint.r,
      'Negative tint should raise green relative to red compared to positive magenta tint',
    );
  });

  test('formatShutterSpeed formats fast fractions, half-second, decimals, and long exposures cleanly', () => {
    assert.equal(formatShutterSpeed(1 / 4000), '1/4000s');
    assert.equal(formatShutterSpeed(1 / 250), '1/250s');
    assert.equal(formatShutterSpeed(1 / 60), '1/60s');
    assert.equal(formatShutterSpeed(0.5), '1/2s');
    assert.equal(formatShutterSpeed(0.8), '0.8s');
    assert.equal(formatShutterSpeed(1.5), '1.5s');
    assert.equal(formatShutterSpeed(4), '4s');
    assert.equal(formatShutterSpeed(30), '30s');
  });

  test('computeReciprocalSafeShutter enforces 1/equiv35mm and extends safely with OIS', () => {
    const teleNoOis = computeReciprocalSafeShutter(69, false);
    const teleOis = computeReciprocalSafeShutter(69, true);
    assert.ok(Math.abs(teleNoOis - 1 / 69) < 1e-6);
    assert.ok(teleOis > teleNoOis * 3.5 && teleOis <= 0.5);

    // Ultra-wide with OIS should still cap safely at 0.5s
    const ultraOis = computeReciprocalSafeShutter(13, true);
    assert.ok(ultraOis <= 0.5);
  });

  test('computeExposureEvDelta obeys Sunny 16 and +1/-1 EV sign conventions', () => {
    // Sunny 16: EV100 = 15 at f/16, 1/125s, ISO 100
    const sunnyDelta = computeExposureEvDelta(100, 1 / 125, 16, 15);
    assert.ok(Math.abs(sunnyDelta) < 0.05, `Expected ~0 EV delta on Sunny 16, got ${sunnyDelta}`);

    // Doubling ISO to 200 -> +1 stop overexposed
    const overIso = computeExposureEvDelta(200, 1 / 125, 16, 15);
    assert.ok(Math.abs(overIso - 1.0) < 0.05, `Expected +1 EV, got ${overIso}`);

    // Halving shutter time to 1/250s -> -1 stop underexposed
    const underShutter = computeExposureEvDelta(100, 1 / 250, 16, 15);
    assert.ok(Math.abs(underShutter + 1.0) < 0.05, `Expected -1 EV, got ${underShutter}`);
  });
});

describe('Galaxy S24 Optical Simulator & Telemetry', () => {
  test('responds realistically to ISO, shutter speed, and EV compensation changes', () => {
    const sim = new S24OpticalSimulator();
    sim.setSceneBrightnessEv100(11.0);

    // Baseline metered exposure (~0 EV)
    sim.applySettings({ lensId: 'wide', iso: 100, shutterSpeedSec: 1 / 640 });
    const base = sim.sampleTelemetry(1000);
    assert.equal(base.lumaHistogram.length, 64);
    assert.equal(base.redHistogram.length, 64);
    assert.equal(base.greenHistogram.length, 64);
    assert.equal(base.blueHistogram.length, 64);

    // Overexpose heavily (high ISO + slow shutter) -> higher mean luma and highlight clipping (Zebra)
    sim.applySettings({ iso: 3200, shutterSpeedSec: 1 / 30 });
    const bright = sim.sampleTelemetry(2000);
    assert.ok(bright.meanLuma > base.meanLuma + 0.25, 'Overexposure must increase meanLuma');
    assert.ok(
      bright.highlightClippingPct > base.highlightClippingPct,
      `Expected Zebra clipping to rise (${bright.highlightClippingPct}% vs ${base.highlightClippingPct}%)`,
    );

    // Underexpose heavily (low ISO + very fast shutter) -> lower mean luma and shadow crushing
    sim.applySettings({ iso: 50, shutterSpeedSec: 1 / 12000 });
    const dark = sim.sampleTelemetry(3000);
    assert.ok(dark.meanLuma < base.meanLuma - 0.15, 'Underexposure must decrease meanLuma');
    assert.ok(
      dark.shadowCrushingPct > base.shadowCrushingPct,
      `Expected shadow crush to rise (${dark.shadowCrushingPct}% vs ${base.shadowCrushingPct}%)`,
    );

    // Auto mode with +2 EV vs -2 EV compensation shifts brightness cleanly
    sim.applySettings({ iso: null, shutterSpeedSec: null, evCompensation: -2.0 });
    const autoDark = sim.sampleTelemetry(4000);
    sim.applySettings({ iso: null, shutterSpeedSec: null, evCompensation: 2.0 });
    const autoBright = sim.sampleTelemetry(5000);
    assert.ok(autoBright.meanLuma > autoDark.meanLuma + 0.15);
  });

  test('manual focus sharpness peaks at subject distance and drops when defocused', () => {
    const sim = new S24OpticalSimulator();
    sim.setSubjectDistanceMeters(2.0);

    sim.applySettings({ focusDistanceMeters: 2.0 });
    const sharp = sim.sampleTelemetry(1000);

    sim.applySettings({ focusDistanceMeters: 0.2 });
    const blurred = sim.sampleTelemetry(2000);

    assert.ok(
      sharp.focusSharpnessScore > blurred.focusSharpnessScore + 30,
      `Expected focused sharpness (${sharp.focusSharpnessScore}) >> blurred (${blurred.focusSharpnessScore})`,
    );
  });

  test('capturePhoto generates valid SHA-256 items for RAW+JPEG, AEB bracketing, and concurrent dual lens', () => {
    const sim = new S24OpticalSimulator();
    sim.applySettings({
      lensId: 'wide',
      secondaryLensId: 'ultrawide',
      concurrentMode: true,
      captureFormat: 'raw_plus_jpeg',
      bracketingMode: 'aeb_2ev',
      aspectRatio: '16:9',
    });

    const items = sim.capturePhoto(new Date('2026-12-27T18:00:00.000Z'));
    // 3 EV brackets * 2 formats (DNG + JPEG) + 1 secondary concurrent JPEG = 7 assets
    assert.equal(items.length, 7);

    const dngItems = items.filter((i) => i.format === 'raw_dng');
    const primaryJpegs = items.filter((i) => i.format === 'jpeg' && i.lensId === 'wide');
    const secondaryJpegs = items.filter((i) => i.lensId === 'ultrawide');

    assert.equal(dngItems.length, 3);
    assert.equal(primaryJpegs.length, 3);
    assert.equal(secondaryJpegs.length, 1);

    const evOffsets = dngItems.map((i) => i.evOffset);
    assert.deepEqual(evOffsets, [-2, 0, 2]);

    const sha256Regex = /^[a-f0-9]{64}$/;
    const uniqueHashes = new Set<string>();
    for (const item of items) {
      assert.match(item.sha256, sha256Regex, `Invalid SHA-256 hex: ${item.sha256}`);
      assert.ok(item.sizeBytes > 100_000);
      assert.ok(item.width > 0 && item.height > 0);
      uniqueHashes.add(item.sha256);
    }
    assert.equal(uniqueHashes.size, items.length, 'Every captured file must have a unique SHA-256 digest');
  });

  test('pure-TS sha256Hex matches Node crypto SHA-256 across ASCII and UTF-8 inputs', () => {
    for (const sample of ['', 'obtura', 'São Paulo — Avenida Paulista 📷']) {
      const expected = createHash('sha256').update(sample, 'utf8').digest('hex');
      assert.equal(sha256Hex(sample), expected, `SHA-256 mismatch for "${sample}"`);
    }
  });
});

describe('Unified Runtime Bridge (Web/Node fallback without native Android module)', () => {
  test('transparently falls back to Galaxy S24 simulator without throwing', async () => {
    assert.equal(isNativeCamera2Available(), false);

    const caps = await getCameraCapabilities();
    assert.equal(caps.isSimulated, true);
    assert.equal(caps.isGalaxyS24Family, true);
    assert.equal(caps.lenses.length, 4);
    assert.ok(caps.supportsRaw);
    assert.ok(caps.supportsConcurrentCameras);
    assert.ok(caps.concurrentPairs.length >= 3);

    const applied = await applyCameraSettings({
      ...DEFAULT_MANUAL_SETTINGS,
      lensId: 'tele3x',
      iso: 400,
      shutterSpeedSec: 1 / 250,
      whiteBalanceKelvin: 6200,
      captureFormat: 'raw_dng',
      bracketingMode: 'off',
    });
    assert.equal(applied.lensId, 'tele3x');
    assert.equal(applied.iso, 400);
    assert.equal(applied.whiteBalanceKelvin, 6200);

    const tap = await setTapFocusAndMeter(0.4, 0.6, true);
    assert.deepEqual(tap, { x: 0.4, y: 0.6, lockAe: true });

    const received: number[] = [];
    const unsubscribe = startTelemetryStream((t) => {
      received.push(t.timestampMs);
    }, 50);
    unsubscribe();
    assert.equal(received.length, 1, 'startTelemetryStream should immediately emit initial telemetry');

    const captured = await capturePhoto();
    assert.equal(captured.length, 1);
    assert.equal(captured[0].format, 'raw_dng');
    assert.equal(captured[0].lensId, 'tele3x');
    assert.match(captured[0].sha256, /^[a-f0-9]{64}$/);
  });
});
