import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test, { describe } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ECOSYSTEM_APPS,
  SAO_PAULO_LOCATION,
  addHardwareShutterListener,
  buildEcosystemLinks,
  calculateSolarPosition,
  calculateSunlightSnapshot,
  cancelBackgroundTailscaleSync,
  completeExternalImageCapture,
  configureTailscaleSyncCredentials,
  createDefaultWidgetState,
  formatLightCountdownPtBr,
  formatLocalTime,
  getCachedWidgetState,
  getDefaultCameraStatus,
  getHardwareFeedbackProfile,
  getHardwareShutterMode,
  getLaunchCameraIntent,
  getSimulatedPinnedWidgets,
  getSystemIntegrationCapabilities,
  isHardwareShutterMode,
  normalizeHardwareShutterMode,
  openDefaultCameraSettings,
  parseLaunchIntentUrl,
  requestPinWidget,
  resolveHardwareKeyAction,
  saveToMediaStoreWithExif,
  scheduleBackgroundTailscaleSync,
  serializeWidgetState,
  setHardwareShutterMode,
  simulateHardwareShutterKey,
  startOrientationTelemetry,
  stopOrientationTelemetry,
  triggerMechanicalHaptic,
  updateWidgetsState,
} from './index.ts';

const require = createRequire(import.meta.url);
const configPlugin = require('../../../plugins/withObturaAndroidSystem.js');

describe('São Paulo Golden & Blue Hour solar astronomy calculator', () => {
  test('computes realistic summer solstice windows in São Paulo (Dec 21)', () => {
    // 2026-12-21 15:00 UTC = 12:00 BRT (solar noon near zenith in SP)
    const middaySp = new Date('2026-12-21T15:00:00Z');
    const snap = calculateSunlightSnapshot(middaySp, SAO_PAULO_LOCATION);

    assert.equal(snap.location.name, 'São Paulo');
    assert.equal(snap.currentPhase, 'daylight');
    assert.ok(snap.solarElevationDeg > 75, `Expected high summer sun in SP, got ${snap.solarElevationDeg}°`);
    assert.ok(snap.sunrise && snap.sunset, 'Sunrise and sunset must be defined');

    // Chronological ordering across the full day
    assert.ok(snap.morningBlueHour.start! < snap.sunrise!);
    assert.ok(snap.sunrise! < snap.morningGoldenHour.end!);
    assert.ok(snap.morningGoldenHour.end! < snap.solarNoon);
    assert.ok(snap.solarNoon < snap.eveningGoldenHour.start!);
    assert.ok(snap.eveningGoldenHour.start! < snap.sunset!);
    assert.ok(snap.sunset! < snap.eveningBlueHour.end!);

    // In São Paulo summer, sunrise is ~05:15–05:25 BRT and sunset is ~18:45–19:00 BRT
    const sunriseLocal = formatLocalTime(snap.sunrise, SAO_PAULO_LOCATION.timezoneOffsetMinutes);
    const sunsetLocal = formatLocalTime(snap.sunset, SAO_PAULO_LOCATION.timezoneOffsetMinutes);
    assert.match(sunriseLocal, /^05:[12]\d$/);
    assert.match(sunsetLocal, /^18:[45]\d$/);
  });

  test('computes realistic winter solstice windows in São Paulo (Jun 21)', () => {
    // 2026-06-21 15:00 UTC = 12:00 BRT
    const winterNoonSp = new Date('2026-06-21T15:00:00Z');
    const snap = calculateSunlightSnapshot(winterNoonSp, SAO_PAULO_LOCATION);

    // Winter solar noon elevation in SP (~23.5°S): 90 - 23.55 - 23.44 ≈ 43°
    assert.ok(
      snap.solarElevationDeg > 40 && snap.solarElevationDeg < 46,
      `Expected ~43° winter noon sun in SP, got ${snap.solarElevationDeg}°`,
    );

    // Winter sunrise ~06:45–06:55 BRT, sunset ~17:25–17:35 BRT
    const sunriseLocal = formatLocalTime(snap.sunrise, SAO_PAULO_LOCATION.timezoneOffsetMinutes);
    const sunsetLocal = formatLocalTime(snap.sunset, SAO_PAULO_LOCATION.timezoneOffsetMinutes);
    assert.match(sunriseLocal, /^06:[45]\d$/);
    assert.match(sunsetLocal, /^17:[23]\d$/);
  });

  test('identifies evening Golden Hour, evening Blue Hour, and Night phases accurately', () => {
    const baseNoon = new Date('2026-06-21T15:00:00Z');
    const daySnap = calculateSunlightSnapshot(baseNoon, SAO_PAULO_LOCATION);

    const midGoldenMs =
      (daySnap.eveningGoldenHour.start!.getTime() + daySnap.eveningGoldenHour.end!.getTime()) / 2;
    const goldenSnap = calculateSunlightSnapshot(new Date(midGoldenMs), SAO_PAULO_LOCATION);
    assert.equal(goldenSnap.currentPhase, 'golden_hour_evening');
    assert.equal(goldenSnap.phaseLabelPtBr, 'Golden Hour · Tarde');
    assert.ok(goldenSnap.minutesUntilNextHighlight !== null && goldenSnap.minutesUntilNextHighlight >= 0);

    const midBlueMs =
      (daySnap.eveningBlueHour.start!.getTime() + daySnap.eveningBlueHour.end!.getTime()) / 2;
    const blueSnap = calculateSunlightSnapshot(new Date(midBlueMs), SAO_PAULO_LOCATION);
    assert.equal(blueSnap.currentPhase, 'blue_hour_evening');
    assert.equal(blueSnap.nextHighlightLabel, 'Noite SP 800T');

    const nightSp = new Date('2026-06-22T01:30:00Z'); // 22:30 BRT
    const nightSnap = calculateSunlightSnapshot(nightSp, SAO_PAULO_LOCATION);
    assert.equal(nightSnap.currentPhase, 'night');
    assert.ok(nightSnap.solarElevationDeg < -6);
    assert.match(formatLightCountdownPtBr(nightSnap), /Blue Hour Amanhã/);
  });

  test('supports arbitrary custom GPS coordinates (Lisbon, UTC+0)', () => {
    const lisbon = {
      name: 'Lisboa',
      latitude: 38.7223,
      longitude: -9.1393,
      timezoneOffsetMinutes: 0,
    };
    const date = new Date('2026-03-20T12:36:00Z');
    const pos = calculateSolarPosition(date, lisbon.latitude, lisbon.longitude);
    assert.ok(pos.elevationDeg > 48 && pos.elevationDeg < 54);
    assert.ok(pos.azimuthDeg >= 0 && pos.azimuthDeg <= 360);

    const snap = calculateSunlightSnapshot(date, lisbon);
    assert.equal(snap.location.name, 'Lisboa');
    assert.equal(snap.currentPhase, 'daylight');
  });
});

describe('Deep-link & Android camera launch intent parsing', () => {
  test('parses obtura:// widget and shortcut deep links', () => {
    const street = parseLaunchIntentUrl('obtura://camera?preset=street-snap-day&mode=snap&source=widget_quick');
    assert.equal(street.action, 'android.intent.action.VIEW');
    assert.equal(street.requestedPreset, 'street-snap-day');
    assert.equal(street.requestedMode, 'snap');
    assert.equal(street.source, 'widget_quick');
    assert.equal(street.isSecureLockScreen, false);
    assert.equal(street.isThirdPartyCaptureRequest, false);

    const rawPro = parseLaunchIntentUrl('obtura://camera?format=raw%2Bjpeg&mode=pro&source=shortcut');
    assert.equal(rawPro.requestedFormat, 'raw+jpeg');
    assert.equal(rawPro.requestedMode, 'pro');

    const dual = parseLaunchIntentUrl('obtura://camera?mode=dual');
    assert.equal(dual.requestedMode, 'dual');
    assert.equal(dual.requestedPreset, null);
  });

  test('detects secure lock screen and third-party IMAGE_CAPTURE requests', () => {
    const lockLaunch = parseLaunchIntentUrl(null, {
      action: 'android.media.action.STILL_IMAGE_CAMERA_SECURE',
    });
    assert.equal(lockLaunch.isSecureLockScreen, true);
    assert.equal(lockLaunch.isThirdPartyCaptureRequest, false);
    assert.equal(lockLaunch.requestedMode, 'snap');

    const thirdParty = parseLaunchIntentUrl(null, {
      action: 'android.media.action.IMAGE_CAPTURE',
      outputUri: 'content://com.whatsapp.fileprovider/capture/temp.jpg',
    });
    assert.equal(thirdParty.isSecureLockScreen, false);
    assert.equal(thirdParty.isThirdPartyCaptureRequest, true);
    assert.equal(thirdParty.outputUri, 'content://com.whatsapp.fileprovider/capture/temp.jpg');
  });

  test('handles malformed URLs gracefully without throwing', () => {
    const bad = parseLaunchIntentUrl('not a valid url :// ???');
    assert.equal(bad.requestedPreset, null);
    assert.equal(bad.requestedMode, null);
  });
});

describe('Widget state serialization & synchronization', () => {
  test('hydrates default state from São Paulo solar calculator and clamps invalid numbers', () => {
    const defaults = createDefaultWidgetState(SAO_PAULO_LOCATION, new Date('2026-06-21T20:15:00Z'));
    assert.equal(defaults.locationLabel, 'São Paulo');
    assert.match(defaults.lightWindowLabel, /^\d{2}:\d{2} – \d{2}:\d{2}$/);

    const serialized = serializeWidgetState(
      {
        activeMissionTitle: '  Contraluz na Paulista  ',
        syncQueueCount: -4,
        lastShotCount: 17.6,
        tailscaleStatus: 'connected',
      },
      defaults,
    );

    assert.equal(serialized.activeMissionTitle, 'Contraluz na Paulista');
    assert.equal(serialized.syncQueueCount, 0);
    assert.equal(serialized.lastShotCount, 18);
    assert.equal(serialized.tailscaleStatus, 'connected');
  });

  test('updates widget cache and supports in-app widget pinning in simulation mode', async () => {
    const updated = updateWidgetsState({
      activeMissionTitle: 'Neon na Liberdade',
      syncQueueCount: 3,
      tailscaleStatus: 'syncing',
      lastShotCount: 12,
    });
    assert.equal(updated.activeMissionTitle, 'Neon na Liberdade');
    assert.equal(getCachedWidgetState().syncQueueCount, 3);

    const pinRes = await requestPinWidget('quick_shoot');
    assert.equal(pinRes.supported, true);
    assert.equal(pinRes.requested, true);
    assert.equal(pinRes.widgetType, 'quick_shoot');
    assert.ok(getSimulatedPinnedWidgets().includes('quick_shoot'));

    await assert.rejects(() => requestPinWidget('invalid_widget' as any));
  });
});

describe('Hardware shutter modes & key dispatch', () => {
  test('validates and normalizes hardware shutter modes', () => {
    assert.equal(isHardwareShutterMode('shutter'), true);
    assert.equal(isHardwareShutterMode('burst'), true);
    assert.equal(isHardwareShutterMode('ev'), true);
    assert.equal(isHardwareShutterMode('disabled'), true);
    assert.equal(isHardwareShutterMode('zoom'), false);
    assert.equal(normalizeHardwareShutterMode('EV'), 'ev');
    assert.equal(normalizeHardwareShutterMode('unknown'), 'shutter');
  });

  test('maps Volume Up/Down, Camera, and S Pen keys across all modes', () => {
    // Shutter mode: single press triggers capture, repeat ignored
    assert.deepEqual(resolveHardwareKeyAction(24, 'shutter', 0), {
      action: 'capture',
      keyCode: 24,
      keyName: 'VOLUME_UP',
    });
    assert.equal(resolveHardwareKeyAction(24, 'shutter', 2), null);

    // Burst mode: initial capture + continuous burst_tick on hold
    assert.equal(resolveHardwareKeyAction(25, 'burst', 0)?.action, 'capture');
    assert.equal(resolveHardwareKeyAction(25, 'burst', 1)?.action, 'burst_tick');

    // EV mode: Volume Up/Down step exposure, Camera / S Pen still fire shutter
    assert.equal(resolveHardwareKeyAction('ArrowUp', 'ev', 0)?.action, 'ev_up');
    assert.equal(resolveHardwareKeyAction('ArrowDown', 'ev', 0)?.action, 'ev_down');
    assert.equal(resolveHardwareKeyAction('Space', 'ev', 0)?.action, 'capture');
    assert.equal(resolveHardwareKeyAction(85, 'ev', 0)?.keyName, 'SPEN_REMOTE');

    // Disabled mode: consumes nothing
    assert.equal(resolveHardwareKeyAction(24, 'disabled', 0), null);
  });

  test('dispatches simulated hardware shutter events to registered listeners', () => {
    const received: string[] = [];
    setHardwareShutterMode('ev');
    assert.equal(getHardwareShutterMode(), 'ev');

    const unsub = addHardwareShutterListener((ev) => {
      received.push(`${ev.keyName}:${ev.action}`);
    });

    simulateHardwareShutterKey('ArrowUp');
    simulateHardwareShutterKey('ArrowDown');
    simulateHardwareShutterKey('Space');
    unsub();

    assert.deepEqual(received, ['VOLUME_UP:ev_up', 'VOLUME_DOWN:ev_down', 'CAMERA:capture']);
    setHardwareShutterMode('shutter');
  });
});

describe('Web/Demo fallback system integration APIs', () => {
  test('exposes capabilities, default camera status, haptics, MediaStore EXIF, and WorkManager sync', async () => {
    const caps = getSystemIntegrationCapabilities();
    assert.equal(caps.platform, 'web-simulation');
    assert.equal(caps.supportsHomeScreenWidgets, true);

    const intent = getLaunchCameraIntent();
    assert.equal(intent.action, 'android.intent.action.MAIN');

    const statusBefore = getDefaultCameraStatus();
    assert.equal(statusBefore.packageName, 'org.selfstream.obtura');
    assert.equal(openDefaultCameraSettings(), true);
    const statusAfter = getDefaultCameraStatus();
    assert.equal(statusAfter.isDefaultCamera, !statusBefore.isDefaultCamera);

    assert.equal(triggerMechanicalHaptic('detent'), true);
    assert.equal(await completeExternalImageCapture('file:///tmp/shot.jpg'), true);

    const saved = await saveToMediaStoreWithExif({
      jpegUri: 'file:///tmp/OBT_001.jpg',
      rawDngUri: 'file:///tmp/OBT_001.dng',
      iso: 400,
      exposureTimeSeconds: 0.002,
      focalLengthMm: 6.3,
      focalLength35mm: 24,
      lensModel: 'Galaxy S24 Wide 24mm f/1.8',
      whiteBalanceMode: 'manual',
      whiteBalanceKelvin: 5200,
      missionId: 'sp-golden-street',
      lutName: 'SP Street 400',
    });
    assert.ok(saved.jpegContentUri?.startsWith('content://'));
    assert.ok(saved.rawContentUri?.startsWith('content://'));

    assert.equal(
      configureTailscaleSyncCredentials({
        serverUrl: 'https://homelab.example.internal:8600',
        bearerToken: 'test-device-token',
        deviceId: 's24-test',
      }),
      true,
    );

    const syncJob = await scheduleBackgroundTailscaleSync({
      requireUnmetered: true,
      requireCharging: false,
      periodicIntervalMinutes: 30,
    });
    assert.equal(syncJob.scheduled, true);
    assert.ok(syncJob.periodicWorkId);
    assert.equal(await cancelBackgroundTailscaleSync(), true);

    // Orientation telemetry start/stop cleanup
    const unsubOrientation = startOrientationTelemetry(() => {}, 100);
    unsubOrientation();
    assert.equal(stopOrientationTelemetry(), true);

    const links = buildEcosystemLinks();
    assert.equal(links.length, ECOSYSTEM_APPS.length);
    assert.ok(links.some((a) => a.packageName === 'org.selfstream.revela-photos'));
  });
});

describe('Expo Config Plugin: withObturaAndroidSystem', () => {
  test('scopes lock screen behavior to the activity, declares camera intent filters, obtura:// scheme, and shortcuts idempotently', () => {
    const manifest = {
      manifest: {
        application: [
          {
            activity: [
              {
                $: { 'android:name': '.MainActivity' },
                'intent-filter': [
                  {
                    action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                    category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                  },
                ],
              },
            ],
          },
        ],
      },
    };

    const once = configPlugin.applyObturaManifestModifications(manifest);
    const twice = configPlugin.applyObturaManifestModifications(once);
    const activity = twice.manifest.application[0].activity[0];

    assert.equal(activity.$['android:showWhenLocked'], undefined);
    assert.equal(activity.$['android:turnScreenOn'], undefined);

    // 1 MAIN/LAUNCHER + 5 camera intents + 1 obtura:// VIEW = 7 unique filters (not duplicated on 2nd run)
    assert.equal(activity['intent-filter'].length, 7);
    const actions = activity['intent-filter'].flatMap((f: any) =>
      f.action.map((a: any) => a.$['android:name']),
    );
    for (const expectedAction of configPlugin.CAMERA_INTENT_ACTIONS) {
      assert.ok(actions.includes(expectedAction), `Missing action ${expectedAction}`);
    }

    const shortcutMeta = activity['meta-data'].filter(
      (m: any) => m.$['android:name'] === 'android.app.shortcuts',
    );
    assert.equal(shortcutMeta.length, 1);
    assert.equal(shortcutMeta[0].$['android:resource'], '@xml/obtura_shortcuts');
  });

  test('patches Kotlin MainActivity with onKeyDown and onNewIntent idempotently', () => {
    const sampleKt = `package org.selfstream.obtura

import android.os.Bundle
import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }
}
`;

    const patchedOnce = configPlugin.applyObturaMainActivityModifications(sampleKt, 'kt');
    const patchedTwice = configPlugin.applyObturaMainActivityModifications(patchedOnce, 'kt');

    assert.equal(patchedOnce, patchedTwice);
    assert.match(patchedOnce, /import android\.view\.KeyEvent/);
    assert.match(patchedOnce, /import expo\.modules\.obturasystem\.ObturaSystemModule/);
    assert.match(patchedOnce, /override fun onKeyDown\(keyCode: Int, event: KeyEvent\?\): Boolean/);
    assert.match(patchedOnce, /ObturaSystemModule\.dispatchHardwareKeyEvent\(keyCode, event\?\.repeatCount \?: 0\)/);
    assert.match(patchedOnce, /ObturaSystemModule\.notifyNewIntent\(intent\)/);
    assert.match(patchedOnce, /ObturaScreenOrientation\.restore\(this\)/);
    assert.match(patchedOnce, /applyObturaLockScreen\(intent\)/);
    assert.match(patchedOnce, /setShowWhenLocked\(secureCamera\)/);
  });
});

describe('ObturaTailscaleSyncWorker Rust Companion contract', () => {
  test('enforces HTTPS on non-loopback endpoints and matches /v1/sync/check + /v1/sync/upload JSON contract', () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const workerPath = path.resolve(
      currentDir,
      '../android/src/main/java/expo/modules/obturasystem/ObturaTailscaleSyncWorker.kt',
    );
    const workerSrc = fs.readFileSync(workerPath, 'utf8');

    // Routes match Rust Companion api.rs
    assert.match(workerSrc, /SYNC_CHECK_PATH\s*=\s*"\/v1\/sync\/check"/);
    assert.match(workerSrc, /SYNC_UPLOAD_PATH\s*=\s*"\/v1\/sync\/upload"/);
    assert.doesNotMatch(workerSrc, /multipart\/form-data/);

    // HTTPS enforcement for non-loopback endpoints
    assert.match(workerSrc, /isAllowedEndpointUrl\(serverBaseUrl\)/);
    assert.match(workerSrc, /LOOPBACK_HOSTS\s*=\s*setOf\("127\.0\.0\.1",\s*"localhost",\s*"::1",\s*"\[::1\]"\)/);

    // JSON Content-Type, Bearer token, Base64.NO_WRAP, and required SyncUploadRequest fields
    assert.match(workerSrc, /application\/json; charset=utf-8/);
    assert.match(workerSrc, /Authorization", "Bearer \$bearerToken"/);
    assert.match(workerSrc, /Base64\.encodeToString\(primaryBytes,\s*Base64\.NO_WRAP\)/);
    for (const field of [
      '"id"',
      '"sha256"',
      '"capturedAt"',
      '"deviceName"',
      '"lensId"',
      '"format"',
      '"imageContentType"',
      '"imageBase64"',
      '"rawBase64"',
      '"secondaryBase64"',
    ]) {
      assert.ok(workerSrc.includes(field), `Missing SyncUploadRequest field ${field}`);
    }

    // Deduplication check + persistence confirmation before deleting pending manifest
    assert.match(workerSrc, /parsed\.optJSONArray\("existing"\)/);
    assert.match(workerSrc, /confirmUploadPersisted\(response\.body,\s*sha256\)/);
    assert.match(workerSrc, /HTTP_OK[\s\S]*HTTP_CREATED/);
  });
});

describe('Universal Android hardware haptics & sensor feedback profile', () => {
  test('exposes hardware feedback profile and supports all mechanical camera haptic styles', () => {
    const profile = getHardwareFeedbackProfile();
    assert.equal(typeof profile.hasVibrator, 'boolean');
    assert.equal(typeof profile.hasAmplitudeControl, 'boolean');
    assert.equal(typeof profile.supportsPrimitives, 'boolean');
    assert.ok(Array.isArray(profile.supportedPrimitives));
    assert.ok(
      ['lra_primitives', 'amplitude_waveform', 'predefined', 'basic', 'none'].includes(
        profile.hapticTier,
      ),
    );
    assert.equal(typeof profile.hasRotationSensor, 'boolean');
    assert.equal(typeof profile.hasAmbientLightSensor, 'boolean');
    assert.ok(profile.deviceModel.length > 0);

    const styles = [
      'tick',
      'detent',
      'shutter',
      'lock',
      'dial_tick',
      'dial_major',
      'dial_limit',
      'shutter_half',
      'shutter_release',
      'lens_bayonet',
      'recipe_detent',
      'level_lock',
      'save_confirm',
      'error_bump',
    ] as const;

    for (const style of styles) {
      assert.equal(triggerMechanicalHaptic(style), true, `Haptic style ${style} should succeed`);
    }
  });

  test('ObturaHaptics.kt implements 3-tier universal Android fallback without hardcoding one device', () => {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const hapticsPath = path.resolve(
      currentDir,
      '../android/src/main/java/expo/modules/obturasystem/ObturaHaptics.kt',
    );
    const src = fs.readFileSync(hapticsPath, 'utf8');

    assert.match(src, /VibrationEffect\.startComposition\(\)/);
    assert.match(src, /USAGE_HARDWARE_FEEDBACK/);
    assert.match(src, /PRIMITIVE_LOW_TICK/);
    assert.match(src, /PRIMITIVE_THUD/);
    assert.match(src, /hasAmplitudeControl\(\)/);
    assert.match(src, /EFFECT_HEAVY_CLICK/);
    assert.match(src, /Sensor\.TYPE_LIGHT/);
    assert.match(src, /inspectHardwareProfile/);
  });
});
