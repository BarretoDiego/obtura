export type HardwareShutterMode = 'shutter' | 'burst' | 'ev' | 'disabled';

export type HardwareShutterAction = 'capture' | 'burst_tick' | 'ev_up' | 'ev_down';

export type WidgetType = 'quick_shoot' | 'mission_light' | 'compact_shutter';

export type HapticStyle =
  | 'tick'
  | 'detent'
  | 'shutter'
  | 'lock'
  | 'dial_tick'
  | 'dial_major'
  | 'dial_limit'
  | 'shutter_half'
  | 'shutter_release'
  | 'lens_bayonet'
  | 'recipe_detent'
  | 'level_lock'
  | 'save_confirm'
  | 'error_bump';

export interface HardwareFeedbackProfile {
  hasVibrator: boolean;
  hasAmplitudeControl: boolean;
  supportsPrimitives: boolean;
  supportedPrimitives: string[];
  hapticTier: 'lra_primitives' | 'amplitude_waveform' | 'predefined' | 'basic' | 'none';
  hapticChannel?: string;
  systemTouchEnabled?: boolean;
  hasRotationSensor: boolean;
  hasAmbientLightSensor: boolean;
  manufacturer: string;
  deviceModel: string;
  sdkInt: number;
}

export type TailscaleSyncStatus =
  | 'connected'
  | 'synced'
  | 'syncing'
  | 'paired_idle'
  | 'offline'
  | 'error';

export type LightPhase =
  | 'night'
  | 'blue_hour_morning'
  | 'golden_hour_morning'
  | 'daylight'
  | 'golden_hour_evening'
  | 'blue_hour_evening';

export interface AndroidLaunchIntent {
  action: string;
  isSecureLockScreen: boolean;
  isThirdPartyCaptureRequest: boolean;
  outputUri: string | null;
  requestedPreset: string | null;
  requestedMode: string | null;
  requestedFormat: string | null;
  requestedMission: string | null;
  source: string | null;
  rawUri: string | null;
}

export interface DefaultCameraStatus {
  isDefaultCamera: boolean;
  currentDefaultPackage: string | null;
  currentDefaultLabel: string | null;
  packageName: string;
  canOpenDefaultAppsSettings: boolean;
  lockScreenReady: boolean;
  isSimulated?: boolean;
}

export interface HardwareShutterEvent {
  action: HardwareShutterAction;
  keyCode: number;
  keyName: string;
  repeatCount: number;
  mode: HardwareShutterMode;
  timestamp: number;
}

export interface OrientationTelemetry {
  pitchDeg: number;
  rollDeg: number;
  azimuthDeg: number;
  horizonDeg: number;
  isLevel: boolean;
  exifOrientationDegrees: 0 | 90 | 180 | 270;
  ambientLux?: number | null;
  timestamp: number;
}

export interface WidgetConfigState {
  missionId: string;
  activeMissionTitle: string;
  missionPreset: string;
  locationLabel: string;
  lightPhaseLabel: string;
  lightWindowLabel: string;
  lightCountdown: string;
  syncQueueCount: number;
  tailscaleStatus: TailscaleSyncStatus;
  lastShotCount: number;
  updatedAt?: number;
}

export interface PinWidgetResult {
  supported: boolean;
  requested: boolean;
  widgetType: WidgetType;
  isSimulated?: boolean;
}

export interface MediaStoreExifOptions {
  jpegUri?: string;
  rawDngUri?: string;
  fileName?: string;
  iso?: number;
  exposureTimeSeconds?: number;
  apertureFNumber?: number;
  focalLengthMm?: number;
  focalLength35mm?: number;
  lensModel?: string;
  make?: string;
  model?: string;
  whiteBalanceMode?: 'auto' | 'manual';
  whiteBalanceKelvin?: number;
  orientationDegrees?: number;
  gpsLatitude?: number;
  gpsLongitude?: number;
  gpsAltitude?: number;
  missionId?: string;
  missionTitle?: string;
  lutName?: string;
  presetId?: string;
  dualPairId?: string;
  userComment?: string;
}

export interface MediaStoreSaveResult {
  jpegContentUri: string | null;
  rawContentUri: string | null;
  displayName: string;
  savedAt: number;
  isSimulated?: boolean;
}

export interface TailscaleSyncCredentials {
  serverUrl?: string | null;
  bearerToken?: string | null;
  deviceId?: string | null;
  queueDir?: string | null;
}

export interface BackgroundSyncConfig {
  serverUrl?: string;
  queueDir?: string;
  requireUnmetered?: boolean;
  requireCharging?: boolean;
  requireBatteryNotLow?: boolean;
  expedited?: boolean;
  periodicIntervalMinutes?: number;
}

export interface BackgroundSyncScheduleResult {
  scheduled: boolean;
  workId: string;
  periodicWorkId: string | null;
  requireUnmetered: boolean;
  requireCharging: boolean;
  isSimulated?: boolean;
}

export interface SystemIntegrationCapabilities {
  platform: 'android-native' | 'web-simulation';
  supportsDefaultCameraRole: boolean;
  supportsLockScreenLaunch: boolean;
  supportsHomeScreenWidgets: boolean;
  supportsQuickSettingsTile: boolean;
  supportsHardwareShutterKeys: boolean;
  supportsMechanicalHaptics: boolean;
  supportsMediaStoreExif: boolean;
  supportsWorkManagerSync: boolean;
  supportsRotationVectorLevel: boolean;
}

export interface EcosystemAppLink {
  id: 'lobby' | 'revela-photos' | 'nota-bene' | 'google-photos';
  name: string;
  packageName: string;
  deepLink: string;
  description: string;
  installed?: boolean;
}

export interface SunlightLocation {
  name: string;
  latitude: number;
  longitude: number;
  /** Offset from UTC in minutes (e.g., São Paulo BRT = -180). */
  timezoneOffsetMinutes: number;
}

export interface SolarWindow {
  start: Date | null;
  end: Date | null;
  label: string;
}

export interface SunlightSnapshot {
  location: SunlightLocation;
  timestamp: Date;
  solarElevationDeg: number;
  solarAzimuthDeg: number;
  solarNoon: Date;
  sunrise: Date | null;
  sunset: Date | null;
  morningBlueHour: SolarWindow;
  morningGoldenHour: SolarWindow;
  eveningGoldenHour: SolarWindow;
  eveningBlueHour: SolarWindow;
  currentPhase: LightPhase;
  phaseLabelPtBr: string;
  activeWindowLabel: string;
  nextHighlightLabel: string;
  minutesUntilNextHighlight: number | null;
  photographyTipPtBr: string;
}

export type Unsubscribe = () => void;
