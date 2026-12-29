import { defaultSimulator } from './simulator.ts';
import type {
  CameraCapabilities,
  CaptureResultItem,
  LiveTelemetry,
  ManualCameraSettings,
  RenderPhotoMode,
  RenderedPhotoResult,
  TapFocusResult,
  TelemetryUnsubscribe,
} from './types.ts';

declare const require: ((id: string) => unknown) | undefined;

export * from './types.ts';
export * from './optics.ts';
export {
  DEFAULT_MANUAL_SETTINGS,
  S24_CONCURRENT_PAIRS,
  S24_LENS_PROFILES,
  S24_SIMULATED_CAPABILITIES,
  S24OpticalSimulator,
  defaultSimulator,
  sha256Hex,
} from './simulator.ts';

interface NativeSubscription {
  remove: () => void;
}

interface NativeObturaCameraModule {
  getCameraCapabilities(): Promise<CameraCapabilities>;
  applyCameraSettings(settings: Partial<ManualCameraSettings>): Promise<ManualCameraSettings>;
  setTapFocusAndMeter(x: number, y: number, lockAe: boolean): Promise<TapFocusResult>;
  capturePhoto(): Promise<CaptureResultItem[]>;
  startTelemetry(): Promise<boolean>;
  stopTelemetry(): Promise<boolean>;
  renderEditedPhoto?: (
    sourceUri: string,
    adjustmentsJson: string,
    mode: RenderPhotoMode,
    saveToGallery: boolean,
  ) => Promise<RenderedPhotoResult>;
  publishPhotoToGallery?: (
    sourceUri: string,
    displayName: string | null,
  ) => Promise<string | null>;
  addListener?: (eventName: string, listener: (payload: LiveTelemetry) => void) => NativeSubscription;
}

type ExpoModuleLoader = {
  requireOptionalNativeModule?: <T = unknown>(moduleName: string) => T | null;
};

let cachedNativeLookupDone = false;
let cachedNativeModule: NativeObturaCameraModule | null = null;

/**
 * Safely loads the native Android `ObturaCamera` Expo Module when running inside a native
 * Expo/React Native build, without ever throwing on Web, iOS, Expo Go, or pure Node.js tests.
 */
function loadNativeObturaCamera(): NativeObturaCameraModule | null {
  if (cachedNativeLookupDone) {
    return cachedNativeModule;
  }
  cachedNativeLookupDone = true;

  // 1. Check Expo JSI global registry first (present in Expo SDK 50+ native builds)
  const g = globalThis as unknown as {
    expo?: { modules?: Record<string, unknown> };
  };
  const globalMod = g.expo?.modules?.ObturaCamera as NativeObturaCameraModule | undefined;
  if (globalMod && typeof globalMod.getCameraCapabilities === 'function') {
    cachedNativeModule = globalMod;
    return cachedNativeModule;
  }

  // 2. Try CommonJS `require('expo')` -> `requireOptionalNativeModule('ObturaCamera')`
  //    Guards `typeof require === 'function'` so pure Node ESM tests never crash.
  try {
    if (typeof require === 'function') {
      const expoPkg = require('expo') as ExpoModuleLoader | null;
      if (expoPkg && typeof expoPkg.requireOptionalNativeModule === 'function') {
        const mod = expoPkg.requireOptionalNativeModule<NativeObturaCameraModule>('ObturaCamera');
        if (mod && typeof mod.getCameraCapabilities === 'function') {
          cachedNativeModule = mod;
          return cachedNativeModule;
        }
      }
    }
  } catch {
    // Transparently fall back to the S24 Optical Simulator
  }

  cachedNativeModule = null;
  return null;
}

/**
 * Returns true when running on Android with the native Camera2 `ObturaCamera` Expo Module linked.
 */
export function isNativeCamera2Available(): boolean {
  return loadNativeObturaCamera() !== null;
}

/**
 * Inspects available lenses, RAW/DNG support, manual sensor ranges, and concurrent camera pairs.
 * Uses Camera2 on Android native builds and falls back to the Galaxy S24 Optical Simulator elsewhere.
 */
export async function getCameraCapabilities(): Promise<CameraCapabilities> {
  const nativeMod = loadNativeObturaCamera();
  if (nativeMod) {
    return nativeMod.getCameraCapabilities();
  }
  return defaultSimulator.getCapabilities();
}

/**
 * Applies manual or auto camera controls (lens, ISO, shutter, EV, manual focus, Kelvin/Tint WB,
 * OIS, RAW/JPEG format, AEB bracketing, concurrent dual camera) and returns the clamped state.
 */
export async function applyCameraSettings(
  settings: Partial<ManualCameraSettings>,
): Promise<ManualCameraSettings> {
  const nativeMod = loadNativeObturaCamera();
  if (nativeMod) {
    return nativeMod.applyCameraSettings(settings);
  }
  return defaultSimulator.applySettings(settings);
}

/**
 * Sets normalized tap-to-focus / tap-to-meter coordinates in `[0..1]` with optional AE lock.
 */
export async function setTapFocusAndMeter(
  x: number,
  y: number,
  lockAe: boolean = false,
): Promise<TapFocusResult> {
  const nativeMod = loadNativeObturaCamera();
  if (nativeMod) {
    return nativeMod.setTapFocusAndMeter(x, y, lockAe);
  }
  return defaultSimulator.setTapFocusAndMeter(x, y, lockAe);
}

/**
 * Captures one or more still photos (single JPEG, RAW DNG, RAW+JPEG, AEB bracketed burst,
 * or synchronized dual-camera concurrent capture).
 */
export async function capturePhoto(): Promise<CaptureResultItem[]> {
  const nativeMod = loadNativeObturaCamera();
  if (nativeMod) {
    return nativeMod.capturePhoto();
  }
  return defaultSimulator.capturePhoto();
}

/**
 * Starts a throttled (~15 Hz by default) live optical telemetry stream emitting 64-bin Luma/RGB
 * histograms, Zebra highlight clipping %, shadow crushing %, and Focus Peaking sharpness score.
 *
 * Returns an unsubscribe function that cleanly stops the stream.
 */
export function startTelemetryStream(
  onTelemetry: (telemetry: LiveTelemetry) => void,
  intervalMs: number = 66,
): TelemetryUnsubscribe {
  const nativeMod = loadNativeObturaCamera();
  if (nativeMod && typeof nativeMod.addListener === 'function') {
    const subscription = nativeMod.addListener('onTelemetry', onTelemetry);
    void nativeMod.startTelemetry().catch(() => {
      // Ignore transient startup errors when view is still mounting
    });
    return () => {
      subscription.remove();
      void nativeMod.stopTelemetry().catch(() => {});
    };
  }

  // Simulator mode: emit immediately and then at the requested cadence
  onTelemetry(defaultSimulator.sampleTelemetry());
  const timer = setInterval(() => {
    onTelemetry(defaultSimulator.sampleTelemetry());
  }, Math.max(16, intervalMs));

  return () => {
    clearInterval(timer);
  };
}

/**
 * Renders a photo natively in C++20 (`raw_processor.cpp`) on Android with all 27 RAW/Film
 * adjustments and returns the rendered JPEG URI + real 64-bin RGB/Luma histograms.
 * Returns `null` on Web/simulator where instant CSS/Canvas preview is used instead.
 */
export async function renderEditedPhoto(
  sourceUri: string,
  adjustmentsJson: string,
  mode: RenderPhotoMode = 'preview',
  saveToGallery: boolean = false,
): Promise<RenderedPhotoResult | null> {
  const nativeMod = loadNativeObturaCamera();
  if (nativeMod && typeof nativeMod.renderEditedPhoto === 'function') {
    return nativeMod.renderEditedPhoto(sourceUri, adjustmentsJson, mode, saveToGallery);
  }
  return null;
}

/**
 * Publishes an existing local JPEG photo into the Android MediaStore Gallery (`DCIM/Obtura`).
 */
export async function publishPhotoToGallery(
  sourceUri: string,
  displayName?: string | null,
): Promise<string | null> {
  const nativeMod = loadNativeObturaCamera();
  if (nativeMod && typeof nativeMod.publishPhotoToGallery === 'function') {
    return nativeMod.publishPhotoToGallery(sourceUri, displayName ?? null);
  }
  return null;
}
