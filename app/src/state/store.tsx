import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Image, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EncodingType, readAsStringAsync } from 'expo-file-system';

import {
  applyCameraSettings as applyNativeCameraSettings,
  capturePhoto as captureNativePhoto,
  computeExposureEvDelta,
  getCameraCapabilities,
  isNativeCamera2Available,
  publishPhotoToGallery,
  renderEditedPhoto,
  setTapFocusAndMeter,
  startTelemetryStream,
  type CameraCapabilities,
  type LiveTelemetry as Camera2LiveTelemetry,
} from '../../modules/obtura-camera/src/index';
import {
  SAO_PAULO_LOCATION,
  addHardwareShutterListener,
  addLaunchIntentListener,
  completeExternalImageCapture,
  buildEcosystemLinks,
  calculateSunlightSnapshot,
  formatLightCountdownPtBr,
  getDefaultCameraStatus,
  getHardwareShutterMode,
  getLaunchCameraIntent,
  getSimulatedPinnedWidgets,
  openDefaultCameraSettings,
  openEcosystemApp,
  requestPinWidget,
  setHardwareShutterMode as setSystemHardwareShutterMode,
  startOrientationTelemetry,
  triggerMechanicalHaptic,
  updateWidgetsState,
  type DefaultCameraStatus,
  type EcosystemAppLink,
  type HardwareShutterMode,
  type OrientationTelemetry,
  type SunlightSnapshot,
  type WidgetType,
} from '../../modules/obtura-system/src/index';
import {
  S24_LENS_SPECS,
  VIEWFINDER_SCENES,
  computeHyperfocalRange,
  getPresetById,
  getSceneById,
  type CompositionGuide,
  type LiveTelemetry as CoachLiveTelemetry,
  type ManualCameraSettings,
} from '../camera/presets';
import {
  evaluateLiveCoach,
  evaluateShotCritique,
  getMissionById,
  getQuickMissionById,
  type CoachTip,
} from '../learning/index';
import { getPhotoSpotById } from '../learning/spotsAtlas';
import {
  DEFAULT_RAW_ADJUSTMENTS,
  FAMOUS_FILM_RECIPES,
  clampRawAdjustments,
  createCustomRecipe,
  diffAdjustments,
  type FilmRecipe,
  type RawAdjustments,
  type RecipeSlot,
} from '../raw/index';
import {
  CompanionApiError,
  analyzeCaptureOnCompanion,
  checkCompanionHealth,
  checkSyncHashes,
  fetchCompanionRecipes,
  fetchIntegrationsStatus,
  pushRecipeToCompanion,
  resolveImageBase64ForUpload,
  triggerGooglePhotosBridgeRun,
  uploadCaptureToCompanion,
  type CompanionCaptureAnalysis,
} from '../sync/companionClient';
import { generateXmpSidecar, sha256HexString } from '../sync/pairing';
import {
  clearSecureCredentials,
  isSameServerOrigin,
  loadSecureCredentials,
  saveSecureCredentials,
} from '../sync/secureTokenStore';
import { getSceneImage } from '../theme/assets';
import { createSeedCaptures } from './seedCaptures';
import type {
  AcademyProgressState,
  ActiveDial,
  AppTab,
  CapturedPhoto,
  CaptureContextTag,
  DesktopViewportMode,
  HudToggles,
  PersistedAppData,
  ShootingMode,
  SyncPreferences,
} from './types';

const STORAGE_KEY = 'obtura.app.state.v1';

const DEFAULT_CAMERA_STATE: ManualCameraSettings = {
  lensId: 'wide',
  dualCamEnabled: false,
  secondaryLensId: 'ultrawide',
  iso: 'auto',
  shutterSpeedSec: 'auto',
  evCompensation: 0,
  focusDistanceMeters: 'auto',
  whiteBalanceKelvin: 'auto',
  whiteBalanceTint: 0,
  captureFormat: 'jpeg',
  resolutionMode: 'standard',
  bracketingMode: 'off',
  oisEnabled: true,
  lutId: 'ricoh-gr-positive',
  aspectRatio: '3:2',
};

const DEFAULT_ACADEMY_STATE: AcademyProgressState = {
  completedMicroLessonIds: ['ml-01-01', 'ml-01-02', 'ml-01-03'],
  completedQuickMissionIds: ['qm-01-janela-45'],
  completedDeepLessonIds: ['l01-obturador-movimento'],
  completedFieldMissionIds: [],
  visitedSpotIds: ['spot-paulista-masp', 'spot-minhocao-elevado', 'spot-centro-viaduto-cha'],
  activeMissionId: 'sp-paulista-neon',
  activeSpotId: null,
};

const DEFAULT_SYNC_PREFS: SyncPreferences = {
  serverUrl: Platform.OS === 'web' ? 'http://127.0.0.1:4600' : '',
  bearerToken: null,
  deviceId: null,
  serverName: null,
  connected: false,
  lastCheckedAt: null,
  lastLatencyMs: null,
  autoSyncEnabled: true,
  autoSyncRawDng: true,
  autoSyncDualCam: true,
  wifiOrTailscaleOnly: true,
  bridgeStatus: null,
};

function isDemoOrSimulatorRuntime(): boolean {
  const demoEnv =
    typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_DEMO_MODE === '1';
  return Platform.OS !== 'android' || demoEnv;
}

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'amber' | 'emerald' | 'crimson' | 'cyan';
}

export interface ObturaContextValue {
  // Navigation & shell
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  isSecureLockScreen: boolean;
  lockedSessionCaptureIds: string[];
  desktopViewportMode: DesktopViewportMode;
  setDesktopViewportMode: (mode: DesktopViewportMode) => void;
  toast: ToastNotice | null;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;

  // Camera & Viewfinder
  cameraSettings: ManualCameraSettings;
  updateCameraSettings: (patch: Partial<ManualCameraSettings>) => void;
  shootingMode: ShootingMode;
  applyShootingMode: (mode: ShootingMode) => void;
  activeDial: ActiveDial;
  setActiveDial: (dial: ActiveDial) => void;
  activeSceneId: string;
  setActiveSceneId: (sceneId: string) => void;
  hud: HudToggles;
  toggleHud: (key: keyof Omit<HudToggles, 'guide'>) => void;
  setCompositionGuide: (guide: CompositionGuide) => void;
  tapFocusPoint: { x: number; y: number; locked: boolean } | null;
  handleTapFocus: (x: number, y: number, lockAe?: boolean) => void;
  shutterFlashing: boolean;
  triggerCapture: () => Promise<CapturedPhoto | null>;

  // Live Optics, Telemetry & Coach
  capabilities: CameraCapabilities | null;
  telemetry: Camera2LiveTelemetry;
  orientation: OrientationTelemetry;
  sunlight: SunlightSnapshot;
  coachTips: CoachTip[];

  // Film Recipes & RAW Studio
  allRecipes: FilmRecipe[];
  customRecipes: FilmRecipe[];
  activeRecipe: FilmRecipe;
  selectRecipe: (recipeId: string) => void;
  rawStudioAdjustments: RawAdjustments;
  setRawStudioAdjustments: (next: RawAdjustments) => void;
  updateRawAdjustment: <K extends keyof RawAdjustments>(key: K, value: RawAdjustments[K]) => void;
  applyRawAdjustmentsPatch: (patch: Partial<RawAdjustments>) => void;
  resetRawStudioToRecipe: (recipeId?: string) => void;
  saveCustomRecipe: (input: {
    name: string;
    slot?: RecipeSlot;
    description?: string;
    bestFor?: string;
    adjustments: RawAdjustments;
  }) => FilmRecipe;
  deleteCustomRecipe: (id: string) => void;
  rawStudioPhotoId: string | null;
  selectRawStudioPhoto: (photoId: string | null) => void;
  openPhotoInRawStudio: (photoId: string) => void;
  savePhotoEdits: (
    photoId: string,
    adjustments: RawAdjustments,
    recipeOverride?: FilmRecipe,
  ) => Promise<CapturedPhoto | null>;
  savePhotoEditsAsCopy: (
    photoId: string,
    adjustments: RawAdjustments,
    recipeOverride?: FilmRecipe,
  ) => Promise<CapturedPhoto | null>;
  revertPhotoToOriginal: (photoId: string) => Promise<boolean>;

  // Captures / Roll
  captures: CapturedPhoto[];
  visibleCaptures: CapturedPhoto[];
  selectedPhotoId: string | null;
  setSelectedPhotoId: (id: string | null) => void;
  updatePhotoNotes: (id: string, notes: string) => void;
  deletePhoto: (id: string) => void;
  exportPhotoXmp: (photo: CapturedPhoto) => string;

  // Academy & Atlas SP
  academy: AcademyProgressState;
  toggleMicroLessonComplete: (id: string) => void;
  toggleQuickMissionComplete: (id: string) => void;
  toggleDeepLessonComplete: (id: string) => void;
  toggleFieldMissionComplete: (id: string) => void;
  toggleSpotVisited: (spotId: string) => void;
  launchPracticeInViewfinder: (options: {
    patch?: Partial<ManualCameraSettings>;
    presetId?: string;
    recipeId?: string;
    guide?: CompositionGuide;
    sceneId?: string;
    missionId?: string | null;
    spotId?: string | null;
    label: string;
  }) => void;

  // System, Android OS, Widgets & Companion Sync
  syncPrefs: SyncPreferences;
  updateSyncPrefs: (patch: Partial<SyncPreferences>) => void;
  completePairingSession: (params: {
    serverUrl: string;
    token: string;
    deviceId: string;
    serverName: string;
  }) => Promise<boolean>;
  disconnectCompanion: () => void;
  pingCompanion: (
    overrideUrl?: string,
    overrideToken?: string | null,
    silent?: boolean,
  ) => Promise<boolean>;
  syncQueuedCapturesNow: () => Promise<number>;
  runGooglePhotosBridge: () => Promise<void>;
  analyzePhotoOnCompanion: (photoId: string) => Promise<CompanionCaptureAnalysis>;
  defaultCameraStatus: DefaultCameraStatus;
  toggleDefaultCameraSettings: () => void;
  hardwareShutterMode: HardwareShutterMode;
  changeHardwareShutterMode: (mode: HardwareShutterMode) => void;
  pinnedWidgets: WidgetType[];
  pinAndroidWidget: (type: WidgetType) => Promise<void>;
  ecosystemLinks: EcosystemAppLink[];
  openEcosystem: (link: EcosystemAppLink) => void;
}

const ObturaContext = createContext<ObturaContextValue | null>(null);

function loadPersistedData(): Partial<PersistedAppData> | null {
  try {
    const win = typeof globalThis !== 'undefined' ? (globalThis as { window?: Window }).window : undefined;
    const raw = win?.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedAppData>;
  } catch {
    return null;
  }
}

function savePersistedData(data: PersistedAppData): void {
  try {
    const win = typeof globalThis !== 'undefined' ? (globalThis as { window?: Window }).window : undefined;
    win?.localStorage?.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota / native storage absence
  }
}

function makeInitialTelemetry(): Camera2LiveTelemetry {
  const bins = Array.from({ length: 64 }, (_, i) => {
    const x = i / 63;
    return Number((Math.exp(-Math.pow((x - 0.45) / 0.24, 2)) * 0.85).toFixed(3));
  });
  return {
    timestampMs: Date.now(),
    lensId: 'wide',
    lumaHistogram: bins,
    redHistogram: bins,
    greenHistogram: bins,
    blueHistogram: bins,
    highlightClippingPct: 1.8,
    shadowCrushingPct: 8.2,
    focusSharpnessScore: 88,
    meanLuma: 0.46,
    effectiveIso: 400,
    effectiveShutterSec: 1 / 125,
    effectiveAperture: 1.8,
    effectiveKelvin: 5200,
    focusDistanceMeters: null,
    hyperfocalMeters: 2.38,
    estimatedEv100: 10.5,
    exposureDeltaEv: 0,
    dofNearMeters: 1.2,
    dofFarMeters: 'infinity',
    handheldRisk: false,
  };
}

function makeDynamicHistogram(baseBins: number[], evShift: number, monochrome: boolean): {
  luma: number[];
  red: number[];
  green: number[];
  blue: number[];
  clipHi: number;
  crushLo: number;
} {
  const shiftBins = Math.round(evShift * 8);
  const shiftArr = (arr: number[], delta: number) =>
    arr.map((_, idx) => {
      const src = Math.max(0, Math.min(63, idx - delta));
      return arr[src] ?? 0.05;
    });

  const luma = shiftArr(baseBins, shiftBins);
  const red = monochrome ? luma : shiftArr(baseBins, shiftBins + 2);
  const green = monochrome ? luma : luma;
  const blue = monochrome ? luma : shiftArr(baseBins, shiftBins - 2);

  const hiSum = luma.slice(60).reduce((a, b) => a + b, 0);
  const loSum = luma.slice(0, 4).reduce((a, b) => a + b, 0);
  const total = Math.max(1, luma.reduce((a, b) => a + b, 0));

  return {
    luma,
    red,
    green,
    blue,
    clipHi: Number(Math.min(45, (hiSum / total) * 140 + Math.max(0, evShift - 0.8) * 9).toFixed(1)),
    crushLo: Number(Math.min(45, (loSum / total) * 140 + Math.max(0, -evShift - 0.8) * 9).toFixed(1)),
  };
}

function resolveAssetUriForPhoto(photo: CapturedPhoto): string | null {
  if (photo.localFileUri) return photo.localFileUri;
  if (Platform.OS === 'web') {
    const src = getSceneImage(photo.sceneId);
    if (typeof src === 'string') return src;
    if (typeof Image.resolveAssetSource === 'function') {
      const resolved = Image.resolveAssetSource(src);
      if (resolved?.uri) return resolved.uri;
    }
    if (src && typeof src === 'object' && 'uri' in src && typeof (src as { uri?: string }).uri === 'string') {
      return (src as { uri: string }).uri;
    }
  }
  return null;
}

export const ObturaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loaded, setLoaded] = useState<{ data: Partial<PersistedAppData> | null } | null>(
    () => Platform.OS === 'web' ? { data: loadPersistedData() } : null,
  );

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (active) setLoaded({ data: raw ? JSON.parse(raw) as Partial<PersistedAppData> : null });
      })
      .catch(() => {
        if (active) setLoaded({ data: null });
      });
    return () => { active = false; };
  }, []);

  if (!loaded) return null;
  return <LoadedObturaProvider persisted={loaded.data}>{children}</LoadedObturaProvider>;
};

const LoadedObturaProvider: React.FC<{
  children: React.ReactNode;
  persisted: Partial<PersistedAppData> | null;
}> = ({ children, persisted }) => {
  const initialLaunchIntent = useMemo(() => getLaunchCameraIntent(), []);

  const [isSecureLockScreen, setIsSecureLockScreen] = useState<boolean>(
    initialLaunchIntent.isSecureLockScreen,
  );
  const [lockedSessionCaptureIds, setLockedSessionCaptureIds] = useState<string[]>([]);
  const [activeTab, setActiveTabState] = useState<AppTab>('camera');
  const [desktopViewportMode, setDesktopViewportMode] =
    useState<DesktopViewportMode>('darkroom-wide');
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const [cameraSettings, setCameraSettings] = useState<ManualCameraSettings>(() => ({
    ...DEFAULT_CAMERA_STATE,
    ...(persisted?.cameraSettings ?? {}),
  }));
  const [shootingMode, setShootingMode] = useState<ShootingMode>('pro');
  const [activeDial, setActiveDial] = useState<ActiveDial>(null);
  const [activeSceneId, setActiveSceneId] = useState<string>('paulista-neon');
  const [hud, setHud] = useState<HudToggles>({
    showHistogram: true,
    showZebra: false,
    showPeaking: true,
    showLevel: true,
    showCoach: true,
    guide: 'thirds',
  });
  const [tapFocusPoint, setTapFocusPoint] = useState<{
    x: number;
    y: number;
    locked: boolean;
  } | null>(null);
  const [shutterFlashing, setShutterFlashing] = useState(false);

  const [customRecipes, setCustomRecipes] = useState<FilmRecipe[]>(
    () => persisted?.customRecipes ?? [],
  );
  const [activeRecipeId, setActiveRecipeId] = useState<string>(
    () => persisted?.activeRecipeId ?? 'ricoh-gr-positive',
  );
  const [rawStudioAdjustments, setRawStudioAdjustments] = useState<RawAdjustments>(() => {
    const allInit = [...FAMOUS_FILM_RECIPES, ...(persisted?.customRecipes ?? [])];
    const initial =
      allInit.find((r) => r.id === (persisted?.activeRecipeId ?? 'ricoh-gr-positive')) ??
      FAMOUS_FILM_RECIPES[0];
    return { ...initial.adjustments };
  });
  const [rawStudioPhotoId, setRawStudioPhotoId] = useState<string | null>(null);

  const [captures, setCaptures] = useState<CapturedPhoto[]>(() =>
    persisted?.captures ?? (isDemoOrSimulatorRuntime() ? createSeedCaptures() : []),
  );
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);

  const [academy, setAcademy] = useState<AcademyProgressState>(() => ({
    ...DEFAULT_ACADEMY_STATE,
    ...(isDemoOrSimulatorRuntime() ? {} : {
      completedMicroLessonIds: [],
      completedQuickMissionIds: [],
      completedDeepLessonIds: [],
      visitedSpotIds: [],
      activeMissionId: null,
    }),
    ...(persisted?.academy ?? {}),
  }));

  // Never hydrate bearerToken from localStorage; loaded only from SecureStore on native
  const [syncPrefs, setSyncPrefs] = useState<SyncPreferences>(() => ({
    ...DEFAULT_SYNC_PREFS,
    ...(persisted?.sync ?? {}),
    bearerToken: null,
    deviceId: null,
  }));

  const [capabilities, setCapabilities] = useState<CameraCapabilities | null>(null);
  const [rawTelemetry, setRawTelemetry] = useState<Camera2LiveTelemetry>(makeInitialTelemetry);
  const [orientation, setOrientation] = useState<OrientationTelemetry>({
    pitchDeg: 0.4,
    rollDeg: 0.2,
    azimuthDeg: 214,
    horizonDeg: 0.2,
    isLevel: true,
    exifOrientationDegrees: 0,
    timestamp: Date.now(),
  });
  const [sunlight, setSunlight] = useState<SunlightSnapshot>(() =>
    calculateSunlightSnapshot(new Date(), SAO_PAULO_LOCATION),
  );
  const [defaultCameraStatus, setDefaultCameraStatus] = useState<DefaultCameraStatus>(() =>
    getDefaultCameraStatus(),
  );
  const [hardwareShutterMode, setHardwareShutterModeState] = useState<HardwareShutterMode>(() =>
    getHardwareShutterMode(),
  );
  const [pinnedWidgets, setPinnedWidgets] = useState<WidgetType[]>(() =>
    getSimulatedPinnedWidgets(),
  );
  const ecosystemLinks = useMemo(() => buildEcosystemLinks(), []);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'amber') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Guard tab navigation under secure lockscreen mode
  const setActiveTab = useCallback(
    (tab: AppTab) => {
      if (isSecureLockScreen && tab !== 'camera' && tab !== 'roll') {
        showToast(
          'Desbloqueie o aparelho para acessar o rolo completo e configurações',
          'crimson',
        );
        return;
      }
      setActiveTabState(tab);
    },
    [isSecureLockScreen, showToast],
  );

  // Under secure lockscreen, expose ONLY photos captured during the locked session
  const visibleCaptures = useMemo(() => {
    if (!isSecureLockScreen) return captures;
    const allowed = new Set(lockedSessionCaptureIds);
    return captures.filter((c) => allowed.has(c.id));
  }, [isSecureLockScreen, captures, lockedSessionCaptureIds]);

  const allRecipes = useMemo(
    () => [...FAMOUS_FILM_RECIPES, ...customRecipes],
    [customRecipes],
  );

  const activeRecipe = useMemo(
    () => allRecipes.find((r) => r.id === activeRecipeId) ?? FAMOUS_FILM_RECIPES[0],
    [allRecipes, activeRecipeId],
  );

  // Persist non-sensitive app data (NEVER writes bearerToken or deviceId to localStorage)
  useEffect(() => {
    const data: PersistedAppData = {
      customRecipes,
      captures: Platform.OS === 'web' ? captures.slice(0, 60) : captures,
      academy,
      sync: {
        serverUrl: syncPrefs.serverUrl,
        serverName: syncPrefs.serverName,
        autoSyncEnabled: syncPrefs.autoSyncEnabled,
        autoSyncRawDng: syncPrefs.autoSyncRawDng,
        autoSyncDualCam: syncPrefs.autoSyncDualCam,
        wifiOrTailscaleOnly: syncPrefs.wifiOrTailscaleOnly,
      },
      cameraSettings,
      activeRecipeId,
    };
    if (Platform.OS === 'web') savePersistedData(data);
    else void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
  }, [customRecipes, captures, academy, syncPrefs, cameraSettings, activeRecipeId]);

  // Hydrate origin-bound credentials from SecureStore on native
  useEffect(() => {
    let active = true;
    loadSecureCredentials()
      .then((creds) => {
        if (!active || !creds) return;
        setSyncPrefs((prev) => {
          if (prev.serverUrl && !isSameServerOrigin(prev.serverUrl, creds.serverUrl)) {
            return prev;
          }
          return {
            ...prev,
            serverUrl: creds.serverUrl,
            bearerToken: creds.token,
            deviceId: creds.deviceId,
            serverName: creds.serverName,
          };
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Boot hardware capabilities, telemetry stream, orientation, solar clock & launch intents
  useEffect(() => {
    let mounted = true;
    getCameraCapabilities()
      .then((caps) => {
        if (mounted) setCapabilities(caps);
      })
      .catch(() => {});

    const unsubTelemetry = startTelemetryStream((sample) => {
      if (mounted) setRawTelemetry(sample);
    }, 350);

    const unsubOrientation = startOrientationTelemetry((sample) => {
      if (mounted) setOrientation(sample);
    }, 180);

    const solarTimer = setInterval(() => {
      if (mounted) setSunlight(calculateSunlightSnapshot(new Date(), SAO_PAULO_LOCATION));
    }, 60_000);

    const applyIntent = (intent: ReturnType<typeof getLaunchCameraIntent>) => {
      setIsSecureLockScreen(intent.isSecureLockScreen);
      if (intent.isSecureLockScreen) {
        setLockedSessionCaptureIds([]);
        setSelectedPhotoId(null);
        setActiveTabState('camera');
      }
      if (intent.requestedPreset) {
        const preset = getPresetById(intent.requestedPreset);
        if (preset) {
          setCameraSettings((prev) => ({ ...prev, ...preset.settings }));
        }
      }
      if (intent.requestedMode === 'dual') {
        setCameraSettings((prev) => ({ ...prev, dualCamEnabled: true }));
        setShootingMode('dual');
      } else if (intent.requestedMode === 'snap') {
        setCameraSettings((prev) => ({
          ...prev,
          lensId: 'wide',
          focusDistanceMeters: 2.5,
          shutterSpeedSec: 1 / 500,
        }));
        setShootingMode('snap');
      }
    };

    applyIntent(initialLaunchIntent);
    const unsubIntent = addLaunchIntentListener((nextIntent) => {
      if (mounted) applyIntent(nextIntent);
    });

    return () => {
      mounted = false;
      unsubTelemetry();
      unsubOrientation();
      unsubIntent();
      clearInterval(solarTimer);
    };
  }, [initialLaunchIntent]);

  // Push live solar & sync summary into Android Widgets state
  useEffect(() => {
    const queuedCount = captures.filter((c) => c.syncStatus !== 'synced').length;
    const activeMission = academy.activeMissionId
      ? getMissionById(academy.activeMissionId)?.title ??
        getQuickMissionById(academy.activeMissionId)?.title
      : null;

    updateWidgetsState({
      missionId: academy.activeMissionId ?? 'sp-paulista-neon',
      activeMissionTitle: activeMission ?? 'Rua SP · Golden Hour',
      locationLabel: SAO_PAULO_LOCATION.name,
      lightPhaseLabel: sunlight.phaseLabelPtBr,
      lightWindowLabel: sunlight.activeWindowLabel,
      lightCountdown: formatLightCountdownPtBr(sunlight),
      syncQueueCount: queuedCount,
      tailscaleStatus: syncPrefs.connected ? 'connected' : 'offline',
      lastShotCount: captures.length,
    });
  }, [captures, academy.activeMissionId, sunlight, syncPrefs.connected]);

  const updateCameraSettings = useCallback((patch: Partial<ManualCameraSettings>) => {
    setCameraSettings((previous) => ({ ...previous, ...patch }));
  }, []);

  useEffect(() => {
    void applyNativeCameraSettings({
      lensId: cameraSettings.lensId,
      secondaryLensId: cameraSettings.dualCamEnabled ? cameraSettings.secondaryLensId : null,
      concurrentMode: cameraSettings.dualCamEnabled,
      iso: typeof cameraSettings.iso === 'number' ? cameraSettings.iso : null,
      shutterSpeedSec: typeof cameraSettings.shutterSpeedSec === 'number' ? cameraSettings.shutterSpeedSec : null,
      evCompensation: cameraSettings.evCompensation,
      focusDistanceMeters:
        typeof cameraSettings.focusDistanceMeters === 'number' ? cameraSettings.focusDistanceMeters : null,
      whiteBalanceKelvin:
        typeof cameraSettings.whiteBalanceKelvin === 'number' ? cameraSettings.whiteBalanceKelvin : null,
      whiteBalanceTint: cameraSettings.whiteBalanceTint,
      oisEnabled: cameraSettings.oisEnabled,
      captureFormat: cameraSettings.captureFormat === 'raw+jpeg' ? 'raw_plus_jpeg' : 'jpeg',
      bracketingMode:
        cameraSettings.bracketingMode === 'aeb3_2ev'
          ? 'aeb_2ev'
          : cameraSettings.bracketingMode === 'off'
            ? 'off'
            : 'aeb_1ev',
    }).catch(() => {});
  }, [cameraSettings]);

  // Compute scene-coupled live telemetry for HUD & Coach
  const telemetry = useMemo<Camera2LiveTelemetry>(() => {
    if (!isDemoOrSimulatorRuntime()) return rawTelemetry;
    const scene = getSceneById(activeSceneId);
    const lensSpec = S24_LENS_SPECS[cameraSettings.lensId];
    const effectiveIso =
      typeof cameraSettings.iso === 'number' ? cameraSettings.iso : rawTelemetry.effectiveIso;
    const effectiveShutter =
      typeof cameraSettings.shutterSpeedSec === 'number'
        ? cameraSettings.shutterSpeedSec
        : rawTelemetry.effectiveShutterSec;

    const rawDelta =
      typeof cameraSettings.iso === 'number' || typeof cameraSettings.shutterSpeedSec === 'number'
        ? computeExposureEvDelta(effectiveIso, effectiveShutter, lensSpec.apertureF, scene.baseEv100) +
          cameraSettings.evCompensation
        : cameraSettings.evCompensation;
    const clampedDelta = Math.max(-3, Math.min(3, Number(rawDelta.toFixed(2))));

    const hist = makeDynamicHistogram(
      rawTelemetry.lumaHistogram,
      clampedDelta + rawStudioAdjustments.exposureEv * 0.5,
      rawStudioAdjustments.monochrome,
    );

    const focusMeters =
      typeof cameraSettings.focusDistanceMeters === 'number'
        ? cameraSettings.focusDistanceMeters
        : scene.subjectDistanceMeters;
    const focusDiff = Math.abs(focusMeters - scene.subjectDistanceMeters);
    const sharpness = Math.max(
      18,
      Math.min(99, Math.round(96 - focusDiff * (cameraSettings.lensId === 'ultrawide' ? 3 : 10))),
    );
    const hf = computeHyperfocalRange(cameraSettings.lensId, focusMeters);

    return {
      ...rawTelemetry,
      lensId: cameraSettings.lensId,
      lumaHistogram: hist.luma,
      redHistogram: hist.red,
      greenHistogram: hist.green,
      blueHistogram: hist.blue,
      highlightClippingPct: hist.clipHi,
      shadowCrushingPct: hist.crushLo,
      focusSharpnessScore: sharpness,
      effectiveIso,
      effectiveShutterSec: effectiveShutter,
      effectiveAperture: lensSpec.apertureF,
      effectiveKelvin:
        typeof cameraSettings.whiteBalanceKelvin === 'number'
          ? cameraSettings.whiteBalanceKelvin
          : scene.ambientKelvin,
      focusDistanceMeters:
        typeof cameraSettings.focusDistanceMeters === 'number'
          ? cameraSettings.focusDistanceMeters
          : null,
      hyperfocalMeters: hf.hyperfocalMeters,
      estimatedEv100: scene.baseEv100,
      exposureDeltaEv: clampedDelta,
      dofNearMeters: hf.nearMeters,
      dofFarMeters: hf.farMeters ?? 'infinity',
    };
  }, [activeSceneId, cameraSettings, rawTelemetry, rawStudioAdjustments]);

  const coachTips = useMemo<CoachTip[]>(() => {
    const coachTel: CoachLiveTelemetry = {
      effectiveIso: telemetry.effectiveIso,
      effectiveShutterSpeedSec: telemetry.effectiveShutterSec,
      effectiveApertureF: telemetry.effectiveAperture,
      effectiveFocusDistanceMeters: telemetry.focusDistanceMeters ?? undefined,
      effectiveWhiteBalanceKelvin: telemetry.effectiveKelvin,
      ev100: telemetry.estimatedEv100,
      clippedHighlightsPct: telemetry.highlightClippingPct,
      crushedShadowsPct: telemetry.shadowCrushingPct,
      rollDeg: orientation.rollDeg,
      pitchDeg: orientation.pitchDeg,
      lumaHistogram: telemetry.lumaHistogram,
      focalLengthEquiv35mm: S24_LENS_SPECS[cameraSettings.lensId].equiv35mm,
      hyperfocalNearMeters: telemetry.dofNearMeters,
      hyperfocalFarMeters:
        typeof telemetry.dofFarMeters === 'number' ? telemetry.dofFarMeters : undefined,
    };
    return evaluateLiveCoach({
      settings: cameraSettings,
      telemetry: coachTel,
      activeMissionId: academy.activeMissionId ?? undefined,
    });
  }, [cameraSettings, telemetry, orientation, academy.activeMissionId]);

  const selectRecipe = useCallback(
    (recipeId: string) => {
      const found = allRecipes.find((r) => r.id === recipeId);
      if (!found) return;
      setActiveRecipeId(found.id);
      setRawStudioAdjustments({ ...found.adjustments });
      // Only push camera hardware overrides when selecting a recipe from the live viewfinder,
      // and ALWAYS reset previous recipe WB/EV overrides back to auto/0 so switching out of
      // e.g. CineStill 800T (3400K) never leaves the sensor permanently stuck in tungsten WB!
      if (activeTab === 'camera') {
        updateCameraSettings({
          lutId: found.id,
          evCompensation: found.cameraOverrides?.evCompensation ?? 0,
          whiteBalanceKelvin: found.cameraOverrides?.whiteBalanceKelvin ?? 'auto',
          ...(found.cameraOverrides?.aspectRatio !== undefined
            ? { aspectRatio: found.cameraOverrides.aspectRatio }
            : {}),
        });
      }
      triggerMechanicalHaptic('recipe_detent');
    },
    [allRecipes, activeTab, updateCameraSettings],
  );

  const applyShootingMode = useCallback(
    (mode: ShootingMode) => {
      setShootingMode(mode);
      triggerMechanicalHaptic('dial_major');
      if (mode === 'pro') {
        updateCameraSettings({
          dualCamEnabled: false,
          resolutionMode: 'standard',
          bracketingMode: 'off',
        });
      } else if (mode === 'snap') {
        updateCameraSettings({
          lensId: 'wide',
          dualCamEnabled: false,
          focusDistanceMeters: 2.5,
          shutterSpeedSec: 1 / 500,
          iso: 'auto',
          evCompensation: -0.3,
          captureFormat: 'raw+jpeg',
          resolutionMode: 'standard',
          bracketingMode: 'off',
        });
        showToast('Modo RUA SNAP: Hiperfocal 2.5m · 1/500s pronto para disparo rápido', 'amber');
      } else if (mode === 'dual') {
        updateCameraSettings({
          dualCamEnabled: true,
          lensId: 'wide',
          secondaryLensId:
            cameraSettings.secondaryLensId === 'wide' ? 'ultrawide' : cameraSettings.secondaryLensId,
          resolutionMode: 'standard',
        });
        showToast('Câmeras Paralelas (Dual-Cam) sincronizadas ativadas', 'cyan');
      } else if (mode === 'raw50') {
        updateCameraSettings({
          lensId: 'wide',
          dualCamEnabled: false,
          captureFormat: 'raw+jpeg',
          resolutionMode: '50mp',
          iso: 50,
          bracketingMode: 'off',
        });
        showToast('RAW DNG 50MP Full-Sensor ativado na lente 24mm', 'amber');
      } else if (mode === 'night') {
        updateCameraSettings({
          lensId: 'wide',
          dualCamEnabled: false,
          iso: 800,
          shutterSpeedSec: 1 / 60,
          evCompensation: -0.7,
          whiteBalanceKelvin: 3500,
          oisEnabled: true,
          captureFormat: 'raw+jpeg',
        });
        setActiveRecipeId('cinestill-800t');
        setRawStudioAdjustments({
          ...(FAMOUS_FILM_RECIPES.find((r) => r.id === 'cinestill-800t')?.adjustments ??
            DEFAULT_RAW_ADJUSTMENTS),
        });
        showToast('Modo NOITE SP: 1/60s · ISO 800 · CineStill 800T', 'crimson');
      } else if (mode === 'aeb') {
        updateCameraSettings({
          dualCamEnabled: false,
          captureFormat: 'raw+jpeg',
          bracketingMode: 'aeb3_2ev',
        });
        showToast('Bracketing AEB 3× (±2 EV) armado para alto contraste', 'amber');
      }
    },
    [cameraSettings.secondaryLensId, showToast, updateCameraSettings],
  );

  const toggleHud = useCallback((key: keyof Omit<HudToggles, 'guide'>) => {
    setHud((prev) => ({ ...prev, [key]: !prev[key] }));
    triggerMechanicalHaptic('tick');
  }, []);

  const setCompositionGuide = useCallback((guide: CompositionGuide) => {
    setHud((prev) => ({ ...prev, guide }));
    triggerMechanicalHaptic('tick');
  }, []);

  const handleTapFocus = useCallback((x: number, y: number, lockAe = false) => {
    setTapFocusPoint({ x, y, locked: lockAe });
    triggerMechanicalHaptic(lockAe ? 'level_lock' : 'shutter_half');
    void setTapFocusAndMeter(x, y, lockAe).catch(() => {});
  }, []);

  // Unified helper to upload a capture using real imageBase64 and check server confirmation
  const uploadSingleCaptureConfirmed = useCallback(
    async (
      photo: CapturedPhoto,
      serverUrl: string,
      bearerToken: string | null,
      forceUpload = false,
    ): Promise<{ ok: boolean; captureId?: string }> => {
      const demoAllowed = isDemoOrSimulatorRuntime();
      // 1. Check /v1/sync/check first to confirm if SHA-256 already exists on server
      if (!forceUpload) {
        try {
          const check = await checkSyncHashes(serverUrl, bearerToken, [photo.sha256]);
          if (check.existing.includes(photo.sha256)) {
            return { ok: true };
          }
        } catch {
          // Proceed to upload attempt; upload will fail cleanly if server is unreachable
        }
      }

      // 2. Resolve real imageBase64 bytes + contentType
      const assetUri = resolveAssetUriForPhoto(photo);
      let encoded;
      let rawBase64;
      let secondaryBase64;
      try {
        const readBase64 = (uri: string) => readAsStringAsync(uri, { encoding: EncodingType.Base64 });
        encoded = !demoAllowed && photo.localFileUri
          ? { imageBase64: await readBase64(photo.localFileUri), imageContentType: 'image/jpeg' as const }
          : await resolveImageBase64ForUpload(assetUri, demoAllowed);
        if (!demoAllowed && syncPrefs.autoSyncRawDng && photo.localRawUri) rawBase64 = await readBase64(photo.localRawUri);
        if (!demoAllowed && syncPrefs.autoSyncDualCam && photo.localSecondaryUri) secondaryBase64 = await readBase64(photo.localSecondaryUri);
      } catch {
        return { ok: false };
      }
      if (!encoded) {
        return { ok: false };
      }

      const critique = evaluateShotCritique({
        id: photo.id,
        lensId: photo.lensId,
        iso: photo.iso,
        shutterSpeedSec: photo.shutterSpeedSec,
        apertureF: photo.apertureF,
        evCompensation: photo.evCompensation,
        captureFormat: photo.captureFormat,
        clippedHighlightsPct: photo.clippedHighlightsPct,
        crushedShadowsPct: photo.crushedShadowsPct,
        rollDeg: photo.rollDeg,
        dominantPalette: photo.dominantPalette,
        lutId: photo.recipeId,
      });

      const res = await uploadCaptureToCompanion(serverUrl, bearerToken, {
        id: photo.id,
        capturedAt: photo.capturedAtIso,
        sha256: photo.sha256,
        deviceName: photo.cameraModel,
        lensId: photo.lensId,
        secondaryLensId: photo.secondaryLensId,
        equiv35mm: photo.equiv35mm,
        aperture: photo.apertureF,
        iso: photo.iso,
        shutterSpeedSec: photo.shutterSpeedSec,
        whiteBalanceKelvin: photo.whiteBalanceKelvin,
        focusDistanceMeters: photo.focusDistanceMeters ?? undefined,
        evCompensation: photo.evCompensation,
        format: rawBase64 || (demoAllowed && photo.captureFormat === 'raw+jpeg') ? 'raw+jpeg' : 'jpeg',
        recipeId: photo.recipeId,
        lutId: photo.recipeId,
        missionId: photo.missionId,
        missionTitle: photo.spotName,
        locationTag: photo.locationLabel,
        styleCategory: photo.contextTag.toLowerCase(),
        width: photo.width,
        height: photo.height,
        histogram: photo.lumaHistogram.map((v) => Math.max(0, Math.min(255, Math.round(v * 255)))),
        dominantColors: photo.dominantPalette,
        critiqueScore: critique.score,
        critiqueSummary: critique.verdict,
        imageContentType: encoded.imageContentType,
        imageBase64: encoded.imageBase64,
        rawBase64,
        secondaryBase64,
        secondaryContentType: secondaryBase64 ? 'image/jpeg' : undefined,
        metadata: {
          cameraMake: photo.cameraMake,
          cameraModel: photo.cameraModel,
          lensModel: photo.lensLabel,
          megapixels: photo.width * photo.height / 1_000_000,
          bitDepth: rawBase64 ? photo.bitDepth : '8-bit JPEG',
          colorSpace: photo.colorSpace,
          oisActive: photo.oisEnabled,
          hardwareLevel: photo.hardwareLevel,
          physicalFocalMm: photo.physicalFocalMm,
          ev100: photo.ev100,
          latitude: photo.gpsLatitude,
          longitude: photo.gpsLongitude,
          altitudeMeters: photo.gpsAltitudeM,
          city: photo.city,
          neighborhood: photo.neighborhood,
          spotId: photo.spotId,
          spotName: photo.spotName,
          clippedHighlightsPct: photo.clippedHighlightsPct,
          crushedShadowsPct: photo.crushedShadowsPct,
          focusSharpnessScore: Math.round(photo.focusSharpnessScore),
          keywords: photo.keywords,
          fieldNotes: photo.fieldNotes,
        },
      });

      return { ok: res.ok, captureId: res.captureId };
    },
    [syncPrefs.autoSyncRawDng, syncPrefs.autoSyncDualCam],
  );

  // Capture photo pipeline — NEVER fakes success when native Camera2 fails!
  const triggerCapture = useCallback(async (): Promise<CapturedPhoto | null> => {
    triggerMechanicalHaptic('shutter_release');
    setShutterFlashing(true);
    setTimeout(() => setShutterFlashing(false), 160);

    const demoMode = isDemoOrSimulatorRuntime();

    if (!demoMode && !isNativeCamera2Available()) {
      triggerMechanicalHaptic('error_bump');
      showToast('Câmera nativa indisponível nesta instalação.', 'crimson');
      return null;
    }

    let nativeItems: Awaited<ReturnType<typeof captureNativePhoto>> = [];
    try {
      nativeItems = await captureNativePhoto();
    } catch (err) {
      if (!demoMode) {
        triggerMechanicalHaptic('error_bump');
        const msg = err instanceof Error ? err.message : 'erro desconhecido';
        showToast(`Falha na captura nativa Camera2: ${msg}`, 'crimson');
        return null;
      }
    }

    const primaryNative = nativeItems.find((item) => item.format === 'jpeg') ?? nativeItems[0];
    const rawNative = nativeItems.find((item) => item.format === 'raw_dng' &&
      item.lensId === primaryNative?.lensId && item.evOffset === primaryNative?.evOffset);
    const secondaryNative = nativeItems.find((item) => item.format === 'jpeg' &&
      item.lensId !== primaryNative?.lensId);

    // Outside DEMO_MODE / web simulator: require a real native file URI & SHA-256
    if (!demoMode) {
      const hasRealFile = Boolean(
        primaryNative &&
          !primaryNative.simulated && primaryNative.format === 'jpeg' &&
          (primaryNative.uri?.trim() || primaryNative.filePath?.trim()) &&
          primaryNative.sha256?.trim(),
      );
      if (!hasRealFile) {
        showToast(
          'Falha na captura Camera2: nenhum arquivo real foi gravado pelo sensor.',
          'crimson',
        );
        return null;
      }
    }

    const scene = getSceneById(activeSceneId);
    const lensSpec = S24_LENS_SPECS[cameraSettings.lensId];
    const now = new Date();
    const stamp = now
      .toISOString()
      .replace(/[-:T]/g, '')
      .slice(0, 15);
    const id = primaryNative?.id || `cap-${Date.now()}`;
    const ext = cameraSettings.captureFormat === 'raw+jpeg' ? 'dng' : 'jpg';
    const fileName = (!demoMode && primaryNative?.filePath.split('/').pop()) || `OBT_${stamp}_${cameraSettings.lensId.toUpperCase()}.${ext}`;

    const focusM =
      typeof cameraSettings.focusDistanceMeters === 'number'
        ? cameraSettings.focusDistanceMeters
        : scene.subjectDistanceMeters;
    const hf = computeHyperfocalRange(cameraSettings.lensId, focusM);
    const activeSpot = academy.activeSpotId ? getPhotoSpotById(academy.activeSpotId) : undefined;
    const secondaryScene =
      VIEWFINDER_SCENES.find((s) => s.id !== scene.id)?.id ?? 'centro-shadows';

    const contextMap: Record<string, CaptureContextTag> = {
      night: 'Noturna',
      street: 'Rua SP',
      architecture: 'Arquitetura',
      trail: 'Trilha',
      beach: 'Praia',
    };

    const originalNativeUri = !demoMode
      ? primaryNative?.uri ?? primaryNative?.filePath
      : undefined;

    // On Android native builds, preserve `originalFileUri` untouched (non-destructive negative)
    // and bake the active recipe/adjustments into `localFileUri` + Android MediaStore Gallery
    // using the native C++20 RAW renderer so Rolo, Gallery, and Companion show the true look!
    let renderedCapture: Awaited<ReturnType<typeof renderEditedPhoto>> = null;
    const captureAdjustments = { ...rawStudioAdjustments };
    const hasRecipeEdits =
      diffAdjustments(DEFAULT_RAW_ADJUSTMENTS, captureAdjustments).changedCount > 0;
    if (!demoMode && originalNativeUri) {
      if (hasRecipeEdits) {
        try {
          renderedCapture = await renderEditedPhoto(
            originalNativeUri,
            JSON.stringify({ adjustments: captureAdjustments }),
            'save',
            true,
          );
        } catch {
          // Fall back to original sensor JPEG if renderer fails
        }
      }
      if (!renderedCapture) {
        void publishPhotoToGallery(originalNativeUri, fileName).catch(() => {});
      }
    }

    const sha = !demoMode
      ? renderedCapture?.sha256 ?? primaryNative!.sha256
      : primaryNative?.sha256 ??
        sha256HexString(`${id}-${fileName}-${activeRecipe.id}-${telemetry.effectiveIso}`);

    const newPhoto: CapturedPhoto = {
      id,
      fileName,
      capturedAtIso: primaryNative?.capturedAtIso ?? now.toISOString(),
      sceneId: scene.id,
      secondarySceneId: cameraSettings.dualCamEnabled ? secondaryScene : undefined,
      title: activeSpot
        ? `${activeSpot.name} · ${activeRecipe.shortCode}`
        : demoMode ? `${scene.title.split('·')[0].trim()} · ${activeRecipe.shortCode}` : fileName,
      cameraMake: capabilities?.deviceManufacturer ?? 'Samsung',
      cameraModel: capabilities?.deviceModel ?? 'Galaxy S24 (SM-S921B)',
      lensId: cameraSettings.lensId,
      lensLabel: `${lensSpec.label} f/${lensSpec.apertureF}${lensSpec.hasOis ? ' (OIS)' : ''}`,
      sensorName:
        cameraSettings.lensId === 'wide'
          ? 'Samsung ISOCELL GN3 1/1.56"'
          : cameraSettings.lensId === 'tele3x'
            ? 'Samsung S5K3K1 10MP Tele'
            : 'Sony IMX564 12MP UW',
      megapixels:
        cameraSettings.resolutionMode === '50mp' && cameraSettings.lensId === 'wide'
          ? 50
          : cameraSettings.lensId === 'tele3x'
            ? 10
            : 12.5,
      width: renderedCapture?.width ?? primaryNative?.width ?? (cameraSettings.resolutionMode === '50mp' ? 8160 : 4000),
      height:
        renderedCapture?.height ??
        primaryNative?.height ??
        (cameraSettings.aspectRatio === '65:24'
          ? 1476
          : cameraSettings.aspectRatio === '16:9'
            ? 2250
            : cameraSettings.resolutionMode === '50mp'
              ? 6120
              : 3000),
      bitDepth: cameraSettings.captureFormat === 'raw+jpeg' ? '12-bit RAW' : '8-bit JPEG',
      colorSpace: cameraSettings.captureFormat === 'raw+jpeg' ? 'Display P3' : 'sRGB',
      oisEnabled: cameraSettings.oisEnabled,
      hardwareLevel: capabilities?.hardwareLevel ?? 'LEVEL_3',
      captureFormat: cameraSettings.captureFormat,
      resolutionMode: cameraSettings.resolutionMode,
      physicalFocalMm: primaryNative?.focalLengthMm ?? lensSpec.physicalFocalMm,
      equiv35mm: primaryNative?.equiv35mm ?? lensSpec.equiv35mm,
      apertureF: primaryNative?.aperture ?? lensSpec.apertureF,
      iso: primaryNative?.iso ?? telemetry.effectiveIso,
      shutterSpeedSec: primaryNative?.shutterSpeedSec ?? telemetry.effectiveShutterSec,
      ev100: telemetry.estimatedEv100,
      evCompensation: cameraSettings.evCompensation,
      meteringMode:
        cameraSettings.evCompensation <= -0.7 ? 'Pontual (Altas Luzes)' : 'Ponderada ao Centro',
      whiteBalanceKelvin: primaryNative?.whiteBalanceKelvin ?? telemetry.effectiveKelvin,
      whiteBalanceTint: cameraSettings.whiteBalanceTint,
      focusDistanceMeters:
        typeof cameraSettings.focusDistanceMeters === 'number'
          ? cameraSettings.focusDistanceMeters
          : null,
      hyperfocalMeters: hf.hyperfocalMeters,
      dofNearMeters: hf.nearMeters,
      dofFarMeters: hf.farMeters,
      dofRangeLabel: hf.label,
      bracketingMode: cameraSettings.bracketingMode,
      dualCamEnabled: cameraSettings.dualCamEnabled,
      secondaryLensId: cameraSettings.dualCamEnabled
        ? cameraSettings.secondaryLensId
        : undefined,
      dualSyncDeltaMs: demoMode && cameraSettings.dualCamEnabled ? 1.9 : undefined,
      aspectRatio: cameraSettings.aspectRatio,
      locationLabel: activeSpot
        ? `${activeSpot.name} · ${activeSpot.neighborhood}`
        : demoMode ? scene.locationTag : 'Sem localização',
      neighborhood: activeSpot?.neighborhood ?? (demoMode ? 'Centro / Paulista' : ''),
      city: demoMode ? 'São Paulo, SP' : '',
      spotId: activeSpot?.id,
      spotName: activeSpot?.name,
      missionId: academy.activeMissionId ?? undefined,
      contextTag: contextMap[scene.style] ?? 'Rua SP',
      gpsLatitude: demoMode ? -23.5558 : undefined,
      gpsLongitude: demoMode ? -46.6485 : undefined,
      gpsAltitudeM: demoMode ? 785 : undefined,
      azimuthDeg: Math.round(orientation.azimuthDeg),
      pitchDeg: orientation.pitchDeg,
      rollDeg: orientation.rollDeg,
      solarPhase: sunlight.phaseLabelPtBr,
      solarElevationDeg: sunlight.solarElevationDeg,
      weatherNote: `${sunlight.phaseLabelPtBr} · Sol ${sunlight.solarElevationDeg.toFixed(1)}°`,
      recipeId: activeRecipe.id,
      recipeName: activeRecipe.name,
      recipeShortCode: activeRecipe.shortCode,
      adjustmentsSnapshot: captureAdjustments,
      dominantPalette: [...activeRecipe.swatches, scene.palette[1]],
      dynamicRangeStops: demoMode ? (cameraSettings.captureFormat === 'raw+jpeg' ? 12.2 : 9.4) : undefined,
      clippedHighlightsPct: renderedCapture?.clippedHighlightsPct ?? telemetry.highlightClippingPct,
      crushedShadowsPct: renderedCapture?.crushedShadowsPct ?? telemetry.shadowCrushingPct,
      focusSharpnessScore: telemetry.focusSharpnessScore,
      lumaHistogram: renderedCapture?.lumaHistogram ?? telemetry.lumaHistogram,
      redHistogram: renderedCapture?.redHistogram ?? telemetry.redHistogram,
      greenHistogram: renderedCapture?.greenHistogram ?? telemetry.greenHistogram,
      blueHistogram: renderedCapture?.blueHistogram ?? telemetry.blueHistogram,
      sha256: sha,
      originalFileUri: originalNativeUri,
      localFileUri: renderedCapture?.uri ?? originalNativeUri,
      localRawUri: demoMode ? undefined : rawNative?.uri,
      localSecondaryUri: demoMode ? undefined : secondaryNative?.uri,
      jpegSizeBytes: renderedCapture?.sizeBytes ?? primaryNative?.sizeBytes ?? 4_450_000 + Math.round(Math.random() * 900_000),
      rawDngSizeBytes: !demoMode ? rawNative?.sizeBytes ?? null :
        cameraSettings.captureFormat === 'raw+jpeg'
          ? cameraSettings.resolutionMode === '50mp'
            ? 47_800_000
            : 24_200_000
          : null,
      dualSizeBytes: demoMode ? (cameraSettings.dualCamEnabled ? 3_520_000 : null) : secondaryNative?.sizeBytes ?? null,
      keywords: [
        activeRecipe.shortCode.toLowerCase(),
        cameraSettings.lensId,
        cameraSettings.captureFormat === 'raw+jpeg' ? 'raw-dng' : 'jpeg',
        ...(cameraSettings.dualCamEnabled ? ['dual-cam'] : []),
        ...(activeSpot ? [activeSpot.neighborhood.toLowerCase()] : ['sao-paulo']),
      ],
      fieldNotes: '',
      syncStatus: syncPrefs.connected && syncPrefs.autoSyncEnabled ? 'queued' : 'local-only',
      revelaSynced: false,
      googlePhotosSynced: false,
    };

    setCaptures((prev) => [newPhoto, ...prev]);
    if (isSecureLockScreen) {
      setLockedSessionCaptureIds((prev) => [newPhoto.id, ...prev]);
    }

    if (newPhoto.localFileUri && getLaunchCameraIntent().isThirdPartyCaptureRequest) {
      try {
        if (await completeExternalImageCapture(newPhoto.localFileUri)) return newPhoto;
      } catch {
        showToast('Foto salva no Obtura. O outro app não recebeu o arquivo.', 'crimson');
        return newPhoto;
      }
    }

    // Auto-sync to Companion if connected — ONLY mark synced on HTTP 200/201 or confirmed hash
    if (syncPrefs.connected && syncPrefs.autoSyncEnabled && syncPrefs.serverUrl) {
      const confirmed = await uploadSingleCaptureConfirmed(
        newPhoto,
        syncPrefs.serverUrl,
        syncPrefs.bearerToken,
      ).catch(() => ({ ok: false }));

      if (confirmed.ok) {
        setCaptures((prev) =>
          prev.map((c) => (c.id === newPhoto.id ? { ...c, syncStatus: 'synced' } : c)),
        );
        showToast(
          `Capturado ${newPhoto.captureFormat === 'raw+jpeg' ? 'DNG+JPG' : 'JPG'} · Sincronizado ao Homelab`,
          'emerald',
        );
        return newPhoto;
      }
    }

    showToast(
      `Clique salvo (${newPhoto.lensId === 'wide' ? '24mm' : newPhoto.lensId === 'tele3x' ? '69mm' : '13mm'} · ${newPhoto.recipeShortCode}${newPhoto.dualCamEnabled ? ' · DUAL' : ''})`,
      'amber',
    );
    return newPhoto;
  }, [
    activeSceneId,
    cameraSettings,
    academy.activeSpotId,
    academy.activeMissionId,
    activeRecipe,
    capabilities,
    telemetry,
    orientation,
    sunlight,
    syncPrefs,
    isSecureLockScreen,
    uploadSingleCaptureConfirmed,
    showToast,
  ]);

  // Listen to physical Volume / S Pen / Keyboard shutter triggers
  useEffect(() => {
    const unsub = addHardwareShutterListener((ev) => {
      if (activeTab !== 'camera') return;
      if (ev.action === 'capture' || ev.action === 'burst_tick') {
        void triggerCapture();
      } else if (ev.action === 'ev_up') {
        updateCameraSettings({
          evCompensation: Number(Math.min(3, cameraSettings.evCompensation + 0.3).toFixed(1)),
        });
      } else if (ev.action === 'ev_down') {
        updateCameraSettings({
          evCompensation: Number(Math.max(-3, cameraSettings.evCompensation - 0.3).toFixed(1)),
        });
      }
    });
    return unsub;
  }, [activeTab, triggerCapture, updateCameraSettings, cameraSettings.evCompensation]);

  // RAW Studio helpers
  const updateRawAdjustment = useCallback(
    <K extends keyof RawAdjustments>(key: K, value: RawAdjustments[K]) => {
      setRawStudioAdjustments((prev) => clampRawAdjustments({ ...prev, [key]: value }));
    },
    [],
  );

  const applyRawAdjustmentsPatch = useCallback((patch: Partial<RawAdjustments>) => {
    setRawStudioAdjustments((prev) => clampRawAdjustments({ ...prev, ...patch }));
  }, []);

  const resetRawStudioToRecipe = useCallback(
    (recipeId?: string) => {
      const target =
        allRecipes.find((r) => r.id === (recipeId ?? activeRecipeId)) ??
        FAMOUS_FILM_RECIPES[0];
      setRawStudioAdjustments({ ...target.adjustments });
    },
    [allRecipes, activeRecipeId],
  );

  const saveCustomRecipe = useCallback(
    (input: {
      name: string;
      slot?: RecipeSlot;
      description?: string;
      bestFor?: string;
      adjustments: RawAdjustments;
    }): FilmRecipe => {
      const created = createCustomRecipe({
        name: input.name,
        slot: input.slot,
        description: input.description,
        bestFor: input.bestFor,
        adjustments: input.adjustments,
      });

      setCustomRecipes((prev) => {
        const filtered = prev.filter(
          (r) => r.id !== created.id && (!created.slot || r.slot !== created.slot),
        );
        return [created, ...filtered];
      });
      setActiveRecipeId(created.id);
      setRawStudioAdjustments({ ...created.adjustments });

      if (syncPrefs.connected && syncPrefs.serverUrl) {
        void pushRecipeToCompanion(syncPrefs.serverUrl, syncPrefs.bearerToken, created).catch(
          () => {},
        );
      }

      showToast(
        `Receita "${created.name}" salva${created.slot ? ` no slot ${created.slot}` : ''}!`,
        'emerald',
      );
      return created;
    },
    [syncPrefs, showToast],
  );

  const deleteCustomRecipe = useCallback(
    (id: string) => {
      setCustomRecipes((prev) => prev.filter((r) => r.id !== id));
      if (activeRecipeId === id) {
        setActiveRecipeId('ricoh-gr-positive');
      }
    },
    [activeRecipeId],
  );

  const selectRawStudioPhoto = useCallback(
    (photoId: string | null) => {
      setRawStudioPhotoId(photoId);
      if (!photoId) return;
      const found = captures.find((c) => c.id === photoId);
      if (!found) return;
      setActiveSceneId(found.sceneId);
      setActiveRecipeId(found.recipeId);
      setRawStudioAdjustments({ ...found.adjustmentsSnapshot });
    },
    [captures],
  );

  const openPhotoInRawStudio = useCallback(
    (photoId: string) => {
      if (isSecureLockScreen) {
        showToast(
          'Desbloqueie o aparelho para acessar o Lab RAW e o rolo completo',
          'crimson',
        );
        return;
      }
      const found = captures.find((c) => c.id === photoId);
      if (!found) return;
      setRawStudioPhotoId(found.id);
      setActiveSceneId(found.sceneId);
      setActiveRecipeId(found.recipeId);
      setRawStudioAdjustments({ ...found.adjustmentsSnapshot });
      setActiveTabState('raw');
    },
    [captures, isSecureLockScreen, showToast],
  );

  const savePhotoEdits = useCallback(
    async (
      photoId: string,
      adjustments: RawAdjustments,
      recipeOverride?: FilmRecipe,
    ): Promise<CapturedPhoto | null> => {
      const target = captures.find((c) => c.id === photoId);
      if (!target) {
        showToast('Selecione uma foto do Rolo para salvar a edição.', 'crimson');
        return null;
      }
      const clamped = clampRawAdjustments(adjustments);
      const recipe = recipeOverride ?? activeRecipe;
      const sourceUri = target.originalFileUri ?? target.localFileUri;
      let rendered: Awaited<ReturnType<typeof renderEditedPhoto>> = null;

      if (sourceUri && !isDemoOrSimulatorRuntime()) {
        try {
          rendered = await renderEditedPhoto(
            sourceUri,
            JSON.stringify({ adjustments: clamped }),
            'save',
            true,
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'erro ao renderizar';
          showToast(`Falha ao salvar edição: ${msg}`, 'crimson');
          return null;
        }
      }

      const nowIso = new Date().toISOString();
      const updated: CapturedPhoto = {
        ...target,
        originalFileUri: target.originalFileUri ?? target.localFileUri,
        localFileUri: rendered?.uri ?? target.localFileUri,
        width: rendered?.width ?? target.width,
        height: rendered?.height ?? target.height,
        jpegSizeBytes: rendered?.sizeBytes ?? target.jpegSizeBytes,
        sha256:
          rendered?.sha256 ??
          sha256HexString(`${target.id}-${nowIso}-${JSON.stringify(clamped)}`),
        recipeId: recipe.id,
        recipeName: recipe.name,
        recipeShortCode: recipe.shortCode,
        adjustmentsSnapshot: { ...clamped },
        lumaHistogram: rendered?.lumaHistogram ?? target.lumaHistogram,
        redHistogram: rendered?.redHistogram ?? target.redHistogram,
        greenHistogram: rendered?.greenHistogram ?? target.greenHistogram,
        blueHistogram: rendered?.blueHistogram ?? target.blueHistogram,
        clippedHighlightsPct: rendered?.clippedHighlightsPct ?? target.clippedHighlightsPct,
        crushedShadowsPct: rendered?.crushedShadowsPct ?? target.crushedShadowsPct,
        editedAtIso: nowIso,
        syncStatus: syncPrefs.connected && syncPrefs.autoSyncEnabled ? 'queued' : 'local-only',
      };

      setCaptures((prev) => prev.map((c) => (c.id === photoId ? updated : c)));
      triggerMechanicalHaptic('save_confirm');

      if (syncPrefs.connected && syncPrefs.autoSyncEnabled && syncPrefs.serverUrl) {
        const res = await uploadSingleCaptureConfirmed(
          updated,
          syncPrefs.serverUrl,
          syncPrefs.bearerToken,
          true,
        ).catch(() => ({ ok: false }));
        if (res.ok) {
          setCaptures((prev) =>
            prev.map((c) => (c.id === photoId ? { ...c, syncStatus: 'synced' } : c)),
          );
          showToast(
            rendered?.galleryUri
              ? 'Edição salva no Rolo, Galeria e Homelab'
              : 'Edição salva no Rolo e Homelab',
            'emerald',
          );
          return { ...updated, syncStatus: 'synced' };
        }
      }

      showToast(
        rendered?.galleryUri
          ? 'Edição salva no Rolo e na Galeria (DCIM/Obtura)'
          : 'Edição salva no Rolo',
        'emerald',
      );
      return updated;
    },
    [captures, activeRecipe, syncPrefs, uploadSingleCaptureConfirmed, showToast],
  );

  const savePhotoEditsAsCopy = useCallback(
    async (
      photoId: string,
      adjustments: RawAdjustments,
      recipeOverride?: FilmRecipe,
    ): Promise<CapturedPhoto | null> => {
      const target = captures.find((c) => c.id === photoId);
      if (!target) {
        showToast('Selecione uma foto do Rolo para salvar uma cópia.', 'crimson');
        return null;
      }
      const clamped = clampRawAdjustments(adjustments);
      const recipe = recipeOverride ?? activeRecipe;
      const sourceUri = target.originalFileUri ?? target.localFileUri;
      let rendered: Awaited<ReturnType<typeof renderEditedPhoto>> = null;

      if (sourceUri && !isDemoOrSimulatorRuntime()) {
        try {
          rendered = await renderEditedPhoto(
            sourceUri,
            JSON.stringify({ adjustments: clamped }),
            'save_copy',
            true,
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'erro ao renderizar';
          showToast(`Falha ao salvar cópia: ${msg}`, 'crimson');
          return null;
        }
      }

      const nowIso = new Date().toISOString();
      const copyId = `cap-${Date.now()}-edit`;
      const baseTitle = target.title.replace(/\s*·\s*[A-Z0-9-]+$/, '');
      const copyPhoto: CapturedPhoto = {
        ...target,
        id: copyId,
        fileName: rendered?.filePath.split('/').pop() ?? `OBT_COPY_${Date.now()}.jpg`,
        title: `${baseTitle} · ${recipe.shortCode}`,
        originalFileUri: target.originalFileUri ?? target.localFileUri,
        localFileUri: rendered?.uri ?? target.localFileUri,
        width: rendered?.width ?? target.width,
        height: rendered?.height ?? target.height,
        jpegSizeBytes: rendered?.sizeBytes ?? target.jpegSizeBytes,
        sha256:
          rendered?.sha256 ??
          sha256HexString(`${copyId}-${nowIso}-${JSON.stringify(clamped)}`),
        recipeId: recipe.id,
        recipeName: recipe.name,
        recipeShortCode: recipe.shortCode,
        adjustmentsSnapshot: { ...clamped },
        lumaHistogram: rendered?.lumaHistogram ?? target.lumaHistogram,
        redHistogram: rendered?.redHistogram ?? target.redHistogram,
        greenHistogram: rendered?.greenHistogram ?? target.greenHistogram,
        blueHistogram: rendered?.blueHistogram ?? target.blueHistogram,
        clippedHighlightsPct: rendered?.clippedHighlightsPct ?? target.clippedHighlightsPct,
        crushedShadowsPct: rendered?.crushedShadowsPct ?? target.crushedShadowsPct,
        editedAtIso: nowIso,
        syncStatus: syncPrefs.connected && syncPrefs.autoSyncEnabled ? 'queued' : 'local-only',
      };

      setCaptures((prev) => [copyPhoto, ...prev]);
      setRawStudioPhotoId(copyPhoto.id);
      triggerMechanicalHaptic('save_confirm');

      if (syncPrefs.connected && syncPrefs.autoSyncEnabled && syncPrefs.serverUrl) {
        const res = await uploadSingleCaptureConfirmed(
          copyPhoto,
          syncPrefs.serverUrl,
          syncPrefs.bearerToken,
          true,
        ).catch(() => ({ ok: false }));
        if (res.ok) {
          setCaptures((prev) =>
            prev.map((c) => (c.id === copyId ? { ...c, syncStatus: 'synced' } : c)),
          );
          showToast('Cópia editada salva no Rolo, Galeria e Homelab', 'emerald');
          return { ...copyPhoto, syncStatus: 'synced' };
        }
      }

      showToast(
        rendered?.galleryUri
          ? 'Cópia editada salva no Rolo e na Galeria'
          : 'Cópia editada salva no Rolo',
        'emerald',
      );
      return copyPhoto;
    },
    [captures, activeRecipe, syncPrefs, uploadSingleCaptureConfirmed, showToast],
  );

  const revertPhotoToOriginal = useCallback(
    async (photoId: string): Promise<boolean> => {
      const target = captures.find((c) => c.id === photoId);
      if (!target) return false;
      const neutralRecipe = FAMOUS_FILM_RECIPES[0];
      const originalUri = target.originalFileUri ?? target.localFileUri;

      setCaptures((prev) =>
        prev.map((c) =>
          c.id === photoId
            ? {
                ...c,
                localFileUri: originalUri,
                recipeId: neutralRecipe.id,
                recipeName: neutralRecipe.name,
                recipeShortCode: neutralRecipe.shortCode,
                adjustmentsSnapshot: { ...DEFAULT_RAW_ADJUSTMENTS },
                editedAtIso: undefined,
              }
            : c,
        ),
      );
      setActiveRecipeId(neutralRecipe.id);
      setRawStudioAdjustments({ ...DEFAULT_RAW_ADJUSTMENTS });
      triggerMechanicalHaptic('dial_major');
      showToast('Foto revertida ao original sem perdas', 'cyan');
      return true;
    },
    [captures, showToast],
  );

  const updatePhotoNotes = useCallback((id: string, notes: string) => {
    setCaptures((prev) => prev.map((c) => (c.id === id ? { ...c, fieldNotes: notes } : c)));
  }, []);

  const deletePhoto = useCallback(
    (id: string) => {
      setCaptures((prev) => prev.filter((c) => c.id !== id));
      setLockedSessionCaptureIds((prev) => prev.filter((cid) => cid !== id));
      if (selectedPhotoId === id) setSelectedPhotoId(null);
      showToast('Captura removida do rolo local', 'crimson');
    },
    [selectedPhotoId, showToast],
  );

  const exportPhotoXmp = useCallback((photo: CapturedPhoto): string => {
    const critique = evaluateShotCritique({
      id: photo.id,
      lensId: photo.lensId,
      iso: photo.iso,
      shutterSpeedSec: photo.shutterSpeedSec,
      apertureF: photo.apertureF,
      evCompensation: photo.evCompensation,
      captureFormat: photo.captureFormat,
      clippedHighlightsPct: photo.clippedHighlightsPct,
      crushedShadowsPct: photo.crushedShadowsPct,
      rollDeg: photo.rollDeg,
      dominantPalette: photo.dominantPalette,
      lutId: photo.recipeId,
    });
    return generateXmpSidecar({
      id: photo.id,
      fileName: photo.fileName,
      capturedAtIso: photo.capturedAtIso,
      cameraMake: photo.cameraMake,
      cameraModel: photo.cameraModel,
      lensLabel: photo.lensLabel,
      physicalFocalMm: photo.physicalFocalMm,
      equiv35mm: photo.equiv35mm,
      apertureF: photo.apertureF,
      iso: photo.iso,
      shutterSpeedSec: photo.shutterSpeedSec,
      evCompensation: photo.evCompensation,
      whiteBalanceKelvin: photo.whiteBalanceKelvin,
      focusDistanceMeters: photo.focusDistanceMeters,
      hyperfocalMeters: photo.hyperfocalMeters,
      dofRangeLabel: photo.dofRangeLabel,
      captureFormat: photo.captureFormat,
      recipeName: photo.recipeName,
      recipeShortCode: photo.recipeShortCode,
      sha256: photo.sha256,
      locationLabel: photo.locationLabel,
      spotName: photo.spotName,
      gpsLatitude: photo.gpsLatitude,
      gpsLongitude: photo.gpsLongitude,
      gpsAltitudeM: photo.gpsAltitudeM,
      solarPhase: photo.solarPhase,
      critiqueScore: critique.score,
      keywords: photo.keywords,
      fieldNotes: photo.fieldNotes,
    });
  }, []);

  // Academy actions
  const toggleInList = (list: string[], id: string) =>
    list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

  const toggleMicroLessonComplete = useCallback((id: string) => {
    setAcademy((prev) => ({
      ...prev,
      completedMicroLessonIds: toggleInList(prev.completedMicroLessonIds, id),
    }));
    triggerMechanicalHaptic('detent');
  }, []);

  const toggleQuickMissionComplete = useCallback((id: string) => {
    setAcademy((prev) => ({
      ...prev,
      completedQuickMissionIds: toggleInList(prev.completedQuickMissionIds, id),
    }));
    triggerMechanicalHaptic('detent');
  }, []);

  const toggleDeepLessonComplete = useCallback((id: string) => {
    setAcademy((prev) => ({
      ...prev,
      completedDeepLessonIds: toggleInList(prev.completedDeepLessonIds, id),
    }));
    triggerMechanicalHaptic('detent');
  }, []);

  const toggleFieldMissionComplete = useCallback((id: string) => {
    setAcademy((prev) => ({
      ...prev,
      completedFieldMissionIds: toggleInList(prev.completedFieldMissionIds, id),
    }));
    triggerMechanicalHaptic('detent');
  }, []);

  const toggleSpotVisited = useCallback((spotId: string) => {
    setAcademy((prev) => ({
      ...prev,
      visitedSpotIds: toggleInList(prev.visitedSpotIds, spotId),
    }));
    triggerMechanicalHaptic('detent');
  }, []);

  const launchPracticeInViewfinder = useCallback(
    (options: {
      patch?: Partial<ManualCameraSettings>;
      presetId?: string;
      recipeId?: string;
      guide?: CompositionGuide;
      sceneId?: string;
      missionId?: string | null;
      spotId?: string | null;
      label: string;
    }) => {
      const preset = options.presetId ? getPresetById(options.presetId) : undefined;
      const mergedPatch: Partial<ManualCameraSettings> = {
        ...(preset?.settings ?? {}),
        ...(options.patch ?? {}),
      };
      if (Object.keys(mergedPatch).length > 0) {
        updateCameraSettings(mergedPatch);
      }
      const targetRecipeId = options.recipeId ?? mergedPatch.lutId;
      if (targetRecipeId) {
        const matchRecipe = allRecipes.find((r) => r.id === targetRecipeId);
        if (matchRecipe) {
          setActiveRecipeId(matchRecipe.id);
          setRawStudioAdjustments({ ...matchRecipe.adjustments });
        }
      }
      if (options.guide) {
        setHud((prev) => ({ ...prev, guide: options.guide! }));
      }
      if (options.sceneId) {
        setActiveSceneId(options.sceneId);
      }
      setAcademy((prev) => ({
        ...prev,
        activeMissionId:
          options.missionId !== undefined ? options.missionId : prev.activeMissionId,
        activeSpotId: options.spotId !== undefined ? options.spotId : prev.activeSpotId,
      }));
      setActiveTabState('camera');
      showToast(`Carregado no Visor: ${options.label}`, 'amber');
    },
    [allRecipes, showToast, updateCameraSettings],
  );

  // Sync & OS actions — strictly origin-bound Bearer tokens
  const updateSyncPrefs = useCallback((patch: Partial<SyncPreferences>) => {
    setSyncPrefs((prev) => {
      const nextUrl = patch.serverUrl !== undefined ? patch.serverUrl.trim() : prev.serverUrl;
      const originChanged =
        patch.serverUrl !== undefined && !isSameServerOrigin(nextUrl, prev.serverUrl);

      if (originChanged) {
        void clearSecureCredentials();
      }

      return {
        ...prev,
        ...patch,
        serverUrl: nextUrl,
        ...(originChanged
          ? {
              bearerToken: patch.bearerToken !== undefined ? patch.bearerToken : null,
              deviceId: null,
              connected: false,
            }
          : {}),
      };
    });
  }, []);

  const pingCompanion = useCallback(
    async (
      overrideUrl?: string,
      overrideToken?: string | null,
      silent = false,
    ): Promise<boolean> => {
      const targetUrl = (overrideUrl ?? syncPrefs.serverUrl).trim();
      if (!targetUrl) {
        if (!silent) showToast('Informe a URL HTTPS do servidor ou use Pareamento QR v2', 'crimson');
        return false;
      }

      // Origin-bound token guard: NEVER forward a token belonging to a different server origin
      const effectiveToken =
        overrideToken !== undefined
          ? overrideToken
          : isSameServerOrigin(targetUrl, syncPrefs.serverUrl)
            ? syncPrefs.bearerToken
            : null;

      const res = await checkCompanionHealth(targetUrl);
      if (res.ok) {
        const [bridge, remoteRecipes] = await Promise.all([
          fetchIntegrationsStatus(targetUrl, effectiveToken).catch(() => null),
          fetchCompanionRecipes(targetUrl, effectiveToken).catch(() => []),
        ]);

        if (remoteRecipes.length > 0) {
          setCustomRecipes((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            for (const rr of remoteRecipes) {
              if (!rr.isBuiltIn) byId.set(rr.id, rr);
            }
            return Array.from(byId.values());
          });
        }

        setSyncPrefs((prev) => ({
          ...prev,
          serverUrl: targetUrl,
          bearerToken: effectiveToken,
          connected: true,
          serverName: res.manifest?.displayName ?? prev.serverName ?? 'Obtura Companion',
          lastCheckedAt: new Date().toISOString(),
          lastLatencyMs: res.latencyMs,
          bridgeStatus: bridge ?? prev.bridgeStatus,
        }));
        if (!silent) showToast(`Conectado ao Companion (${res.latencyMs}ms)`, 'emerald');
        return true;
      }

      setSyncPrefs((prev) => ({
        ...prev,
        connected: false,
        lastCheckedAt: new Date().toISOString(),
        lastLatencyMs: res.latencyMs,
      }));
      if (!silent) showToast(`Companion inacessível: ${res.error ?? 'sem resposta'}`, 'crimson');
      return false;
    },
    [syncPrefs.serverUrl, syncPrefs.bearerToken, showToast],
  );

  // Restore the paired Companion automatically on cold start without UI noise.
  const autoReconnectTriedRef = useRef(false);
  useEffect(() => {
    if (autoReconnectTriedRef.current) return;
    if (!syncPrefs.serverUrl || !syncPrefs.bearerToken) return;
    autoReconnectTriedRef.current = true;
    void pingCompanion(syncPrefs.serverUrl, syncPrefs.bearerToken, true);
  }, [pingCompanion, syncPrefs.bearerToken, syncPrefs.serverUrl]);

  /**
   * Persists approved device token via expo-secure-store (native) or memory-only (web)
   * BEFORE the caller sends Pairing v2 ACK. Returns true ONLY when persistence succeeds.
   */
  const completePairingSession = useCallback(
    async (params: {
      serverUrl: string;
      token: string;
      deviceId: string;
      serverName: string;
    }): Promise<boolean> => {
      const persistedOk = await saveSecureCredentials({
        serverUrl: params.serverUrl,
        token: params.token,
        deviceId: params.deviceId,
        serverName: params.serverName,
      });
      if (!persistedOk) {
        showToast(
          'Falha ao gravar token no armazenamento seguro. Pareamento não confirmado.',
          'crimson',
        );
        return false;
      }

      setSyncPrefs((prev) => ({
        ...prev,
        serverUrl: params.serverUrl,
        bearerToken: params.token,
        deviceId: params.deviceId,
        serverName: params.serverName,
        connected: true,
        lastCheckedAt: new Date().toISOString(),
      }));
      showToast(`Pareado com ${params.serverName} via Tailscale/v2!`, 'emerald');
      void pingCompanion(params.serverUrl, params.token);
      return true;
    },
    [pingCompanion, showToast],
  );

  const disconnectCompanion = useCallback(() => {
    void clearSecureCredentials();
    setSyncPrefs((prev) => ({
      ...prev,
      bearerToken: null,
      deviceId: null,
      connected: false,
    }));
    showToast('Sessão e credenciais do Companion removidas', 'amber');
  }, [showToast]);

  const syncQueuedCapturesNow = useCallback(async (): Promise<number> => {
    const pending = captures.filter((c) => c.syncStatus !== 'synced');
    if (pending.length === 0) {
      showToast('Todas as capturas já estão sincronizadas!', 'emerald');
      return 0;
    }
    if (!syncPrefs.serverUrl) {
      showToast('Conecte ao Companion na aba Sistema para sincronizar', 'crimson');
      return 0;
    }

    const syncedIds = new Set<string>();

    // Batch check /v1/sync/check first to avoid re-uploading already confirmed hashes
    let existingHashes = new Set<string>();
    try {
      const check = await checkSyncHashes(
        syncPrefs.serverUrl,
        syncPrefs.bearerToken,
        pending.map((p) => p.sha256),
      );
      existingHashes = new Set(check.existing);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Companion inacessível';
      showToast(`Falha na checagem de sync: ${msg}`, 'crimson');
      return 0;
    }

    for (const item of pending) {
      if (existingHashes.has(item.sha256)) {
        syncedIds.add(item.id);
        continue;
      }
      const uploaded = await uploadSingleCaptureConfirmed(
        item,
        syncPrefs.serverUrl,
        syncPrefs.bearerToken,
      ).catch(() => ({ ok: false }));
      if (uploaded.ok) {
        syncedIds.add(item.id);
      }
    }

    if (syncedIds.size > 0) {
      setCaptures((prev) =>
        prev.map((c) => (syncedIds.has(c.id) ? { ...c, syncStatus: 'synced' } : c)),
      );
      showToast(`${syncedIds.size} captura(s) confirmadas no Homelab`, 'emerald');
    } else {
      showToast('Nenhuma captura confirmada pelo Companion — permanecem na fila local', 'crimson');
    }
    return syncedIds.size;
  }, [captures, syncPrefs, uploadSingleCaptureConfirmed, showToast]);

  const runGooglePhotosBridge = useCallback(async () => {
    if (!syncPrefs.serverUrl) {
      showToast('Pareie com o Homelab antes de acionar a ponte', 'crimson');
      return;
    }
    const res = await triggerGooglePhotosBridgeRun(syncPrefs.serverUrl, syncPrefs.bearerToken);
    if (res.ok) {
      showToast(`Ponte Revela/Google Fotos: ${res.detail ?? 'OK'}`, 'emerald');
      const status = await fetchIntegrationsStatus(
        syncPrefs.serverUrl,
        syncPrefs.bearerToken,
      ).catch(() => null);
      if (status) {
        setSyncPrefs((prev) => ({ ...prev, bridgeStatus: status }));
      }
    } else {
      showToast(`Ponte indisponível (${res.detail ?? 'offline'})`, 'crimson');
    }
  }, [syncPrefs, showToast]);

  const analyzePhotoOnCompanion = useCallback(
    async (photoId: string): Promise<CompanionCaptureAnalysis> => {
      const photo = captures.find((c) => c.id === photoId);
      if (!photo) throw new Error('Foto não encontrada no rolo.');
      if (!syncPrefs.connected || !syncPrefs.serverUrl) {
        throw new Error('Conecte o Companion na aba Sistema para analisar.');
      }
      const serverUrl = syncPrefs.serverUrl;
      try {
        return await analyzeCaptureOnCompanion(serverUrl, syncPrefs.bearerToken, photo.id);
      } catch (err) {
        if (!(err instanceof CompanionApiError) || err.status !== 404) throw err;
      }

      // Demo or deduplicated captures may already live under another id on the
      // server. Uploading once returns the canonical capture id to analyze.
      const uploaded = await uploadSingleCaptureConfirmed(
        photo,
        serverUrl,
        syncPrefs.bearerToken,
        true,
      ).catch(() => ({ ok: false } as { ok: boolean; captureId?: string }));
      if (!uploaded.ok || !uploaded.captureId) {
        throw new Error('Não foi possível enviar a foto ao Companion para análise.');
      }
      if (photo.syncStatus !== 'synced') {
        setCaptures((prev) =>
          prev.map((c) => (c.id === photo.id ? { ...c, syncStatus: 'synced' } : c)),
        );
      }
      return analyzeCaptureOnCompanion(serverUrl, syncPrefs.bearerToken, uploaded.captureId);
    },
    [captures, syncPrefs, uploadSingleCaptureConfirmed],
  );

  const toggleDefaultCameraSettings = useCallback(() => {
    openDefaultCameraSettings();
    const updated = getDefaultCameraStatus();
    setDefaultCameraStatus(updated);
    showToast(
      updated.isDefaultCamera
        ? 'Obtura definido como Câmera Padrão do sistema!'
        : 'Preferência de Câmera Padrão alternada',
      updated.isDefaultCamera ? 'emerald' : 'amber',
    );
  }, [showToast]);

  const changeHardwareShutterMode = useCallback(
    (mode: HardwareShutterMode) => {
      const next = setSystemHardwareShutterMode(mode);
      setHardwareShutterModeState(next);
      triggerMechanicalHaptic('detent');
      showToast(`Botão Volume / S Pen: ${next.toUpperCase()}`, 'cyan');
    },
    [showToast],
  );

  const pinAndroidWidget = useCallback(
    async (type: WidgetType) => {
      await requestPinWidget(type);
      setPinnedWidgets(getSimulatedPinnedWidgets());
      triggerMechanicalHaptic('lock');
      const names: Record<WidgetType, string> = {
        quick_shoot: 'Disparo Rápido 4×2',
        mission_light: 'Missão & Luz SP 4×2',
        compact_shutter: 'Obturador Compacto 2×1',
      };
      showToast(`Widget "${names[type]}" pronto para a tela inicial do S24`, 'emerald');
    },
    [showToast],
  );

  const openEcosystem = useCallback(
    (link: EcosystemAppLink) => {
      openEcosystemApp(link);
      showToast(`Abrindo ${link.name} (${link.deepLink})`, 'cyan');
    },
    [showToast],
  );

  const value = useMemo<ObturaContextValue>(
    () => ({
      activeTab,
      setActiveTab,
      isSecureLockScreen,
      lockedSessionCaptureIds,
      desktopViewportMode,
      setDesktopViewportMode,
      toast,
      showToast,
      cameraSettings,
      updateCameraSettings,
      shootingMode,
      applyShootingMode,
      activeDial,
      setActiveDial,
      activeSceneId,
      setActiveSceneId,
      hud,
      toggleHud,
      setCompositionGuide,
      tapFocusPoint,
      handleTapFocus,
      shutterFlashing,
      triggerCapture,
      capabilities,
      telemetry,
      orientation,
      sunlight,
      coachTips,
      allRecipes,
      customRecipes,
      activeRecipe,
      selectRecipe,
      rawStudioAdjustments,
      setRawStudioAdjustments,
      updateRawAdjustment,
      applyRawAdjustmentsPatch,
      resetRawStudioToRecipe,
      saveCustomRecipe,
      deleteCustomRecipe,
      rawStudioPhotoId,
      selectRawStudioPhoto,
      openPhotoInRawStudio,
      savePhotoEdits,
      savePhotoEditsAsCopy,
      revertPhotoToOriginal,
      captures,
      visibleCaptures,
      selectedPhotoId,
      setSelectedPhotoId,
      updatePhotoNotes,
      deletePhoto,
      exportPhotoXmp,
      academy,
      toggleMicroLessonComplete,
      toggleQuickMissionComplete,
      toggleDeepLessonComplete,
      toggleFieldMissionComplete,
      toggleSpotVisited,
      launchPracticeInViewfinder,
      syncPrefs,
      updateSyncPrefs,
      completePairingSession,
      disconnectCompanion,
      pingCompanion,
      syncQueuedCapturesNow,
      runGooglePhotosBridge,
      analyzePhotoOnCompanion,
      defaultCameraStatus,
      toggleDefaultCameraSettings,
      hardwareShutterMode,
      changeHardwareShutterMode,
      pinnedWidgets,
      pinAndroidWidget,
      ecosystemLinks,
      openEcosystem,
    }),
    [
      activeTab,
      setActiveTab,
      isSecureLockScreen,
      lockedSessionCaptureIds,
      desktopViewportMode,
      setDesktopViewportMode,
      toast,
      showToast,
      cameraSettings,
      updateCameraSettings,
      shootingMode,
      applyShootingMode,
      activeDial,
      setActiveDial,
      activeSceneId,
      setActiveSceneId,
      hud,
      toggleHud,
      setCompositionGuide,
      tapFocusPoint,
      handleTapFocus,
      shutterFlashing,
      triggerCapture,
      capabilities,
      telemetry,
      orientation,
      sunlight,
      coachTips,
      allRecipes,
      customRecipes,
      activeRecipe,
      selectRecipe,
      rawStudioAdjustments,
      setRawStudioAdjustments,
      updateRawAdjustment,
      applyRawAdjustmentsPatch,
      resetRawStudioToRecipe,
      saveCustomRecipe,
      deleteCustomRecipe,
      rawStudioPhotoId,
      selectRawStudioPhoto,
      openPhotoInRawStudio,
      savePhotoEdits,
      savePhotoEditsAsCopy,
      revertPhotoToOriginal,
      captures,
      visibleCaptures,
      selectedPhotoId,
      setSelectedPhotoId,
      updatePhotoNotes,
      deletePhoto,
      exportPhotoXmp,
      academy,
      toggleMicroLessonComplete,
      toggleQuickMissionComplete,
      toggleDeepLessonComplete,
      toggleFieldMissionComplete,
      toggleSpotVisited,
      launchPracticeInViewfinder,
      syncPrefs,
      updateSyncPrefs,
      completePairingSession,
      disconnectCompanion,
      pingCompanion,
      syncQueuedCapturesNow,
      runGooglePhotosBridge,
      analyzePhotoOnCompanion,
      defaultCameraStatus,
      toggleDefaultCameraSettings,
      hardwareShutterMode,
      changeHardwareShutterMode,
      pinnedWidgets,
      pinAndroidWidget,
      ecosystemLinks,
      openEcosystem,
    ],
  );

  return <ObturaContext.Provider value={value}>{children}</ObturaContext.Provider>;
};

export function useObtura(): ObturaContextValue {
  const ctx = useContext(ObturaContext);
  if (!ctx) {
    throw new Error('useObtura must be used within ObturaProvider');
  }
  return ctx;
}
