import {
  SAO_PAULO_LOCATION,
  calculateSunlightSnapshot,
  formatLightCountdownPtBr,
} from './sunlight.ts';
import type {
  AndroidLaunchIntent,
  BackgroundSyncConfig,
  BackgroundSyncScheduleResult,
  DefaultCameraStatus,
  EcosystemAppLink,
  HapticStyle,
  HardwareFeedbackProfile,
  HardwareShutterAction,
  HardwareShutterEvent,
  HardwareShutterMode,
  MediaStoreExifOptions,
  MediaStoreSaveResult,
  OrientationTelemetry,
  PinWidgetResult,
  SunlightLocation,
  SystemIntegrationCapabilities,
  TailscaleSyncCredentials,
  Unsubscribe,
  WidgetConfigState,
  WidgetType,
} from './types.ts';

export * from './types.ts';
export * from './sunlight.ts';

const VALID_SHUTTER_MODES = new Set<HardwareShutterMode>(['shutter', 'burst', 'ev', 'disabled']);
const VALID_WIDGET_TYPES = new Set<WidgetType>(['quick_shoot', 'mission_light', 'compact_shutter']);

const ANDROID_KEYCODE_VOLUME_UP = 24;
const ANDROID_KEYCODE_VOLUME_DOWN = 25;
const ANDROID_KEYCODE_CAMERA = 27;
const ANDROID_KEYCODE_HEADSETHOOK = 79;
const ANDROID_KEYCODE_MEDIA_PLAY_PAUSE = 85;

export const ECOSYSTEM_APPS: readonly EcosystemAppLink[] = [
  {
    id: 'lobby',
    name: 'Lobby · SelfStream SSO',
    packageName: 'org.selfstream.lobby',
    deepLink: 'lobby://pair?app=obtura',
    description: 'Pareamento único e descoberta na malha Tailscale/Headscale.',
  },
  {
    id: 'revela-photos',
    name: 'Revela Photos',
    packageName: 'org.selfstream.revela-photos',
    deepLink: 'revela-photos://library?source=obtura',
    description: 'Galeria privada no Homelab sincronizada com redundância.',
  },
  {
    id: 'nota-bene',
    name: 'Nota Bene',
    packageName: 'org.selfstream.nota-bene',
    deepLink: 'nota-bene://capture?source=obtura',
    description: 'Caderno de campo para anotar locais, luz e notas das missões.',
  },
  {
    id: 'google-photos',
    name: 'Google Fotos',
    packageName: 'com.google.android.apps.photos',
    deepLink: 'https://photos.google.com/',
    description: 'Ponte opcional de backup externo para fotos reveladas.',
  },
];

export type ScreenOrientationMode = 'auto' | 'portrait' | 'landscape';

interface NativeObturaSystemModule {
  getScreenOrientationMode(): ScreenOrientationMode;
  setScreenOrientationMode(mode: ScreenOrientationMode): Promise<boolean>;
  getLaunchCameraIntent(): AndroidLaunchIntent;
  completeExternalImageCapture(fileUri: string): Promise<boolean>;
  cancelExternalImageCapture(): boolean;
  getDefaultCameraStatus(): DefaultCameraStatus;
  openDefaultCameraSettings(): boolean;
  setHardwareShutterMode(mode: HardwareShutterMode): HardwareShutterMode;
  getHardwareShutterMode(): HardwareShutterMode;
  getHardwareFeedbackProfile?: () => HardwareFeedbackProfile;
  triggerMechanicalHaptic(style: HapticStyle): boolean;
  saveToMediaStoreWithExif(options: MediaStoreExifOptions): Promise<MediaStoreSaveResult>;
  updateWidgetsState(state: Record<string, unknown>): boolean;
  requestPinWidget(widgetType: WidgetType): Promise<PinWidgetResult>;
  configureTailscaleSyncCredentials(config: TailscaleSyncCredentials): boolean;
  scheduleBackgroundTailscaleSync(config: BackgroundSyncConfig): Promise<BackgroundSyncScheduleResult>;
  cancelBackgroundTailscaleSync(): Promise<boolean>;
  startOrientationTelemetry(intervalMs?: number): boolean;
  stopOrientationTelemetry(): boolean;
  checkEcosystemAppInstalled(packageName: string): boolean;
  openEcosystemUri(uri: string): boolean;
  addListener?: (eventName: string, listener: (payload: any) => void) => { remove(): void };
}

function loadNativeModule(): NativeObturaSystemModule | null {
  try {
    // Only attempt to load expo-modules-core when running in a React Native / Expo runtime.
    if (typeof require !== 'function') return null;
    const expo = require('expo');
    return expo.requireOptionalNativeModule('ObturaSystem') as NativeObturaSystemModule | null;
  } catch {
    // Expected in plain Node.js tests and web simulator builds.
  }
  return null;
}

const nativeModule: NativeObturaSystemModule | null = loadNativeModule();

export function getScreenOrientationMode(): ScreenOrientationMode {
  return nativeModule?.getScreenOrientationMode?.() ?? 'auto';
}

export async function setScreenOrientationMode(mode: ScreenOrientationMode): Promise<boolean> {
  return nativeModule?.setScreenOrientationMode?.(mode) ?? false;
}


// ---------------------------------------------------------------------------
// Pure Helpers (exported for unit tests and shared between native/web layers)
// ---------------------------------------------------------------------------

export function isHardwareShutterMode(value: unknown): value is HardwareShutterMode {
  return typeof value === 'string' && VALID_SHUTTER_MODES.has(value as HardwareShutterMode);
}

export function normalizeHardwareShutterMode(value: unknown): HardwareShutterMode {
  if (typeof value === 'string') {
    const lower = value.toLowerCase();
    if (VALID_SHUTTER_MODES.has(lower as HardwareShutterMode)) {
      return lower as HardwareShutterMode;
    }
  }
  return 'shutter';
}

export function isWidgetType(value: unknown): value is WidgetType {
  return typeof value === 'string' && VALID_WIDGET_TYPES.has(value as WidgetType);
}

/**
 * Parses an `obtura://` deep link or Android camera intent into a normalized AndroidLaunchIntent.
 */
export function parseLaunchIntentUrl(
  rawUrl: string | null | undefined,
  overrides?: Partial<AndroidLaunchIntent>,
): AndroidLaunchIntent {
  const action = overrides?.action ?? (rawUrl ? 'android.intent.action.VIEW' : 'android.intent.action.MAIN');
  const isSecureLockScreen =
    overrides?.isSecureLockScreen ??
    (action === 'android.media.action.STILL_IMAGE_CAMERA_SECURE' ||
      action === 'android.media.action.IMAGE_CAPTURE_SECURE');
  const isThirdPartyCaptureRequest =
    overrides?.isThirdPartyCaptureRequest ??
    (action === 'android.media.action.IMAGE_CAPTURE' ||
      action === 'android.media.action.IMAGE_CAPTURE_SECURE');

  let requestedPreset: string | null = overrides?.requestedPreset ?? null;
  let requestedMode: string | null = overrides?.requestedMode ?? null;
  let requestedFormat: string | null = overrides?.requestedFormat ?? null;
  let requestedMission: string | null = overrides?.requestedMission ?? null;
  let source: string | null = overrides?.source ?? null;

  if (rawUrl && typeof rawUrl === 'string') {
    try {
      // Handle obtura://camera?... as well as relative ?preset=... query strings
      const normalizedUrl = rawUrl.startsWith('?') ? `obtura://camera${rawUrl}` : rawUrl;
      const parsed = new URL(normalizedUrl);
      if (parsed.protocol === 'obtura:' || parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        const params = parsed.searchParams;
        requestedPreset = requestedPreset ?? (params.get('preset')?.trim() || null);
        requestedMode = requestedMode ?? (params.get('mode')?.trim() || null);
        requestedFormat = requestedFormat ?? (params.get('format')?.trim() || null);
        requestedMission = requestedMission ?? (params.get('mission')?.trim() || null);
        source = source ?? (params.get('source')?.trim() || null);
      }
    } catch {
      // Ignore malformed deep link URLs safely
    }
  }

  if (
    !requestedPreset &&
    !requestedMode &&
    (action === 'android.media.action.STILL_IMAGE_CAMERA' ||
      action === 'android.media.action.STILL_IMAGE_CAMERA_SECURE')
  ) {
    requestedMode = 'snap';
  }

  return {
    action,
    isSecureLockScreen,
    isThirdPartyCaptureRequest,
    outputUri: overrides?.outputUri ?? null,
    requestedPreset,
    requestedMode,
    requestedFormat,
    requestedMission,
    source,
    rawUri: rawUrl ?? null,
  };
}

/**
 * Resolves a hardware key code (Android keycode or Web KeyboardEvent.code) into a shutter event
 * according to the active HardwareShutterMode. Mirrors ObturaSystemModule.kt 1:1.
 */
export function resolveHardwareKeyAction(
  key: number | string,
  mode: HardwareShutterMode,
  repeatCount = 0,
): { action: HardwareShutterAction; keyCode: number; keyName: string } | null {
  if (mode === 'disabled') return null;

  let keyCode: number;
  let keyName: string;

  if (typeof key === 'number') {
    switch (key) {
      case ANDROID_KEYCODE_VOLUME_UP:
        keyCode = ANDROID_KEYCODE_VOLUME_UP;
        keyName = 'VOLUME_UP';
        break;
      case ANDROID_KEYCODE_VOLUME_DOWN:
        keyCode = ANDROID_KEYCODE_VOLUME_DOWN;
        keyName = 'VOLUME_DOWN';
        break;
      case ANDROID_KEYCODE_CAMERA:
        keyCode = ANDROID_KEYCODE_CAMERA;
        keyName = 'CAMERA';
        break;
      case ANDROID_KEYCODE_HEADSETHOOK:
        keyCode = ANDROID_KEYCODE_HEADSETHOOK;
        keyName = 'HEADSETHOOK';
        break;
      case ANDROID_KEYCODE_MEDIA_PLAY_PAUSE:
        keyCode = ANDROID_KEYCODE_MEDIA_PLAY_PAUSE;
        keyName = 'SPEN_REMOTE';
        break;
      default:
        return null;
    }
  } else {
    switch (key) {
      case 'ArrowUp':
        keyCode = ANDROID_KEYCODE_VOLUME_UP;
        keyName = 'VOLUME_UP';
        break;
      case 'ArrowDown':
        keyCode = ANDROID_KEYCODE_VOLUME_DOWN;
        keyName = 'VOLUME_DOWN';
        break;
      case 'Space':
      case ' ':
        keyCode = ANDROID_KEYCODE_CAMERA;
        keyName = 'CAMERA';
        break;
      case 'KeyB':
        keyCode = ANDROID_KEYCODE_MEDIA_PLAY_PAUSE;
        keyName = 'SPEN_REMOTE';
        break;
      default:
        return null;
    }
  }

  if (mode === 'shutter') {
    if (repeatCount > 0) return null;
    return { action: 'capture', keyCode, keyName };
  }

  if (mode === 'burst') {
    return {
      action: repeatCount === 0 ? 'capture' : 'burst_tick',
      keyCode,
      keyName,
    };
  }

  if (mode === 'ev') {
    if (keyCode === ANDROID_KEYCODE_VOLUME_UP) {
      return { action: 'ev_up', keyCode, keyName };
    }
    if (keyCode === ANDROID_KEYCODE_VOLUME_DOWN) {
      return { action: 'ev_down', keyCode, keyName };
    }
    if (repeatCount > 0) return null;
    return { action: 'capture', keyCode, keyName };
  }

  return null;
}

/**
 * Generates a complete default WidgetConfigState hydrated with live São Paulo
 * (or custom GPS) Golden/Blue Hour astronomy data.
 */
export function createDefaultWidgetState(
  location: SunlightLocation = SAO_PAULO_LOCATION,
  now: Date = new Date(),
): WidgetConfigState {
  const solar = calculateSunlightSnapshot(now, location);
  return {
    missionId: 'sp-golden-street',
    activeMissionTitle: 'Luz Rasante · Rua SP',
    missionPreset: solar.currentPhase === 'night' ? 'sp-night-neon' : 'street-snap-day',
    locationLabel: location.name,
    lightPhaseLabel: solar.phaseLabelPtBr,
    lightWindowLabel: solar.activeWindowLabel,
    lightCountdown: formatLightCountdownPtBr(solar),
    syncQueueCount: 0,
    tailscaleStatus: 'offline',
    lastShotCount: 0,
    updatedAt: now.getTime(),
  };
}

/**
 * Validates, clamps, and serializes widget state for Android SharedPreferences / Web preview.
 */
export function serializeWidgetState(
  partial: Partial<WidgetConfigState>,
  base: WidgetConfigState = createDefaultWidgetState(),
): WidgetConfigState {
  const clampInt = (value: unknown, fallback: number): number => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.max(0, Math.round(value));
  };
  const cleanStr = (value: unknown, fallback: string, maxLen = 96): string => {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  };

  return {
    missionId: cleanStr(partial.missionId, base.missionId, 64),
    activeMissionTitle: cleanStr(partial.activeMissionTitle, base.activeMissionTitle, 72),
    missionPreset: cleanStr(partial.missionPreset, base.missionPreset, 48),
    locationLabel: cleanStr(partial.locationLabel, base.locationLabel, 40),
    lightPhaseLabel: cleanStr(partial.lightPhaseLabel, base.lightPhaseLabel, 48),
    lightWindowLabel: cleanStr(partial.lightWindowLabel, base.lightWindowLabel, 32),
    lightCountdown: cleanStr(partial.lightCountdown, base.lightCountdown, 96),
    syncQueueCount: clampInt(partial.syncQueueCount, base.syncQueueCount),
    tailscaleStatus: partial.tailscaleStatus ?? base.tailscaleStatus,
    lastShotCount: clampInt(partial.lastShotCount, base.lastShotCount),
    updatedAt: partial.updatedAt ?? Date.now(),
  };
}

// ---------------------------------------------------------------------------
// Web / Demo Simulator State
// ---------------------------------------------------------------------------

const SIM_STORAGE_WIDGET_KEY = 'obtura.sim.widgetState.v1';

interface SimulatorState {
  hardwareShutterMode: HardwareShutterMode;
  widgetState: WidgetConfigState;
  pinnedWidgets: Set<WidgetType>;
  isDefaultCamera: boolean;
  syncCredentials: TailscaleSyncCredentials;
  scheduledWorkIds: string[];
  shutterListeners: Set<(event: HardwareShutterEvent) => void>;
  orientationListeners: Set<(event: OrientationTelemetry) => void>;
  intentListeners: Set<(event: AndroidLaunchIntent) => void>;
  orientationTimer: ReturnType<typeof setInterval> | null;
  keyboardAttached: boolean;
}

const simState: SimulatorState = {
  hardwareShutterMode: 'shutter',
  widgetState: createDefaultWidgetState(),
  pinnedWidgets: new Set<WidgetType>(),
  isDefaultCamera: false,
  syncCredentials: {},
  scheduledWorkIds: [],
  shutterListeners: new Set(),
  orientationListeners: new Set(),
  intentListeners: new Set(),
  orientationTimer: null,
  keyboardAttached: false,
};

function attachBrowserKeyboardSimulation(): void {
  if (simState.keyboardAttached) return;
  const win = typeof globalThis !== 'undefined' ? (globalThis as any).window : undefined;
  if (!win || typeof win.addEventListener !== 'function') return;

  win.addEventListener('keydown', (e: any) => {
    const tag = e?.target?.tagName?.toLowerCase?.();
    if (tag === 'input' || tag === 'textarea' || e?.target?.isContentEditable) return;

    const resolved = resolveHardwareKeyAction(
      String(e.code || e.key || ''),
      simState.hardwareShutterMode,
      e.repeat ? 1 : 0,
    );
    if (!resolved) return;

    if (typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    const payload: HardwareShutterEvent = {
      ...resolved,
      repeatCount: e.repeat ? 1 : 0,
      mode: simState.hardwareShutterMode,
      timestamp: Date.now(),
    };
    for (const listener of simState.shutterListeners) {
      listener(payload);
    }
  });
  simState.keyboardAttached = true;
}

// ---------------------------------------------------------------------------
// Public API (Native Android + Web/Demo Simulator Fallback)
// ---------------------------------------------------------------------------

export function isNativeAndroidSystemAvailable(): boolean {
  return nativeModule !== null;
}

export function getSystemIntegrationCapabilities(): SystemIntegrationCapabilities {
  const isNative = nativeModule !== null;
  return {
    platform: isNative ? 'android-native' : 'web-simulation',
    supportsDefaultCameraRole: isNative,
    supportsLockScreenLaunch: isNative,
    supportsHomeScreenWidgets: true, // Real on Android, interactive preview in Web/Demo
    supportsQuickSettingsTile: isNative,
    supportsHardwareShutterKeys: true, // Real Volume/Camera/S Pen on Android, keyboard in Web
    supportsMechanicalHaptics: true,
    supportsMediaStoreExif: isNative,
    supportsWorkManagerSync: isNative,
    supportsRotationVectorLevel: true,
  };
}

export function getLaunchCameraIntent(): AndroidLaunchIntent {
  if (nativeModule) {
    return nativeModule.getLaunchCameraIntent();
  }
  const win = typeof globalThis !== 'undefined' ? (globalThis as any).window : undefined;
  const search = typeof win?.location?.search === 'string' ? win.location.search : '';
  return parseLaunchIntentUrl(search || null);
}

export async function completeExternalImageCapture(fileUri: string): Promise<boolean> {
  if (nativeModule) {
    return nativeModule.completeExternalImageCapture(fileUri);
  }
  return Boolean(fileUri && fileUri.trim().length > 0);
}

export function cancelExternalImageCapture(): boolean {
  if (nativeModule) {
    return nativeModule.cancelExternalImageCapture();
  }
  return true;
}

export function getDefaultCameraStatus(): DefaultCameraStatus {
  if (nativeModule) {
    return nativeModule.getDefaultCameraStatus();
  }
  return {
    isDefaultCamera: simState.isDefaultCamera,
    currentDefaultPackage: simState.isDefaultCamera
      ? 'org.selfstream.obtura'
      : 'com.sec.android.app.camera',
    currentDefaultLabel: simState.isDefaultCamera ? 'Obtura' : 'Câmera Samsung (Simulador)',
    packageName: 'org.selfstream.obtura',
    canOpenDefaultAppsSettings: true,
    lockScreenReady: true,
    isSimulated: true,
  };
}

export function openDefaultCameraSettings(): boolean {
  if (nativeModule) {
    return nativeModule.openDefaultCameraSettings();
  }
  // Toggle simulated state in web demo mode so UI flows can be exercised end-to-end.
  simState.isDefaultCamera = !simState.isDefaultCamera;
  return true;
}

export function setHardwareShutterMode(mode: HardwareShutterMode): HardwareShutterMode {
  const normalized = normalizeHardwareShutterMode(mode);
  if (nativeModule) {
    return nativeModule.setHardwareShutterMode(normalized);
  }
  simState.hardwareShutterMode = normalized;
  return normalized;
}

export function getHardwareShutterMode(): HardwareShutterMode {
  if (nativeModule) {
    return nativeModule.getHardwareShutterMode();
  }
  return simState.hardwareShutterMode;
}

export function addHardwareShutterListener(
  listener: (event: HardwareShutterEvent) => void,
): Unsubscribe {
  if (nativeModule?.addListener) {
    const sub = nativeModule.addListener('onHardwareShutter', listener);
    return () => sub.remove();
  }
  attachBrowserKeyboardSimulation();
  simState.shutterListeners.add(listener);
  return () => {
    simState.shutterListeners.delete(listener);
  };
}

/**
 * Triggers a simulated hardware key event in Web/Demo or test environments.
 */
export function simulateHardwareShutterKey(
  key: number | string,
  repeatCount = 0,
): HardwareShutterEvent | null {
  const resolved = resolveHardwareKeyAction(key, simState.hardwareShutterMode, repeatCount);
  if (!resolved) return null;
  const event: HardwareShutterEvent = {
    ...resolved,
    repeatCount,
    mode: simState.hardwareShutterMode,
    timestamp: Date.now(),
  };
  for (const listener of simState.shutterListeners) {
    listener(event);
  }
  return event;
}

export function addLaunchIntentListener(
  listener: (intent: AndroidLaunchIntent) => void,
): Unsubscribe {
  if (nativeModule?.addListener) {
    const sub = nativeModule.addListener('onLaunchIntentUpdated', listener);
    return () => sub.remove();
  }
  simState.intentListeners.add(listener);
  return () => {
    simState.intentListeners.delete(listener);
  };
}

export function getHardwareFeedbackProfile(): HardwareFeedbackProfile {
  if (nativeModule && typeof nativeModule.getHardwareFeedbackProfile === 'function') {
    return nativeModule.getHardwareFeedbackProfile();
  }
  return {
    hasVibrator: true,
    hasAmplitudeControl: true,
    supportsPrimitives: true,
    supportedPrimitives: ['low_tick', 'tick', 'click', 'thud', 'quick_rise'],
    hapticTier: 'lra_primitives',
    hapticChannel: 'USAGE_HARDWARE_FEEDBACK',
    systemTouchEnabled: true,
    hasRotationSensor: true,
    hasAmbientLightSensor: true,
    manufacturer: 'Samsung',
    deviceModel: 'Galaxy S24 (Simulator)',
    sdkInt: 35,
  };
}

export function triggerMechanicalHaptic(style: HapticStyle): boolean {
  if (nativeModule) {
    return nativeModule.triggerMechanicalHaptic(style);
  }
  const nav = typeof globalThis !== 'undefined' ? (globalThis as any).navigator : undefined;
  if (nav && typeof nav.vibrate === 'function') {
    const pattern =
      style === 'tick' || style === 'dial_tick' || style === 'level_lock'
        ? 7
        : style === 'detent' || style === 'dial_major' || style === 'recipe_detent'
          ? 13
          : style === 'shutter_half'
            ? [6, 16, 9]
            : style === 'shutter' || style === 'shutter_release'
              ? [14, 22, 18]
              : style === 'lens_bayonet'
                ? [9, 26, 15]
                : style === 'save_confirm'
                  ? [10, 40, 16]
                  : style === 'error_bump'
                    ? [18, 52, 18]
                    : [10, 28, 10];
    nav.vibrate(pattern);
    return true;
  }
  return true;
}

export async function saveToMediaStoreWithExif(
  options: MediaStoreExifOptions,
): Promise<MediaStoreSaveResult> {
  if (nativeModule) {
    return nativeModule.saveToMediaStoreWithExif(options);
  }
  if (!options.jpegUri && !options.rawDngUri) {
    throw new Error('At least one of jpegUri or rawDngUri is required');
  }
  const now = Date.now();
  const displayName = options.fileName?.trim() || `OBT_${now}`;
  return {
    jpegContentUri: options.jpegUri ? `content://media/external/images/media/sim_${now}_jpg` : null,
    rawContentUri: options.rawDngUri ? `content://media/external/images/media/sim_${now}_dng` : null,
    displayName,
    savedAt: now,
    isSimulated: true,
  };
}

export function updateWidgetsState(state: Partial<WidgetConfigState>): WidgetConfigState {
  const merged = serializeWidgetState(state, simState.widgetState);
  simState.widgetState = merged;

  if (nativeModule) {
    nativeModule.updateWidgetsState(merged as unknown as Record<string, unknown>);
    return merged;
  }

  try {
    const win = typeof globalThis !== 'undefined' ? (globalThis as any).window : undefined;
    const storage = win?.localStorage;
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(SIM_STORAGE_WIDGET_KEY, JSON.stringify(merged));
    }
  } catch {
    // Ignore storage quota / SSR errors
  }
  return merged;
}

export function getCachedWidgetState(): WidgetConfigState {
  return { ...simState.widgetState };
}

export async function requestPinWidget(widgetType: WidgetType): Promise<PinWidgetResult> {
  if (!isWidgetType(widgetType)) {
    throw new Error(`Unsupported widgetType: ${String(widgetType)}`);
  }
  if (nativeModule) {
    return nativeModule.requestPinWidget(widgetType);
  }
  simState.pinnedWidgets.add(widgetType);
  return {
    supported: true,
    requested: true,
    widgetType,
    isSimulated: true,
  };
}

export function getSimulatedPinnedWidgets(): WidgetType[] {
  return Array.from(simState.pinnedWidgets);
}

export function configureTailscaleSyncCredentials(config: TailscaleSyncCredentials): boolean {
  if (nativeModule) {
    return nativeModule.configureTailscaleSyncCredentials(config);
  }
  simState.syncCredentials = { ...simState.syncCredentials, ...config };
  return true;
}

export async function scheduleBackgroundTailscaleSync(
  config: BackgroundSyncConfig = {},
): Promise<BackgroundSyncScheduleResult> {
  if (nativeModule) {
    return nativeModule.scheduleBackgroundTailscaleSync(config);
  }
  const workId = `sim-sync-${Date.now()}`;
  const periodicWorkId =
    config.periodicIntervalMinutes && config.periodicIntervalMinutes >= 15
      ? `sim-periodic-${Date.now()}`
      : null;
  simState.scheduledWorkIds.push(workId);
  return {
    scheduled: true,
    workId,
    periodicWorkId,
    requireUnmetered: Boolean(config.requireUnmetered),
    requireCharging: Boolean(config.requireCharging),
    isSimulated: true,
  };
}

export async function cancelBackgroundTailscaleSync(): Promise<boolean> {
  if (nativeModule) {
    return nativeModule.cancelBackgroundTailscaleSync();
  }
  simState.scheduledWorkIds = [];
  return true;
}

export function startOrientationTelemetry(
  listener: (telemetry: OrientationTelemetry) => void,
  intervalMs = 60,
): Unsubscribe {
  if (nativeModule) {
    const sub = nativeModule.addListener?.('onOrientationTelemetry', listener);
    nativeModule.startOrientationTelemetry(intervalMs);
    return () => {
      sub?.remove();
      nativeModule.stopOrientationTelemetry();
    };
  }

  simState.orientationListeners.add(listener);
  if (!simState.orientationTimer) {
    let tick = 0;
    simState.orientationTimer = setInterval(() => {
      tick += 1;
      const rollDeg = Number((Math.sin(tick * 0.12) * 1.1).toFixed(1));
      const pitchDeg = Number((Math.cos(tick * 0.08) * 0.9).toFixed(1));
      const sample: OrientationTelemetry = {
        pitchDeg,
        rollDeg,
        azimuthDeg: 180,
        horizonDeg: rollDeg,
        isLevel: Math.abs(rollDeg) <= 1.5,
        exifOrientationDegrees: 0,
        ambientLux: 340,
        timestamp: Date.now(),
      };
      for (const cb of simState.orientationListeners) {
        cb(sample);
      }
    }, Math.max(30, intervalMs));
  }

  return () => {
    simState.orientationListeners.delete(listener);
    if (simState.orientationListeners.size === 0 && simState.orientationTimer) {
      clearInterval(simState.orientationTimer);
      simState.orientationTimer = null;
    }
  };
}

export function stopOrientationTelemetry(): boolean {
  if (nativeModule) {
    return nativeModule.stopOrientationTelemetry();
  }
  simState.orientationListeners.clear();
  if (simState.orientationTimer) {
    clearInterval(simState.orientationTimer);
    simState.orientationTimer = null;
  }
  return true;
}

export function buildEcosystemLinks(): EcosystemAppLink[] {
  return ECOSYSTEM_APPS.map((app) => ({
    ...app,
    installed: nativeModule ? nativeModule.checkEcosystemAppInstalled(app.packageName) : false,
  }));
}

export function openEcosystemApp(appOrUri: EcosystemAppLink | string): boolean {
  const uri = typeof appOrUri === 'string' ? appOrUri : appOrUri.deepLink;
  if (nativeModule) {
    return nativeModule.openEcosystemUri(uri);
  }
  const win = typeof globalThis !== 'undefined' ? (globalThis as any).window : undefined;
  if (win && typeof win.open === 'function' && /^https?:\/\//i.test(uri)) {
    win.open(uri, '_blank', 'noopener,noreferrer');
  }
  return true;
}
