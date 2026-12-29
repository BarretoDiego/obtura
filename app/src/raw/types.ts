export type GrainSize = 'fine' | 'medium' | 'coarse';

export type BwFilter = 'none' | 'red' | 'orange' | 'yellow' | 'green';

export type RecipeCategory =
  | 'street'
  | 'night'
  | 'bw'
  | 'portrait'
  | 'landscape'
  | 'texture'
  | 'custom';

export type RecipeSlot = 'U1' | 'U2' | 'U3' | 'C1' | 'C2' | 'C3';

export type CaptureFormatOverride = 'jpeg' | 'raw+jpeg' | 'heif';

export type AspectRatioOverride = '4:3' | '3:2' | '16:9' | '65:24';

export type AdjustmentGroupId = 'tone' | 'color' | 'texture' | 'split';

export interface RawAdjustments {
  // Tone / RAW Dynamic Range
  exposureEv: number; // -3.0 to +3.0
  contrast: number; // -100 to +100
  highlights: number; // -100 to +100 (RAW highlight recovery)
  shadows: number; // -100 to +100 (RAW shadow lift)
  whites: number; // -100 to +100
  blacks: number; // -100 to +100
  filmicCurve: number; // 0 to 100 (analog S-curve toe & shoulder rolloff)

  // Color Science
  tempShift: number; // -100 to +100 (warm/cool white balance shift)
  tintShift: number; // -100 to +100 (green/magenta shift)
  vibrance: number; // -100 to +100
  saturation: number; // -100 to +100
  colorChrome: number; // 0 to 100 (Fuji-style deep darkening of saturated colors)
  monochrome: boolean;
  bwFilter: BwFilter; // classic B&W optical channel mixer
  splitShadowHue: number; // 0 to 360
  splitShadowStrength: number; // 0 to 100
  splitHighlightHue: number; // 0 to 360
  splitHighlightStrength: number; // 0 to 100

  // Optical & Film Texture
  clarity: number; // -100 to +100 (local micro-contrast)
  grainAmount: number; // 0 to 100
  grainSize: GrainSize;
  grainRoughness: number; // 0 to 100
  halation: number; // 0 to 100 (CineStill 800T red-orange neon highlight glow)
  bloom: number; // 0 to 100 (Black Pro-Mist 1/4 highlight diffusion)
  vignette: number; // -100 to +100 (negative = dark optical lens falloff)
  fadeBlacks: number; // 0 to 100 (lifted matte film black point)
  chromaticAberration: number; // 0 to 100 (vintage glass edge character)
}

export type NumericAdjustmentKey = {
  [K in keyof RawAdjustments]: RawAdjustments[K] extends number ? K : never;
}[keyof RawAdjustments];

export interface CameraOverrides {
  evCompensation?: number;
  whiteBalanceKelvin?: number | 'auto';
  captureFormat?: CaptureFormatOverride;
  aspectRatio?: AspectRatioOverride;
}

export interface FilmRecipe {
  id: string;
  name: string;
  shortCode: string;
  inspiredBy: string;
  category: RecipeCategory;
  description: string;
  bestFor: string;
  isBuiltIn: boolean;
  slot?: RecipeSlot;
  swatches: [string, string, string, string];
  adjustments: RawAdjustments;
  cameraOverrides?: CameraOverrides;
  createdAt?: string;
}

export interface AdjustmentSliderMeta {
  key: NumericAdjustmentKey;
  label: string;
  shortLabel: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  group: AdjustmentGroupId;
  hint: string;
}

export interface AdjustmentGroupMeta {
  id: AdjustmentGroupId;
  label: string;
  subtitle: string;
  sliders: AdjustmentSliderMeta[];
}

export interface OptionMeta<T extends string> {
  value: T;
  label: string;
  hint: string;
}

export interface CssFilterPreview {
  filterString: string;
  splitShadowRgba: string;
  splitHighlightRgba: string;
  halationOpacity: number;
  bloomOpacity: number;
  grainOpacity: number;
  grainScale: number;
  grainRoughness: number;
  vignetteOpacity: number;
  vignetteColor: string;
  fadeOverlayOpacity: number;
  chromaticAberrationPx: number;
  colorChromeStrength: number;
}

export interface RgbaHistogram {
  bins: number;
  luma: number[];
  red: number[];
  green: number[];
  blue: number[];
  pixelCount: number;
  clippedHighlightsPct: number;
  clippedShadowsPct: number;
}

export interface AdjustmentDelta {
  from: RawAdjustments[keyof RawAdjustments];
  to: RawAdjustments[keyof RawAdjustments];
}

export interface AdjustmentDiff {
  changedCount: number;
  changedKeys: (keyof RawAdjustments)[];
  summary: string;
  deltas: Partial<Record<keyof RawAdjustments, AdjustmentDelta>>;
}

export interface CreateCustomRecipeInput {
  id?: string;
  name: string;
  shortCode?: string;
  inspiredBy?: string;
  category?: RecipeCategory;
  description?: string;
  bestFor?: string;
  slot?: RecipeSlot;
  swatches?: [string, string, string, string];
  adjustments: Partial<RawAdjustments>;
  baseAdjustments?: RawAdjustments;
  cameraOverrides?: CameraOverrides;
  createdAt?: string;
}

export interface RecipeExportEnvelope {
  schema: 'org.selfstream.obtura.recipe';
  version: 1;
  recipe: FilmRecipe;
}
