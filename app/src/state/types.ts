import type {
  AspectRatio,
  BracketingMode,
  CaptureFormat,
  CompositionGuide,
  LensId,
  ManualCameraSettings,
  ResolutionMode,
} from '../camera/presets';
import type { FilmRecipe, RawAdjustments } from '../raw/index';
import type { BridgeStatusResponse } from '../sync/companionClient';

export type AppTab = 'camera' | 'raw' | 'academy' | 'roll' | 'sync';

export type ActiveDial = 'iso' | 'shutter' | 'ev' | 'focus' | 'wb' | null;

export type ShootingMode = 'pro' | 'snap' | 'dual' | 'raw50' | 'night' | 'aeb';

export type DesktopViewportMode = 's24-frame' | 'darkroom-wide';

export type SyncStatus = 'synced' | 'queued' | 'local-only';

export type CaptureContextTag = 'Rua SP' | 'De Bike' | 'Noturna' | 'Trilha' | 'Praia' | 'Arquitetura';

export interface CapturedPhoto {
  id: string;
  fileName: string;
  capturedAtIso: string;
  sceneId: string;
  secondarySceneId?: string;
  title: string;

  // Block 1: Camera & Sensor
  cameraMake: string;
  cameraModel: string;
  lensId: LensId;
  lensLabel: string;
  sensorName: string;
  megapixels: number;
  width: number;
  height: number;
  bitDepth: '12-bit RAW' | '10-bit HEIF' | '8-bit JPEG';
  colorSpace: 'Display P3' | 'sRGB' | 'Linear DNG';
  oisEnabled: boolean;
  hardwareLevel: string;
  captureFormat: CaptureFormat;
  resolutionMode: ResolutionMode;

  // Block 2: Optics & Exposure
  physicalFocalMm: number;
  equiv35mm: number;
  apertureF: number;
  iso: number;
  shutterSpeedSec: number;
  ev100: number;
  evCompensation: number;
  meteringMode: 'Ponderada ao Centro' | 'Matricial' | 'Pontual (Altas Luzes)';
  whiteBalanceKelvin: number;
  whiteBalanceTint: number;
  focusDistanceMeters: number | null;
  hyperfocalMeters: number;
  dofNearMeters: number;
  dofFarMeters: number | null;
  dofRangeLabel: string;
  bracketingMode: BracketingMode;
  dualCamEnabled: boolean;
  secondaryLensId?: LensId;
  dualSyncDeltaMs?: number;
  aspectRatio: AspectRatio;

  // Block 3: Location, Bike & Solar Light
  locationLabel: string;
  neighborhood: string;
  city: string;
  spotId?: string;
  spotName?: string;
  missionId?: string;
  contextTag: CaptureContextTag;
  gpsLatitude?: number;
  gpsLongitude?: number;
  gpsAltitudeM?: number;
  azimuthDeg: number;
  pitchDeg: number;
  rollDeg: number;
  solarPhase: string;
  solarElevationDeg: number;
  weatherNote: string;

  // Block 4: Recipe & Color Telemetry
  recipeId: string;
  recipeName: string;
  recipeShortCode: string;
  adjustmentsSnapshot: RawAdjustments;
  dominantPalette: string[];
  dynamicRangeStops?: number;
  clippedHighlightsPct: number;
  crushedShadowsPct: number;
  focusSharpnessScore: number;
  lumaHistogram: number[];
  redHistogram: number[];
  greenHistogram: number[];
  blueHistogram: number[];

  // Block 5: Integrity, IPTC & Sync
  sha256: string;
  originalFileUri?: string;
  localFileUri?: string;
  localRawUri?: string;
  localSecondaryUri?: string;
  editedAtIso?: string;
  jpegSizeBytes: number;
  rawDngSizeBytes: number | null;
  dualSizeBytes: number | null;
  keywords: string[];
  fieldNotes: string;
  syncStatus: SyncStatus;
  revelaSynced: boolean;
  googlePhotosSynced: boolean;
}

export interface HudToggles {
  showHistogram: boolean;
  showZebra: boolean;
  showPeaking: boolean;
  showLevel: boolean;
  showCoach: boolean;
  guide: CompositionGuide;
}

export interface SyncPreferences {
  serverUrl: string;
  bearerToken: string | null;
  deviceId: string | null;
  serverName: string | null;
  connected: boolean;
  lastCheckedAt: string | null;
  lastLatencyMs: number | null;
  autoSyncEnabled: boolean;
  autoSyncRawDng: boolean;
  autoSyncDualCam: boolean;
  wifiOrTailscaleOnly: boolean;
  bridgeStatus: BridgeStatusResponse | null;
}

export interface AcademyProgressState {
  completedMicroLessonIds: string[];
  completedQuickMissionIds: string[];
  completedDeepLessonIds: string[];
  completedFieldMissionIds: string[];
  visitedSpotIds: string[];
  activeMissionId: string | null;
  activeSpotId: string | null;
}

export interface PersistedAppData {
  customRecipes: FilmRecipe[];
  captures: CapturedPhoto[];
  academy: AcademyProgressState;
  sync: Omit<
    SyncPreferences,
    'bearerToken' | 'deviceId' | 'connected' | 'lastCheckedAt' | 'lastLatencyMs' | 'bridgeStatus'
  >;
  cameraSettings: ManualCameraSettings;
  activeRecipeId: string;
}
