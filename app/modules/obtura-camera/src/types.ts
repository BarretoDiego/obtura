/**
 * Obtura Camera2 & S24 Optical Simulator shared contract types.
 * Zero personal hardcoding; compatible with Android Camera2 native module & Web/Demo simulator.
 */

export type LensId = 'ultrawide' | 'wide' | 'tele3x' | 'front';

export type CaptureFormat = 'jpeg' | 'raw_dng' | 'raw_plus_jpeg';

export type BracketingMode = 'off' | 'aeb_1ev' | 'aeb_2ev';

export type AspectRatioMode = '4:3' | '16:9' | '3:2' | '1:1';

export type StyleCategory =
  | 'street'
  | 'portrait'
  | 'landscape'
  | 'night'
  | 'architecture'
  | 'travel'
  | 'macro'
  | 'documentary'
  | 'monochrome'
  | 'custom';

export type ConcurrentLayoutMode = 'pip' | 'split';

export type NoiseReductionMode = 'off' | 'minimal' | 'fast' | 'high_quality';

export type EdgeEnhancementMode = 'off' | 'fast' | 'high_quality';

export type HardwareLevel = 'LEVEL_3' | 'FULL' | 'LIMITED' | 'LEGACY' | 'EXTERNAL';

export interface CameraHardwareLens {
  id: LensId;
  label: string;
  cameraId: string;
  logicalCameraId: string;
  physicalCameraId: string | null;
  facing: 'back' | 'front';
  focalLengthMm: number;
  equiv35mm: number;
  aperture: number;
  sensorWidthMm: number;
  sensorHeightMm: number;
  maxWidth: number;
  maxHeight: number;
  megapixels: number;
  rawSupported: boolean;
  rawWidth: number | null;
  rawHeight: number | null;
  manualSensorSupported: boolean;
  isoRange: [number, number];
  exposureRangeSec: [number, number];
  minFocusDistanceMeters: number | null;
  minFocusDistanceDiopters: number;
  hyperfocalDistanceDiopters: number;
  oisSupported: boolean;
  hardwareLevel: HardwareLevel;
  aeCompRangeEv: [number, number];
  aeCompStepEv: number;
}

export interface ConcurrentCameraPair {
  id: string;
  primaryLensId: LensId;
  secondaryLensId: LensId;
  primaryCameraId: string;
  secondaryCameraId: string;
  mode: 'concurrent_device' | 'logical_substream';
  logicalCameraId: string | null;
  label: string;
}

export interface CameraCapabilities {
  platform: 'android' | 'web' | 'ios' | 'simulator';
  isSimulated: boolean;
  deviceManufacturer: string;
  deviceModel: string;
  isGalaxyS24Family: boolean;
  apiLevel: number;
  hardwareLevel: HardwareLevel;
  supportsRaw: boolean;
  supportsManualSensor: boolean;
  supportsConcurrentCameras: boolean;
  lenses: CameraHardwareLens[];
  concurrentPairs: ConcurrentCameraPair[];
}

export interface ManualCameraSettings {
  lensId: LensId;
  secondaryLensId: LensId | null;
  concurrentMode: boolean;
  concurrentLayout: ConcurrentLayoutMode;
  /** Manual ISO sensitivity, or null for Auto Exposure. */
  iso: number | null;
  /** Manual shutter duration in seconds (e.g. 1/250 = 0.004), or null for Auto Exposure. */
  shutterSpeedSec: number | null;
  /** Exposure compensation in EV stops (-3.0 to +3.0) when in Auto Exposure mode. */
  evCompensation: number;
  /** Manual focus distance in meters (Infinity for infinity focus), or null for Continuous AF. */
  focusDistanceMeters: number | null;
  /** Manual white balance color temperature (2200K–10000K), or null for Auto WB. */
  whiteBalanceKelvin: number | null;
  /** Green (-50) to Magenta (+50) white balance tint adjustment. */
  whiteBalanceTint: number;
  oisEnabled: boolean;
  noiseReductionMode: NoiseReductionMode;
  edgeMode: EdgeEnhancementMode;
  captureFormat: CaptureFormat;
  bracketingMode: BracketingMode;
  aspectRatio: AspectRatioMode;
  styleCategory?: StyleCategory;
}

export interface LiveTelemetry {
  timestampMs: number;
  lensId: LensId;
  /** 64 normalized bins (0..1) */
  lumaHistogram: number[];
  /** 64 normalized bins (0..1) */
  redHistogram: number[];
  /** 64 normalized bins (0..1) */
  greenHistogram: number[];
  /** 64 normalized bins (0..1) */
  blueHistogram: number[];
  /** Percentage of pixels >= 97% luma (Zebra highlight warning) */
  highlightClippingPct: number;
  /** Percentage of pixels <= 3% luma (shadow crush indicator) */
  shadowCrushingPct: number;
  /** 0..100 Sobel edge gradient energy (Focus Peaking telemetry) */
  focusSharpnessScore: number;
  /** Mean frame luminance in 0..1 */
  meanLuma: number;
  effectiveIso: number;
  effectiveShutterSec: number;
  effectiveAperture: number;
  effectiveKelvin: number;
  focusDistanceMeters: number | null;
  hyperfocalMeters: number;
  estimatedEv100: number;
  exposureDeltaEv?: number;
  dofNearMeters?: number;
  dofFarMeters?: number | 'infinity';
  handheldRisk?: boolean;
}

export interface CaptureResultItem {
  id: string;
  uri: string;
  filePath: string;
  format: 'jpeg' | 'raw_dng';
  mimeType: 'image/jpeg' | 'image/x-adobe-dng';
  lensId: LensId;
  width: number;
  height: number;
  sizeBytes: number;
  /** Lowercase 64-character SHA-256 hex digest */
  sha256: string;
  iso: number;
  shutterSpeedSec: number;
  aperture: number;
  focalLengthMm: number;
  equiv35mm: number;
  whiteBalanceKelvin: number | null;
  evOffset: number;
  capturedAtIso: string;
  groupId: string;
  simulated?: boolean;
}

export interface CaptureProgressEvent {
  stage: 'starting' | 'capturing' | 'writing' | 'complete';
  completed: number;
  total: number;
}

export interface CameraErrorEvent {
  code: string;
  message: string;
}

export interface TapFocusResult {
  x: number;
  y: number;
  lockAe: boolean;
}

export type TelemetryUnsubscribe = () => void;

export type RenderPhotoMode = 'preview' | 'save' | 'save_copy';

export interface RenderedPhotoResult {
  uri: string;
  filePath: string;
  galleryUri?: string | null;
  width: number;
  height: number;
  sizeBytes: number;
  sha256: string;
  elapsedMs: number;
  engine: 'cpp' | 'kotlin' | 'web';
  lumaHistogram: number[];
  redHistogram: number[];
  greenHistogram: number[];
  blueHistogram: number[];
  clippedHighlightsPct: number;
  crushedShadowsPct: number;
}
