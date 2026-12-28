/**
 * Obtura — Color/LUT Science Engine, Pro Presets & Simulated Viewfinder Scenes.
 *
 * Self-contained camera domain types (compatible with `modules/obtura-camera/src/types`)
 * plus Galaxy S24 optical specs, 7 film/color LUT recipes, 6 one-tap pro presets,
 * and 5 interactive optical scenes for Web/Emulator/Demo mode.
 */

export type LensId = 'ultrawide' | 'wide' | 'tele3x' | 'front';

export type CaptureFormat = 'jpeg' | 'raw+jpeg' | 'heif';

export type ResolutionMode = 'standard' | '50mp';

export type BracketingMode = 'off' | 'aeb3_1ev' | 'aeb3_2ev' | 'aeb5_1ev';

export type AspectRatio = '4:3' | '3:2' | '16:9' | '65:24';

export type CompositionGuide =
  | 'thirds'
  | 'golden-spiral'
  | 'dynamic-symmetry'
  | 'center'
  | 'none';

export interface ManualCameraSettings {
  lensId: LensId;
  dualCamEnabled: boolean;
  secondaryLensId: LensId;
  iso: number | 'auto';
  shutterSpeedSec: number | 'auto';
  evCompensation: number;
  focusDistanceMeters: number | 'auto';
  whiteBalanceKelvin: number | 'auto';
  whiteBalanceTint: number;
  captureFormat: CaptureFormat;
  resolutionMode: ResolutionMode;
  bracketingMode: BracketingMode;
  oisEnabled: boolean;
  lutId: string;
  aspectRatio: AspectRatio;
}

export interface LiveTelemetry {
  effectiveIso: number;
  effectiveShutterSpeedSec: number;
  effectiveApertureF: number;
  effectiveFocusDistanceMeters?: number;
  effectiveWhiteBalanceKelvin?: number;
  ev100?: number;
  clippedHighlightsPct: number;
  crushedShadowsPct: number;
  rollDeg: number;
  pitchDeg?: number;
  lumaHistogram?: number[];
  focalLengthEquiv35mm?: number;
  hyperfocalNearMeters?: number;
  hyperfocalFarMeters?: number;
}

export interface CaptureResultItem {
  id: string;
  capturedAt?: string;
  lensId: LensId;
  dualCamEnabled?: boolean;
  secondaryLensId?: LensId;
  iso: number;
  shutterSpeedSec: number;
  apertureF?: number;
  evCompensation?: number;
  focusDistanceMeters?: number | 'auto';
  whiteBalanceKelvin?: number;
  whiteBalanceTint?: number;
  captureFormat?: CaptureFormat;
  resolutionMode?: ResolutionMode;
  bracketingMode?: BracketingMode;
  oisEnabled?: boolean;
  lutId?: string;
  aspectRatio?: AspectRatio;
  clippedHighlightsPct?: number;
  crushedShadowsPct?: number;
  rollDeg?: number;
  dominantPalette?: string[];
  missionId?: string;
  sceneId?: string;
}

export interface LensSpec {
  id: LensId;
  label: string;
  zoomBadge: string;
  equiv35mm: number;
  physicalFocalMm: number;
  apertureF: number;
  circleOfConfusionMm: number;
  hasOis: boolean;
  supports50Mp: boolean;
  minFocusMeters: number;
}

/**
 * Especificações ópticas reais das câmeras físicas do Samsung Galaxy S24.
 */
export const S24_LENS_SPECS: Record<LensId, LensSpec> = {
  ultrawide: {
    id: 'ultrawide',
    label: 'Ultra-Angular 13mm',
    zoomBadge: '0.6x',
    equiv35mm: 13,
    physicalFocalMm: 1.8,
    apertureF: 2.2,
    circleOfConfusionMm: 0.0042,
    hasOis: false,
    supports50Mp: false,
    minFocusMeters: 0.12,
  },
  wide: {
    id: 'wide',
    label: 'Principal 24mm',
    zoomBadge: '1x',
    equiv35mm: 24,
    physicalFocalMm: 5.4,
    apertureF: 1.8,
    circleOfConfusionMm: 0.0068,
    hasOis: true,
    supports50Mp: true,
    minFocusMeters: 0.1,
  },
  tele3x: {
    id: 'tele3x',
    label: 'Teleobjetiva 69mm',
    zoomBadge: '3x',
    equiv35mm: 69,
    physicalFocalMm: 8.0,
    apertureF: 2.4,
    circleOfConfusionMm: 0.0036,
    hasOis: true,
    supports50Mp: false,
    minFocusMeters: 0.45,
  },
  front: {
    id: 'front',
    label: 'Frontal 26mm',
    zoomBadge: 'F',
    equiv35mm: 26,
    physicalFocalMm: 3.0,
    apertureF: 2.2,
    circleOfConfusionMm: 0.0046,
    hasOis: false,
    supports50Mp: false,
    minFocusMeters: 0.25,
  },
};

export const DEFAULT_CAMERA_SETTINGS: ManualCameraSettings = {
  lensId: 'wide',
  dualCamEnabled: false,
  secondaryLensId: 'ultrawide',
  iso: 'auto',
  shutterSpeedSec: 'auto',
  evCompensation: 0,
  focusDistanceMeters: 'auto',
  whiteBalanceKelvin: 'auto',
  whiteBalanceTint: 0,
  captureFormat: 'raw+jpeg',
  resolutionMode: 'standard',
  bracketingMode: 'off',
  oisEnabled: true,
  lutId: 'natural',
  aspectRatio: '4:3',
};

export type LutCategory = 'street' | 'night' | 'bw' | 'nature' | 'pro';

export interface LutFilterRecipe {
  contrast: number;
  saturate: number;
  brightness: number;
  sepia: number;
  hueRotate: number;
  tintHex: string;
  tintOpacity: number;
  vignette: number;
  grainIntensity: number;
}

export interface ColorLut {
  id: string;
  name: string;
  subtitle: string;
  category: LutCategory;
  filter: LutFilterRecipe;
  swatches: [string, string, string, string];
  teachingNote: string;
}

export const COLOR_LUTS: ColorLut[] = [
  {
    id: 'natural',
    name: 'S24 True Natural',
    subtitle: 'Fiel ao sensor · ponto de partida neutro',
    category: 'pro',
    filter: {
      contrast: 1.02,
      saturate: 1.0,
      brightness: 1.0,
      sepia: 0,
      hueRotate: 0,
      tintHex: '#FFFFFF',
      tintOpacity: 0,
      vignette: 0.08,
      grainIntensity: 0,
    },
    swatches: ['#1F242B', '#6B7280', '#D1D5DB', '#F3F4F6'],
    teachingNote:
      'Quando usar: ideal para aprender leitura real de luz, testar balanço de branco em Kelvin sem interferência e fotografar cenas equilibradas antes de aplicar estilo.',
  },
  {
    id: 'sp-neon-night',
    name: 'SP Neon 800T',
    subtitle: 'Inspirado no CineStill 800T · sombras frias e neons quentes',
    category: 'night',
    filter: {
      contrast: 1.18,
      saturate: 1.22,
      brightness: 0.98,
      sepia: 0.04,
      hueRotate: -6,
      tintHex: '#00B8D9',
      tintOpacity: 0.14,
      vignette: 0.34,
      grainIntensity: 0.24,
    },
    swatches: ['#0B1D2E', '#00D4E6', '#FF3B7F', '#F5A623'],
    teachingNote:
      'Quando usar: chuva à noite na Paulista, luminosos da Liberdade, faróis no asfalto molhado e postos de gasolina. Combine com WB entre 3200K e 3800K para acentuar o contraste ciano × âmbar.',
  },
  {
    id: 'concreto-bw',
    name: 'Concreto P&B',
    subtitle: 'Inspirado no Tri-X / Ricoh Hi-Contrast B&W',
    category: 'bw',
    filter: {
      contrast: 1.38,
      saturate: 0,
      brightness: 1.02,
      sepia: 0.02,
      hueRotate: 0,
      tintHex: '#111316',
      tintOpacity: 0.08,
      vignette: 0.3,
      grainIntensity: 0.3,
    },
    swatches: ['#090A0C', '#3B4048', '#8F98A3', '#F0F3F6'],
    teachingNote:
      'Quando usar: meio-dia de sol duro no Centro Histórico, viadutos do Minhocão, fachadas brutalistas e sombras geométricas. Remove distrações de cor e evidencia forma, textura e contraste.',
  },
  {
    id: 'portra-warm',
    name: 'Luz Dourada 400',
    subtitle: 'Inspirado no Kodak Portra 400 · pele natural e calor suave',
    category: 'street',
    filter: {
      contrast: 1.06,
      saturate: 1.08,
      brightness: 1.03,
      sepia: 0.12,
      hueRotate: -2,
      tintHex: '#F4A261',
      tintOpacity: 0.11,
      vignette: 0.16,
      grainIntensity: 0.16,
    },
    swatches: ['#2E2522', '#C67D53', '#E9C46A', '#F6E7D8'],
    teachingNote:
      'Quando usar: fim de tarde pedalando na Vila Madalena, retratos espontâneos na rua e luz lateral dourada. Mantém tons de pele orgânicos e altas luzes suaves sem estourar.',
  },
  {
    id: 'velvia-trilha',
    name: 'Trilha & Mar',
    subtitle: 'Inspirado no Fujifilm Velvia 50 · verdes profundos e azuis densos',
    category: 'nature',
    filter: {
      contrast: 1.16,
      saturate: 1.3,
      brightness: 0.99,
      sepia: 0,
      hueRotate: 4,
      tintHex: '#1B6B5A',
      tintOpacity: 0.09,
      vignette: 0.2,
      grainIntensity: 0.08,
    },
    swatches: ['#103326', '#2A6F4E', '#1E6FA8', '#D9EFEA'],
    teachingNote:
      'Quando usar: Mata Atlântica na Serra do Mar, mirantes, cachoeiras e praias do Litoral Norte. Dá densidade ao verde úmido da mata e profundidade ao azul do oceano sem parecer artificial.',
  },
  {
    id: 'blue-hour-cinema',
    name: 'Hora Azul SP',
    subtitle: 'Contraste cinematográfico para o crepúsculo urbano',
    category: 'night',
    filter: {
      contrast: 1.2,
      saturate: 1.14,
      brightness: 0.96,
      sepia: 0.03,
      hueRotate: -8,
      tintHex: '#1D4ED8',
      tintOpacity: 0.16,
      vignette: 0.28,
      grainIntensity: 0.18,
    },
    swatches: ['#0F172A', '#1E3A8A', '#38BDF8', '#FB923C'],
    teachingNote:
      'Quando usar: nos 25 minutos logo após o pôr do sol, quando o céu de São Paulo fica azul cobalto e os prédios acendem as janelas quentes. Equilibra céu profundo e luz artificial.',
  },
  {
    id: 'flat-raw',
    name: 'Flat / DNG Lab',
    subtitle: 'Curva plana para máxima retenção de altas luzes em RAW DNG',
    category: 'pro',
    filter: {
      contrast: 0.86,
      saturate: 0.85,
      brightness: 1.04,
      sepia: 0,
      hueRotate: 0,
      tintHex: '#94A3B8',
      tintOpacity: 0.04,
      vignette: 0,
      grainIntensity: 0,
    },
    swatches: ['#2A2F36', '#5B6470', '#9AA3AE', '#D5DCE3'],
    teachingNote:
      'Quando usar: cenas de altíssimo contraste (contraluz forte, sol na praia ou arquitetura com sombras densas) quando você vai revelar o arquivo .DNG no Obtura Companion ou Lightroom.',
  },
];

export interface CameraPreset {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  settings: Partial<ManualCameraSettings>;
  recommendedGuide: CompositionGuide;
  explanation: string;
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'street-snap-day',
    name: 'Rua Snap 2.5m',
    subtitle: 'Saque rápido estilo Ricoh GR · sem esperar autofoco',
    badge: 'SNAP',
    settings: {
      lensId: 'wide',
      dualCamEnabled: false,
      iso: 'auto',
      shutterSpeedSec: 1 / 500,
      evCompensation: -0.3,
      focusDistanceMeters: 2.5,
      whiteBalanceKelvin: 5400,
      whiteBalanceTint: 0,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'portra-warm',
      aspectRatio: '3:2',
    },
    recommendedGuide: 'thirds',
    explanation:
      'Trava a 24mm f/1.8 em 2,5m (faixa nítida aproximada de 1,2m até o infinito) e 1/500s para congelar pedestres e bikes instantaneamente ao parar o pedal.',
  },
  {
    id: 'sp-night-neon',
    name: 'SP Noite Neon',
    subtitle: 'Chuva, reflexos e letreiros sem estourar altas luzes',
    badge: '800T',
    settings: {
      lensId: 'wide',
      dualCamEnabled: false,
      iso: 800,
      shutterSpeedSec: 1 / 60,
      evCompensation: -0.7,
      focusDistanceMeters: 'auto',
      whiteBalanceKelvin: 3500,
      whiteBalanceTint: -4,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'sp-neon-night',
      aspectRatio: '16:9',
    },
    recommendedGuide: 'dynamic-symmetry',
    explanation:
      'Subexpõe levemente (-0.7 EV) com Kelvin em 3500K para preservar os neons e faróis sem branco estourado, enquanto o OIS segura 1/60s na mão com ISO contido.',
  },
  {
    id: 'bike-panning',
    name: 'Panning de Bike',
    subtitle: 'Assunto nítido e cidade riscada em movimento',
    badge: '1/30s',
    settings: {
      lensId: 'wide',
      dualCamEnabled: false,
      iso: 100,
      shutterSpeedSec: 1 / 30,
      evCompensation: -0.3,
      focusDistanceMeters: 3.0,
      whiteBalanceKelvin: 4800,
      whiteBalanceTint: 0,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'portra-warm',
      aspectRatio: '16:9',
    },
    recommendedGuide: 'thirds',
    explanation:
      '1/30s cria arrasto cinético no fundo enquanto você acompanha um ciclista ou carro lateralmente com rotação suave do tronco e foco pré-travado em 3m.',
  },
  {
    id: 'architecture-bw',
    name: 'Brutalismo P&B',
    subtitle: 'Geometria, sombras duras e 50MP no Centro',
    badge: 'P&B',
    settings: {
      lensId: 'wide',
      dualCamEnabled: false,
      iso: 50,
      shutterSpeedSec: 1 / 1000,
      evCompensation: -1.0,
      focusDistanceMeters: 'auto',
      whiteBalanceKelvin: 5600,
      whiteBalanceTint: 0,
      captureFormat: 'raw+jpeg',
      resolutionMode: '50mp',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'concreto-bw',
      aspectRatio: '4:3',
    },
    recommendedGuide: 'dynamic-symmetry',
    explanation:
      'Usa ISO base 50 e -1.0 EV para mergulhar as sombras em preto profundo e esculpir fachadas de concreto, escadarias e silhuetas no Centro Histórico.',
  },
  {
    id: 'trail-tele-compression',
    name: 'Mirante 69mm (3x)',
    subtitle: 'Compressão de serras, neblina e camadas de paisagem',
    badge: '3x',
    settings: {
      lensId: 'tele3x',
      dualCamEnabled: false,
      iso: 100,
      shutterSpeedSec: 1 / 250,
      evCompensation: -0.3,
      focusDistanceMeters: 'auto',
      whiteBalanceKelvin: 6000,
      whiteBalanceTint: 2,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'aeb3_1ev',
      oisEnabled: true,
      lutId: 'velvia-trilha',
      aspectRatio: '3:2',
    },
    recommendedGuide: 'golden-spiral',
    explanation:
      'A teleobjetiva 69mm empilha planos distantes da Serra do Mar e ativa AEB ±1EV para garantir céu e mata detalhados sem perder textura na neblina.',
  },
  {
    id: 'beach-long-exposure',
    name: 'Praia Longa Expo',
    subtitle: 'Água sedosa ao entardecer sem filtro ND pesado',
    badge: '0.5s',
    settings: {
      lensId: 'ultrawide',
      dualCamEnabled: false,
      iso: 50,
      shutterSpeedSec: 0.5,
      evCompensation: -0.7,
      focusDistanceMeters: 4.0,
      whiteBalanceKelvin: 4500,
      whiteBalanceTint: 0,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: false,
      lutId: 'velvia-trilha',
      aspectRatio: '65:24',
    },
    recommendedGuide: 'thirds',
    explanation:
      'ISO mínimo 50 e 0,5s na 13mm ultra-angular (apoie em pedra, mureta ou mini-tripé) transformam o recuo da espuma do mar em véu suave sob o céu alaranjado.',
  },
];

export type ViewfinderSceneStyle =
  | 'night'
  | 'street'
  | 'architecture'
  | 'trail'
  | 'beach';

export interface ViewfinderScene {
  id: string;
  title: string;
  subtitle: string;
  baseEv100: number;
  ambientKelvin: number;
  style: ViewfinderSceneStyle;
  locationTag: string;
  palette: [string, string, string, string];
  subjectDistanceMeters: number;
  description: string;
  recommendedPresetId: string;
}

export const VIEWFINDER_SCENES: ViewfinderScene[] = [
  {
    id: 'paulista-neon',
    title: 'Av. Paulista · Noite Chuvosa',
    subtitle: 'Reflexos no asfalto molhado e placas luminosas',
    baseEv100: 5.5,
    ambientKelvin: 3600,
    style: 'night',
    locationTag: 'Av. Paulista, São Paulo',
    palette: ['#0D1B2A', '#FF2E93', '#00E5FF', '#F5A623'],
    subjectDistanceMeters: 3.2,
    description:
      'Faixa de pedestres espelhando letreiros magenta e ciano sob garoa fina; teste perfeito para medir nas altas luzes e testar ISO 800 vs. 3200.',
    recommendedPresetId: 'sp-night-neon',
  },
  {
    id: 'minhocao-sunset',
    title: 'Minhocão · Pedal Dourado',
    subtitle: 'Contraluz baixo entre edifícios no fim de tarde',
    baseEv100: 11.5,
    ambientKelvin: 4800,
    style: 'street',
    locationTag: 'Minhocão, São Paulo',
    palette: ['#1F1A24', '#D96B27', '#F6C453', '#523A4E'],
    subjectDistanceMeters: 2.5,
    description:
      'Ciclistas cruzando fachos de luz dourada sobre o elevado; ideal para testar Snap Focus a 2,5m e panning em 1/30s.',
    recommendedPresetId: 'street-snap-day',
  },
  {
    id: 'centro-shadows',
    title: 'Viaduto do Chá · Geometria',
    subtitle: 'Sol alto, pilares de concreto e sombras gráficas',
    baseEv100: 13.0,
    ambientKelvin: 5600,
    style: 'architecture',
    locationTag: 'Centro Histórico, São Paulo',
    palette: ['#111316', '#3A404A', '#8B949E', '#E6EDF3'],
    subjectDistanceMeters: 6.0,
    description:
      'Diagonais fortes de concreto e pedestres recortados por luz dura; laboratório ideal para Concreto P&B e subexposição criativa.',
    recommendedPresetId: 'architecture-bw',
  },
  {
    id: 'serra-trilha',
    title: 'Serra do Mar · Mirante 69mm',
    subtitle: 'Camadas de Mata Atlântica e neblina de altitude',
    baseEv100: 12.2,
    ambientKelvin: 6200,
    style: 'trail',
    locationTag: 'Serra do Mar, SP',
    palette: ['#163020', '#304D30', '#739072', '#D8E3E7'],
    subjectDistanceMeters: 18.0,
    description:
      'Cristas verdes em sequência com céu claro no topo; ótimo para comparar 13mm vs. 69mm e ativar Bracketing AEB.',
    recommendedPresetId: 'trail-tele-compression',
  },
  {
    id: 'praia-entardecer',
    title: 'Praia Brava · Longa Exposição',
    subtitle: 'Costão rochoso, espuma em movimento e crepúsculo',
    baseEv100: 9.2,
    ambientKelvin: 4300,
    style: 'beach',
    locationTag: 'Litoral Norte, SP',
    palette: ['#0F2C3F', '#2C6E8A', '#F29F67', '#F6D8AE'],
    subjectDistanceMeters: 12.0,
    description:
      'Luz baixa de fim de tarde com ondas batendo nas pedras; ideal para exercitar 0,5s em ISO 50 e harmonia complementar azul × laranja.',
    recommendedPresetId: 'beach-long-exposure',
  },
];

export function getLutById(id: string): ColorLut {
  return COLOR_LUTS.find((lut) => lut.id === id) ?? COLOR_LUTS[0];
}

export function getPresetById(id: string): CameraPreset | undefined {
  return CAMERA_PRESETS.find((preset) => preset.id === id);
}

export function getSceneById(id: string): ViewfinderScene {
  return VIEWFINDER_SCENES.find((scene) => scene.id === id) ?? VIEWFINDER_SCENES[0];
}

/**
 * Converte a receita do LUT em uma string CSS `filter` pronta para o visor Web/PWA.
 */
export function buildCssFilterString(lut: ColorLut): string {
  const { contrast, saturate, brightness, sepia, hueRotate } = lut.filter;
  return [
    `contrast(${contrast.toFixed(2)})`,
    `saturate(${saturate.toFixed(2)})`,
    `brightness(${brightness.toFixed(2)})`,
    `sepia(${sepia.toFixed(2)})`,
    `hue-rotate(${Math.round(hueRotate)}deg)`,
  ].join(' ');
}

export interface HyperfocalRange {
  hyperfocalMeters: number;
  nearMeters: number;
  farMeters: number | null; // null representa infinito (∞)
  label: string;
}

/**
 * Calcula a distância hiperfocal e a faixa aproximada de nitidez (near → far)
 * para uma lente física do Galaxy S24 em uma distância de foco dada.
 */
export function computeHyperfocalRange(
  lensId: LensId,
  focusDistanceMeters: number,
): HyperfocalRange {
  const spec = S24_LENS_SPECS[lensId];
  const f = spec.physicalFocalMm;
  const hyperfocalMm = (f * f) / (spec.apertureF * spec.circleOfConfusionMm) + f;
  const hyperfocalMeters = Number((hyperfocalMm / 1000).toFixed(2));
  const clampedFocus = Math.max(spec.minFocusMeters, focusDistanceMeters);

  const nearMeters = Number(
    ((hyperfocalMeters * clampedFocus) / (hyperfocalMeters + clampedFocus)).toFixed(2),
  );

  const farMeters =
    clampedFocus >= hyperfocalMeters
      ? null
      : Number(
          (
            (hyperfocalMeters * clampedFocus) /
            Math.max(0.01, hyperfocalMeters - clampedFocus)
          ).toFixed(2),
        );

  const farText = farMeters === null ? '∞' : `${farMeters.toFixed(1)}m`;
  return {
    hyperfocalMeters,
    nearMeters,
    farMeters,
    label: `${nearMeters.toFixed(1)}m → ${farText}`,
  };
}

/**
 * Formata velocidade do obturador em notação fotográfica legível (`1/500s`, `0.5s`, `2.0s`).
 */
export function formatShutterSpeed(seconds: number): string {
  if (seconds <= 0) {
    return 'AUTO';
  }
  if (seconds >= 0.4) {
    return `${seconds.toFixed(seconds >= 10 ? 0 : 1)}s`;
  }
  const denom = Math.max(1, Math.round(1 / seconds));
  return `1/${denom}s`;
}
