import {
  ADJUSTMENT_LIMITS,
  ADJUSTMENT_SLIDERS,
  DEFAULT_RAW_ADJUSTMENTS,
} from './recipes.ts';
import type {
  AdjustmentDelta,
  AdjustmentDiff,
  BwFilter,
  CameraOverrides,
  CreateCustomRecipeInput,
  CssFilterPreview,
  FilmRecipe,
  GrainSize,
  NumericAdjustmentKey,
  RawAdjustments,
  RecipeCategory,
  RecipeExportEnvelope,
  RecipeSlot,
  RgbaHistogram,
} from './types.ts';

const VALID_BW_FILTERS: ReadonlySet<BwFilter> = new Set([
  'none',
  'red',
  'orange',
  'yellow',
  'green',
]);

const VALID_GRAIN_SIZES: ReadonlySet<GrainSize> = new Set([
  'fine',
  'medium',
  'coarse',
]);

const VALID_CATEGORIES: ReadonlySet<RecipeCategory> = new Set([
  'street',
  'night',
  'bw',
  'portrait',
  'landscape',
  'texture',
  'custom',
]);

const VALID_SLOTS: ReadonlySet<RecipeSlot> = new Set([
  'U1',
  'U2',
  'U3',
  'C1',
  'C2',
  'C3',
]);

const BW_FILTER_WEIGHTS: Record<BwFilter, readonly [number, number, number]> = {
  none: [0.2126, 0.7152, 0.0722],
  yellow: [0.38, 0.52, 0.1],
  orange: [0.48, 0.42, 0.1],
  red: [0.64, 0.3, 0.06],
  green: [0.16, 0.72, 0.12],
};

const HALATION_COLOR: readonly [number, number, number] = [1.0, 0.231, 0.122]; // #FF3B1F

const SLIDER_LABEL_BY_KEY: Record<string, string> = Object.fromEntries(
  ADJUSTMENT_SLIDERS.map((s) => [s.key, s.label])
);

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function srgbToLinear(c: number): number {
  if (c <= 0.04045) return c / 12.92;
  return Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgbExtended(c: number): number {
  if (c <= 0) return 0;
  if (c <= 0.0031308) return c * 12.92;
  return 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function hslToRgb(
  hueDeg: number,
  sat: number,
  light: number
): [number, number, number] {
  const h = (((hueDeg % 360) + 360) % 360) / 360;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((h * 6) % 2) - 1));
  const m = light - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  const sector = Math.floor(h * 6);
  if (sector === 0) {
    r = c;
    g = x;
  } else if (sector === 1) {
    r = x;
    g = c;
  } else if (sector === 2) {
    g = c;
    b = x;
  } else if (sector === 3) {
    g = x;
    b = c;
  } else if (sector === 4) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return [r + m, g + m, b + m];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) =>
    clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

/**
 * Deterministic 2D integer hash returning float in [0, 1).
 */
function hash2d(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

/**
 * Bilinearly sampled lattice noise in [-1, 1] supporting fine/medium/coarse film crystal scale.
 */
function sampleFilmGrain(
  x: number,
  y: number,
  cellSize: number,
  roughness01: number,
  seed: number
): number {
  const gx = x / cellSize;
  const gy = y / cellSize;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;

  const sampleCell = (cx: number, cy: number): number => {
    const u1 = hash2d(cx, cy, seed);
    const u2 = hash2d(cx, cy, seed + 97);
    // Triangular/Gaussian-like soft grain vs gritty high-contrast crystals
    const smoothNoise = (u1 + u2 - 1.0); // [-1, 1], bell-shaped
    const grittyNoise = (u1 * 2.0 - 1.0); // [-1, 1], uniform
    const mixed = smoothNoise * (1 - roughness01) + grittyNoise * roughness01;
    // Slight non-linear crystal bite when roughness is high
    const signedPow = Math.sign(mixed) * Math.pow(Math.abs(mixed), 1 - roughness01 * 0.25);
    return signedPow;
  };

  if (cellSize <= 1.01) {
    return sampleCell(x0, y0);
  }

  const v00 = sampleCell(x0, y0);
  const v10 = sampleCell(x0 + 1, y0);
  const v01 = sampleCell(x0, y0 + 1);
  const v11 = sampleCell(x0 + 1, y0 + 1);

  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const top = v00 + (v10 - v00) * ux;
  const bottom = v01 + (v11 - v01) * ux;
  return top + (bottom - top) * uy;
}

/**
 * Fast separable box blur for single-channel Float32Array buffers (prefix-sum O(W*H)).
 */
function separableBoxBlur1Ch(
  src: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const r = Math.max(1, Math.round(radius));
  const temp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    let sum = 0;
    let count = 0;
    for (let x = 0; x <= Math.min(width - 1, r); x++) {
      sum += src[rowOffset + x];
      count++;
    }
    for (let x = 0; x < width; x++) {
      temp[rowOffset + x] = sum / count;
      const removeIdx = x - r;
      if (removeIdx >= 0) {
        sum -= src[rowOffset + removeIdx];
        count--;
      }
      const addIdx = x + r + 1;
      if (addIdx < width) {
        sum += src[rowOffset + addIdx];
        count++;
      }
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = 0;
    let count = 0;
    for (let y = 0; y <= Math.min(height - 1, r); y++) {
      sum += temp[y * width + x];
      count++;
    }
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum / count;
      const removeIdx = y - r;
      if (removeIdx >= 0) {
        sum -= temp[removeIdx * width + x];
        count--;
      }
      const addIdx = y + r + 1;
      if (addIdx < height) {
        sum += temp[addIdx * width + x];
        count++;
      }
    }
  }

  return dst;
}

/**
 * Soft analog filmic tone curve (toe + shoulder S-curve).
 */
function applyFilmicChannel(x: number, strength01: number): number {
  if (strength01 <= 0) return x;
  const clamped = Math.max(0, x);
  // Smooth shoulder compression for values approaching/exceeding 1.0
  const shoulder = clamped / (1 + Math.max(0, clamped - 0.55) * 0.45 * strength01);
  // Gentle analog S-curve in [0, 1]
  const u = clamp(shoulder, 0, 1);
  const sCurve = u * u * (3 - 2 * u);
  // Blend gently so filmicCurve=100 feels rich, not cartoonish
  const curved = shoulder + (sCurve - u) * (0.42 * strength01);
  return curved;
}

export function clampRawAdjustments(
  input: Partial<RawAdjustments>,
  base: RawAdjustments = DEFAULT_RAW_ADJUSTMENTS
): RawAdjustments {
  const result: RawAdjustments = { ...base };

  const numericKeys = Object.keys(ADJUSTMENT_LIMITS) as NumericAdjustmentKey[];
  for (const key of numericKeys) {
    const rawVal = input[key];
    if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      const { min, max } = ADJUSTMENT_LIMITS[key];
      const clamped = clamp(rawVal, min, max);
      result[key] =
        key === 'exposureEv'
          ? Math.round(clamped * 100) / 100
          : Math.round(clamped);
    }
  }

  if (typeof input.monochrome === 'boolean') {
    result.monochrome = input.monochrome;
  }
  if (input.bwFilter && VALID_BW_FILTERS.has(input.bwFilter)) {
    result.bwFilter = input.bwFilter;
  }
  if (input.grainSize && VALID_GRAIN_SIZES.has(input.grainSize)) {
    result.grainSize = input.grainSize;
  }

  return result;
}

function isNeutralAdjustments(adj: RawAdjustments): boolean {
  return (
    adj.exposureEv === 0 &&
    adj.contrast === 0 &&
    adj.highlights === 0 &&
    adj.shadows === 0 &&
    adj.whites === 0 &&
    adj.blacks === 0 &&
    adj.filmicCurve === 0 &&
    adj.tempShift === 0 &&
    adj.tintShift === 0 &&
    adj.vibrance === 0 &&
    adj.saturation === 0 &&
    adj.colorChrome === 0 &&
    adj.monochrome === false &&
    adj.splitShadowStrength === 0 &&
    adj.splitHighlightStrength === 0 &&
    adj.clarity === 0 &&
    adj.grainAmount === 0 &&
    adj.halation === 0 &&
    adj.bloom === 0 &&
    adj.vignette === 0 &&
    adj.fadeBlacks === 0 &&
    adj.chromaticAberration === 0
  );
}

/**
 * Full non-destructive pixel-level RAW development & film texture pipeline.
 * Pure JS/TS: runs identically in Node, React Native, and Browser Canvas.
 */
export function applyRawPixelPipeline(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  rawAdj: RawAdjustments
): Uint8ClampedArray {
  const pixelCount = Math.max(0, Math.floor(width) * Math.floor(height));
  if (pixelCount === 0 || rgba.length < pixelCount * 4) {
    return new Uint8ClampedArray(rgba);
  }

  const adj = clampRawAdjustments(rawAdj);
  if (isNeutralAdjustments(adj)) {
    return new Uint8ClampedArray(rgba);
  }

  const work = new Float32Array(pixelCount * 3);

  // Precompute per-frame constants
  const evGain = Math.pow(2, adj.exposureEv);

  // White balance gains in linear light (luminance-normalized)
  const tempNorm = adj.tempShift / 100;
  const tintNorm = adj.tintShift / 100;
  const rawR = 1 + tempNorm * 0.28 + tintNorm * 0.1;
  const rawG = 1 - tintNorm * 0.18;
  const rawB = 1 - tempNorm * 0.28 + tintNorm * 0.1;
  const wbLuma = 0.2126 * rawR + 0.7152 * rawG + 0.0722 * rawB;
  const wbR = rawR / wbLuma;
  const wbG = rawG / wbLuma;
  const wbB = rawB / wbLuma;

  const hiFactor = (adj.highlights / 100) * 0.45;
  const shFactor = (adj.shadows / 100) * 0.42;
  const whiteFactor = (adj.whites / 100) * 0.24;
  const blackFactor = (adj.blacks / 100) * 0.18;
  const filmic01 = adj.filmicCurve / 100;
  const fadeLift = (adj.fadeBlacks / 100) * 0.16;

  const contrastNorm = adj.contrast / 100;
  const contrastFactor =
    contrastNorm >= 0 ? 1 + contrastNorm * 0.85 : 1 + contrastNorm * 0.65;

  const bwWeights = BW_FILTER_WEIGHTS[adj.bwFilter] ?? BW_FILTER_WEIGHTS.none;
  const vibNorm = adj.vibrance / 100;
  const satNorm = adj.saturation / 100;
  const colorChrome01 = adj.colorChrome / 100;

  const hasSplitShadow = adj.splitShadowStrength > 0;
  const hasSplitHighlight = adj.splitHighlightStrength > 0;
  const splitShadowRgb = hasSplitShadow
    ? hslToRgb(adj.splitShadowHue, 0.75, 0.5)
    : ([0, 0, 0] as [number, number, number]);
  const splitHighlightRgb = hasSplitHighlight
    ? hslToRgb(adj.splitHighlightHue, 0.75, 0.5)
    : ([0, 0, 0] as [number, number, number]);
  const splitShadowScale = (adj.splitShadowStrength / 100) * 0.32;
  const splitHighlightScale = (adj.splitHighlightStrength / 100) * 0.32;

  // Per-pixel Stages 1–7
  for (let i = 0; i < pixelCount; i++) {
    const srcIdx = i * 4;
    const dstIdx = i * 3;

    // Decode sRGB -> linear
    let r = srgbToLinear(rgba[srcIdx] / 255);
    let g = srgbToLinear(rgba[srcIdx + 1] / 255);
    let b = srgbToLinear(rgba[srcIdx + 2] / 255);

    // 1. Exposure EV gain in linear light
    if (adj.exposureEv !== 0) {
      r *= evGain;
      g *= evGain;
      b *= evGain;
    }

    // 2. White Balance Temp/Tint shift in linear light
    if (adj.tempShift !== 0 || adj.tintShift !== 0) {
      r = Math.max(0, r * wbR);
      g = Math.max(0, g * wbG);
      b = Math.max(0, b * wbB);
    }

    // Convert linear (preserving highlight headroom > 1.0) to perceptual working space
    r = linearToSrgbExtended(r);
    g = linearToSrgbExtended(g);
    b = linearToSrgbExtended(b);

    // 3. Highlights recovery & Shadows lift
    if (adj.highlights !== 0 || adj.shadows !== 0) {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const hiMask = smoothstep(0.45, 1.0, clamp(luma, 0, 1.35));
      const shMask = 1 - smoothstep(0.0, 0.55, clamp(luma, 0, 1));
      const deltaL = hiFactor * hiMask + shFactor * shMask;

      if (luma > 0.002) {
        const targetL = Math.max(0, luma + deltaL);
        const ratio = targetL / luma;
        // Softly blend proportional scaling with small additive lift so deep blacks lift smoothly
        const additiveLift = deltaL > 0 ? deltaL * 0.22 * shMask : 0;
        r = Math.max(0, r * ratio + additiveLift);
        g = Math.max(0, g * ratio + additiveLift);
        b = Math.max(0, b * ratio + additiveLift);
      } else if (deltaL > 0) {
        const lift = deltaL * 0.5;
        r += lift;
        g += lift;
        b += lift;
      }
    }

    // 4a. Whites & Blacks endpoints
    if (adj.whites !== 0) {
      r += whiteFactor * smoothstep(0.5, 1.0, clamp(r, 0, 1.2));
      g += whiteFactor * smoothstep(0.5, 1.0, clamp(g, 0, 1.2));
      b += whiteFactor * smoothstep(0.5, 1.0, clamp(b, 0, 1.2));
    }
    if (adj.blacks !== 0) {
      r += blackFactor * (1 - smoothstep(0, 0.45, clamp(r, 0, 1)));
      g += blackFactor * (1 - smoothstep(0, 0.45, clamp(g, 0, 1)));
      b += blackFactor * (1 - smoothstep(0, 0.45, clamp(b, 0, 1)));
    }

    // 4b. Filmic S-curve toe & shoulder rolloff
    if (filmic01 > 0) {
      r = applyFilmicChannel(r, filmic01);
      g = applyFilmicChannel(g, filmic01);
      b = applyFilmicChannel(b, filmic01);
    }

    // Clamp to display dynamic range before mid-tone contrast & color science
    r = clamp(r, 0, 1);
    g = clamp(g, 0, 1);
    b = clamp(b, 0, 1);

    // 5. Contrast around photographic middle gray (~0.46 perceptual)
    if (adj.contrast !== 0) {
      r = clamp((r - 0.46) * contrastFactor + 0.46, 0, 1);
      g = clamp((g - 0.46) * contrastFactor + 0.46, 0, 1);
      b = clamp((b - 0.46) * contrastFactor + 0.46, 0, 1);
    }

    // 4c. Fade Blacks (lifted matte film black point)
    if (fadeLift > 0) {
      r = fadeLift + r * (1 - fadeLift);
      g = fadeLift + g * (1 - fadeLift);
      b = fadeLift + b * (1 - fadeLift);
    }

    // 6. Monochrome channel mixer OR Vibrance + Saturation + Color Chrome
    if (adj.monochrome) {
      const mono = clamp(
        bwWeights[0] * r + bwWeights[1] * g + bwWeights[2] * b,
        0,
        1
      );
      r = mono;
      g = mono;
      b = mono;
    } else {
      if (adj.vibrance !== 0 || adj.saturation !== 0) {
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC > 1e-5 ? (maxC - minC) / maxC : 0;
        const vibGain = vibNorm * (1 - sat) * 0.9;
        const chromaMult = Math.max(0, 1 + satNorm + vibGain);
        r = clamp(luma + (r - luma) * chromaMult, 0, 1);
        g = clamp(luma + (g - luma) * chromaMult, 0, 1);
        b = clamp(luma + (b - luma) * chromaMult, 0, 1);
      }

      if (colorChrome01 > 0) {
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const chroma = maxC - minC;
        if (chroma > 0.02) {
          // Fuji Color Chrome: deepens luminance of heavily saturated tones
          const darken = colorChrome01 * Math.pow(clamp(chroma, 0, 1), 1.35) * 0.42;
          const keep = Math.max(0.45, 1 - darken);
          r *= keep;
          g *= keep;
          b *= keep;
        }
      }
    }

    // 7. Split Toning
    if (hasSplitShadow || hasSplitHighlight) {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (hasSplitShadow) {
        const m = (1 - smoothstep(0.15, 0.65, luma)) * splitShadowScale;
        r = clamp(r + (splitShadowRgb[0] - r) * m, 0, 1);
        g = clamp(g + (splitShadowRgb[1] - g) * m, 0, 1);
        b = clamp(b + (splitShadowRgb[2] - b) * m, 0, 1);
      }
      if (hasSplitHighlight) {
        const m = smoothstep(0.35, 0.85, luma) * splitHighlightScale;
        r = clamp(r + (splitHighlightRgb[0] - r) * m, 0, 1);
        g = clamp(g + (splitHighlightRgb[1] - g) * m, 0, 1);
        b = clamp(b + (splitHighlightRgb[2] - b) * m, 0, 1);
      }
    }

    work[dstIdx] = r;
    work[dstIdx + 1] = g;
    work[dstIdx + 2] = b;
  }

  // Stage 8a — Clarity (local micro-contrast)
  if (adj.clarity !== 0 && width >= 3 && height >= 3) {
    const lumaBuf = new Float32Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
      const idx = i * 3;
      lumaBuf[i] =
        0.2126 * work[idx] + 0.7152 * work[idx + 1] + 0.0722 * work[idx + 2];
    }
    const radius = clamp(Math.round(Math.min(width, height) * 0.04), 1, 8);
    const localMean = separableBoxBlur1Ch(lumaBuf, width, height, radius);
    const clarityScale = (adj.clarity / 100) * 0.75;

    for (let i = 0; i < pixelCount; i++) {
      const l = lumaBuf[i];
      const detail = l - localMean[i];
      const midWeight = 4 * l * (1 - l); // peaks at midtones
      const boost = detail * clarityScale * midWeight;
      const idx = i * 3;
      work[idx] = clamp(work[idx] + boost, 0, 1);
      work[idx + 1] = clamp(work[idx + 1] + boost, 0, 1);
      work[idx + 2] = clamp(work[idx + 2] + boost, 0, 1);
    }
  }

  // Stage 8b — Chromatic Aberration (subtle vintage lateral edge R/B shift)
  if (adj.chromaticAberration > 0 && !adj.monochrome && width >= 4 && height >= 4) {
    const snapshot = new Float32Array(work);
    const maxShiftPx =
      (adj.chromaticAberration / 100) * Math.max(1.2, Math.min(width, height) * 0.012);
    const halfW = width * 0.5;
    const halfH = height * 0.5;

    for (let y = 0; y < height; y++) {
      const ny = (y + 0.5 - halfH) / halfH;
      for (let x = 0; x < width; x++) {
        const nx = (x + 0.5 - halfW) / halfW;
        const r2 = nx * nx + ny * ny;
        if (r2 < 0.12) continue;

        const radialWeight = smoothstep(0.12, 1.8, r2);
        const shiftX = nx * maxShiftPx * radialWeight;
        const shiftY = ny * maxShiftPx * radialWeight;

        const rx = clamp(Math.round(x + shiftX), 0, width - 1);
        const ry = clamp(Math.round(y + shiftY), 0, height - 1);
        const bx = clamp(Math.round(x - shiftX), 0, width - 1);
        const by = clamp(Math.round(y - shiftY), 0, height - 1);

        const dstIdx = (y * width + x) * 3;
        work[dstIdx] = snapshot[(ry * width + rx) * 3];
        work[dstIdx + 2] = snapshot[(by * width + bx) * 3 + 2];
      }
    }
  }

  // Stage 8c — Highlight Halation (CineStill 800T crimson-orange glow) & Pro-Mist Bloom
  if ((adj.halation > 0 || adj.bloom > 0) && width >= 2 && height >= 2) {
    const minDim = Math.min(width, height);

    if (adj.halation > 0) {
      const hiMaskBuf = new Float32Array(pixelCount);
      for (let i = 0; i < pixelCount; i++) {
        const idx = i * 3;
        const l =
          0.2126 * work[idx] + 0.7152 * work[idx + 1] + 0.0722 * work[idx + 2];
        const peak = smoothstep(0.74, 0.96, l);
        hiMaskBuf[i] = peak * l;
      }
      const halRadius = clamp(Math.round(minDim * 0.08), 2, 12);
      const pass1 = separableBoxBlur1Ch(hiMaskBuf, width, height, halRadius);
      const halo = separableBoxBlur1Ch(pass1, width, height, halRadius);
      const halStrength = (adj.halation / 100) * 0.92;

      for (let i = 0; i < pixelCount; i++) {
        const glow = halo[i] * halStrength;
        if (glow <= 0.0005) continue;
        const idx = i * 3;
        // Screen-like warm crimson-orange scatter around highlights
        const gr = glow * HALATION_COLOR[0];
        const gg = glow * HALATION_COLOR[1];
        const gb = glow * HALATION_COLOR[2];
        work[idx] = clamp(1 - (1 - work[idx]) * (1 - gr), 0, 1);
        work[idx + 1] = clamp(1 - (1 - work[idx + 1]) * (1 - gg), 0, 1);
        work[idx + 2] = clamp(1 - (1 - work[idx + 2]) * (1 - gb), 0, 1);
      }
    }

    if (adj.bloom > 0) {
      const bloomR = new Float32Array(pixelCount);
      const bloomG = new Float32Array(pixelCount);
      const bloomB = new Float32Array(pixelCount);
      for (let i = 0; i < pixelCount; i++) {
        const idx = i * 3;
        const l =
          0.2126 * work[idx] + 0.7152 * work[idx + 1] + 0.0722 * work[idx + 2];
        const mask = smoothstep(0.58, 0.94, l);
        bloomR[i] = work[idx] * mask;
        bloomG[i] = work[idx + 1] * mask;
        bloomB[i] = work[idx + 2] * mask;
      }
      const bloomRadius = clamp(Math.round(minDim * 0.1), 2, 16);
      const blurR = separableBoxBlur1Ch(bloomR, width, height, bloomRadius);
      const blurG = separableBoxBlur1Ch(bloomG, width, height, bloomRadius);
      const blurB = separableBoxBlur1Ch(bloomB, width, height, bloomRadius);
      const bloomStrength = (adj.bloom / 100) * 0.58;

      for (let i = 0; i < pixelCount; i++) {
        const idx = i * 3;
        const dr = blurR[i] * bloomStrength;
        const dg = blurG[i] * bloomStrength;
        const db = blurB[i] * bloomStrength;
        work[idx] = clamp(1 - (1 - work[idx]) * (1 - dr), 0, 1);
        work[idx + 1] = clamp(1 - (1 - work[idx + 1]) * (1 - dg), 0, 1);
        work[idx + 2] = clamp(1 - (1 - work[idx + 2]) * (1 - db), 0, 1);
      }
    }
  }

  // Stage 9 — Deterministic Seeded Organic Film Grain
  if (adj.grainAmount > 0) {
    const cellSize =
      adj.grainSize === 'coarse' ? 2.6 : adj.grainSize === 'medium' ? 1.65 : 1.0;
    const roughness01 = adj.grainRoughness / 100;
    const grainAmp = (adj.grainAmount / 100) * (0.14 + roughness01 * 0.08);
    const seed =
      1337 +
      adj.grainAmount * 31 +
      adj.grainRoughness * 17 +
      (adj.grainSize === 'coarse' ? 3 : adj.grainSize === 'medium' ? 2 : 1);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const idx = i * 3;
        const luma =
          0.2126 * work[idx] + 0.7152 * work[idx + 1] + 0.0722 * work[idx + 2];
        // Film grain is strongest in midtones and upper shadows, tapering at extremes
        const lumaWeight = 0.25 + 0.75 * Math.sin(clamp(luma, 0, 1) * Math.PI);
        const noise =
          sampleFilmGrain(x, y, cellSize, roughness01, seed) * grainAmp * lumaWeight;

        work[idx] = clamp(work[idx] + noise, 0, 1);
        work[idx + 1] = clamp(work[idx + 1] + noise, 0, 1);
        work[idx + 2] = clamp(work[idx + 2] + noise, 0, 1);
      }
    }
  }

  // Stage 10 — Radial Optical Vignette
  if (adj.vignette !== 0) {
    const vigNorm = adj.vignette / 100;
    for (let y = 0; y < height; y++) {
      const ny = ((y + 0.5) / height) * 2 - 1;
      const ny2 = ny * ny;
      for (let x = 0; x < width; x++) {
        const nx = ((x + 0.5) / width) * 2 - 1;
        const d2 = nx * nx + ny2; // 0 at center, 1 at edge midpoints, 2 at corners
        const falloff = smoothstep(0.22, 2.0, d2);
        if (falloff <= 0) continue;

        const idx = (y * width + x) * 3;
        if (vigNorm < 0) {
          const factor = Math.max(0.05, 1 + vigNorm * 0.85 * falloff);
          work[idx] *= factor;
          work[idx + 1] *= factor;
          work[idx + 2] *= factor;
        } else {
          const lift = vigNorm * 0.65 * falloff;
          work[idx] = clamp(work[idx] + (1 - work[idx]) * lift, 0, 1);
          work[idx + 1] = clamp(work[idx + 1] + (1 - work[idx + 1]) * lift, 0, 1);
          work[idx + 2] = clamp(work[idx + 2] + (1 - work[idx + 2]) * lift, 0, 1);
        }
      }
    }
  }

  // Encode final output RGBA preserving alpha channel
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < pixelCount; i++) {
    const srcIdx = i * 4;
    const workIdx = i * 3;
    out[srcIdx] = Math.round(clamp(work[workIdx], 0, 1) * 255);
    out[srcIdx + 1] = Math.round(clamp(work[workIdx + 1], 0, 1) * 255);
    out[srcIdx + 2] = Math.round(clamp(work[workIdx + 2], 0, 1) * 255);
    out[srcIdx + 3] = rgba[srcIdx + 3];
  }
  // Copy any trailing bytes if input buffer exceeded width*height*4
  for (let i = pixelCount * 4; i < rgba.length; i++) {
    out[i] = rgba[i];
  }

  return out;
}

/**
 * Fast GPU-friendly CSS filter & overlay descriptor for 60fps viewfinder & Web Darkroom previews.
 */
export function buildCssFilterPreview(rawAdj: RawAdjustments): CssFilterPreview {
  const adj = clampRawAdjustments(rawAdj);

  if (isNeutralAdjustments(adj)) {
    return {
      filterString: 'none',
      splitShadowRgba: 'rgba(0, 0, 0, 0)',
      splitHighlightRgba: 'rgba(0, 0, 0, 0)',
      halationOpacity: 0,
      bloomOpacity: 0,
      grainOpacity: 0,
      grainScale: 1,
      grainRoughness: 0,
      vignetteOpacity: 0,
      vignetteColor: '#000000',
      fadeOverlayOpacity: 0,
      chromaticAberrationPx: 0,
      colorChromeStrength: 0,
    };
  }

  const parts: string[] = [];

  // Brightness combines exposureEv, mild shadows/highlights balance, and subtle Color Chrome deepening
  const evBrightness = Math.pow(2, adj.exposureEv * 0.55);
  const toneBalance = 1 + (adj.shadows * 0.0012 + adj.highlights * 0.001 + adj.whites * 0.0008);
  const chromeDarken = 1 - (adj.colorChrome / 100) * 0.06;
  const brightness = clamp(evBrightness * toneBalance * chromeDarken, 0.2, 2.8);
  if (Math.abs(brightness - 1) > 0.005) {
    parts.push(`brightness(${brightness.toFixed(3)})`);
  }

  // Contrast combines contrast, filmicCurve, clarity, and blacks depth
  const contrastVal = clamp(
    1 +
      adj.contrast * 0.0065 +
      adj.filmicCurve * 0.0022 +
      adj.clarity * 0.0018 -
      adj.blacks * 0.0012,
    0.35,
    2.4
  );
  if (Math.abs(contrastVal - 1) > 0.005) {
    parts.push(`contrast(${contrastVal.toFixed(3)})`);
  }

  if (adj.monochrome) {
    parts.push('grayscale(1)');
    // Optical filter contrast character in preview
    if (adj.bwFilter === 'red') {
      parts.push('contrast(1.16)');
    } else if (adj.bwFilter === 'orange') {
      parts.push('contrast(1.08)');
    } else if (adj.bwFilter === 'yellow') {
      parts.push('contrast(1.04)');
    }
  } else {
    const saturateVal = clamp(
      1 + adj.saturation * 0.009 + adj.vibrance * 0.0045 + adj.colorChrome * 0.0012,
      0,
      2.6
    );
    if (Math.abs(saturateVal - 1) > 0.005) {
      parts.push(`saturate(${saturateVal.toFixed(3)})`);
    }

    // Approximate warm/cool temperature & green/magenta tint in CSS filter space
    if (adj.tempShift > 4) {
      const sepia = clamp((adj.tempShift / 100) * 0.34, 0, 0.4);
      parts.push(`sepia(${sepia.toFixed(3)})`);
    }
    const hueDeg = Math.round(adj.tintShift * 0.22 - (adj.tempShift < 0 ? adj.tempShift * 0.14 : 0));
    if (Math.abs(hueDeg) >= 1) {
      parts.push(`hue-rotate(${hueDeg}deg)`);
    }
  }

  const formatSplitRgba = (hue: number, strength: number): string => {
    if (strength <= 0) return 'rgba(0, 0, 0, 0)';
    const [r, g, b] = hslToRgb(hue, 0.78, 0.5);
    const alpha = clamp((strength / 100) * 0.38, 0, 0.45);
    return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(
      b * 255
    )}, ${alpha.toFixed(3)})`;
  };

  const grainScale =
    adj.grainSize === 'coarse' ? 2.2 : adj.grainSize === 'medium' ? 1.5 : 1.0;

  return {
    filterString: parts.length > 0 ? parts.join(' ') : 'none',
    splitShadowRgba: formatSplitRgba(adj.splitShadowHue, adj.splitShadowStrength),
    splitHighlightRgba: formatSplitRgba(
      adj.splitHighlightHue,
      adj.splitHighlightStrength
    ),
    halationOpacity: Number(clamp((adj.halation / 100) * 0.82, 0, 0.85).toFixed(3)),
    bloomOpacity: Number(clamp((adj.bloom / 100) * 0.72, 0, 0.75).toFixed(3)),
    grainOpacity: Number(clamp((adj.grainAmount / 100) * 0.62, 0, 0.65).toFixed(3)),
    grainScale,
    grainRoughness: Number((adj.grainRoughness / 100).toFixed(3)),
    vignetteOpacity: Number(
      clamp((Math.abs(adj.vignette) / 100) * 0.88, 0, 0.9).toFixed(3)
    ),
    vignetteColor: adj.vignette <= 0 ? '#000000' : '#FFFFFF',
    fadeOverlayOpacity: Number(
      clamp((adj.fadeBlacks / 100) * 0.26, 0, 0.28).toFixed(3)
    ),
    chromaticAberrationPx: Number(
      clamp((adj.chromaticAberration / 100) * 2.8, 0, 3).toFixed(2)
    ),
    colorChromeStrength: Number((adj.colorChrome / 100).toFixed(3)),
  };
}

/**
 * Computes accurate Luma/R/G/B histograms (default 64 bins) from developed RGBA pixels.
 */
export function computeHistogramFromRgba(
  rgba: Uint8ClampedArray,
  bins = 64
): RgbaHistogram {
  const safeBins = clamp(Math.floor(bins), 1, 256);
  const luma = new Array<number>(safeBins).fill(0);
  const red = new Array<number>(safeBins).fill(0);
  const green = new Array<number>(safeBins).fill(0);
  const blue = new Array<number>(safeBins).fill(0);

  const pixelCount = Math.floor(rgba.length / 4);
  if (pixelCount === 0) {
    return {
      bins: safeBins,
      luma,
      red,
      green,
      blue,
      pixelCount: 0,
      clippedHighlightsPct: 0,
      clippedShadowsPct: 0,
    };
  }

  let clippedHighlights = 0;
  let clippedShadows = 0;
  const binScale = safeBins / 256;

  for (let i = 0; i < pixelCount * 4; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);

    red[Math.min(safeBins - 1, Math.floor(r * binScale))]++;
    green[Math.min(safeBins - 1, Math.floor(g * binScale))]++;
    blue[Math.min(safeBins - 1, Math.floor(b * binScale))]++;
    luma[Math.min(safeBins - 1, Math.floor(y * binScale))]++;

    if (r >= 253 || g >= 253 || b >= 253) clippedHighlights++;
    if (r <= 2 && g <= 2 && b <= 2) clippedShadows++;
  }

  return {
    bins: safeBins,
    luma,
    red,
    green,
    blue,
    pixelCount,
    clippedHighlightsPct: Number(((clippedHighlights / pixelCount) * 100).toFixed(2)),
    clippedShadowsPct: Number(((clippedShadows / pixelCount) * 100).toFixed(2)),
  };
}

/**
 * Computes changed fields and a concise PT-BR summary between two RAW adjustment states.
 */
export function diffAdjustments(
  a: RawAdjustments,
  b: RawAdjustments
): AdjustmentDiff {
  const keys = Object.keys(DEFAULT_RAW_ADJUSTMENTS) as (keyof RawAdjustments)[];
  const changedKeys: (keyof RawAdjustments)[] = [];
  const deltas: Partial<Record<keyof RawAdjustments, AdjustmentDelta>> = {};

  for (const key of keys) {
    const valA = a[key];
    const valB = b[key];
    const isSame =
      typeof valA === 'number' && typeof valB === 'number'
        ? Math.abs(valA - valB) < 1e-6
        : valA === valB;

    if (!isSame) {
      changedKeys.push(key);
      deltas[key] = { from: valA, to: valB };
    }
  }

  if (changedKeys.length === 0) {
    return {
      changedCount: 0,
      changedKeys: [],
      summary: 'Sem alterações',
      deltas: {},
    };
  }

  const formatPart = (key: keyof RawAdjustments): string => {
    const val = b[key];
    if (key === 'monochrome') return val ? 'P&B ativado' : 'Cor ativada';
    if (key === 'bwFilter') return `Filtro P&B ${String(val)}`;
    if (key === 'grainSize') return `Grão ${String(val)}`;
    const label = SLIDER_LABEL_BY_KEY[key] ?? String(key);
    if (key === 'exposureEv' && typeof val === 'number') {
      const sign = val > 0 ? '+' : '';
      return `${label} ${sign}${val.toFixed(1)} EV`;
    }
    if (typeof val === 'number') {
      const sign = val > 0 ? '+' : '';
      return `${label} ${sign}${val}`;
    }
    return `${label}: ${String(val)}`;
  };

  const previewParts = changedKeys.slice(0, 4).map(formatPart);
  const extraCount = changedKeys.length - previewParts.length;
  const summary =
    extraCount > 0
      ? `${previewParts.join(' · ')} (+${extraCount})`
      : previewParts.join(' · ');

  return {
    changedCount: changedKeys.length,
    changedKeys,
    summary,
    deltas,
  };
}

/**
 * Derives 4 representative hex palette swatches by developing canonical shadow/mid/color/highlight patches.
 */
export function computeRecipeSwatches(
  adjustments: RawAdjustments
): [string, string, string, string] {
  // 4 canonical reference patches (deep shadow, foliage/teal mid, warm terracotta/skin, bright sky/highlight)
  const sampleRgba = new Uint8ClampedArray([
    26, 30, 38, 255,
    46, 106, 98, 255,
    188, 128, 86, 255,
    236, 232, 224, 255,
  ]);

  // Disable spatial grain/vignette when sampling single-pixel reference swatches so palette stays clean
  const swatchAdj: RawAdjustments = {
    ...clampRawAdjustments(adjustments),
    grainAmount: 0,
    vignette: 0,
    clarity: 0,
    chromaticAberration: 0,
  };

  const developed = applyRawPixelPipeline(sampleRgba, 4, 1, swatchAdj);
  return [
    rgbToHex(developed[0], developed[1], developed[2]),
    rgbToHex(developed[4], developed[5], developed[6]),
    rgbToHex(developed[8], developed[9], developed[10]),
    rgbToHex(developed[12], developed[13], developed[14]),
  ];
}

function slugifyName(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'receita';
}

function deriveShortCode(name: string, slot?: RecipeSlot): string {
  if (slot) return slot;
  const words = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return 'CUST';
  if (words.length === 1) return words[0].slice(0, 5).toUpperCase();
  return words
    .map((w) => w[0])
    .join('')
    .slice(0, 5)
    .toUpperCase();
}

function sanitizeCameraOverrides(
  overrides?: CameraOverrides
): CameraOverrides | undefined {
  if (!overrides || typeof overrides !== 'object') return undefined;
  const cleaned: CameraOverrides = {};

  if (
    typeof overrides.evCompensation === 'number' &&
    Number.isFinite(overrides.evCompensation)
  ) {
    cleaned.evCompensation = Math.round(clamp(overrides.evCompensation, -3, 3) * 10) / 10;
  }

  if (overrides.whiteBalanceKelvin === 'auto') {
    cleaned.whiteBalanceKelvin = 'auto';
  } else if (
    typeof overrides.whiteBalanceKelvin === 'number' &&
    Number.isFinite(overrides.whiteBalanceKelvin)
  ) {
    cleaned.whiteBalanceKelvin = Math.round(
      clamp(overrides.whiteBalanceKelvin, 2000, 10000)
    );
  }

  if (
    overrides.captureFormat === 'jpeg' ||
    overrides.captureFormat === 'raw+jpeg' ||
    overrides.captureFormat === 'heif'
  ) {
    cleaned.captureFormat = overrides.captureFormat;
  }

  if (
    overrides.aspectRatio === '4:3' ||
    overrides.aspectRatio === '3:2' ||
    overrides.aspectRatio === '16:9' ||
    overrides.aspectRatio === '65:24'
  ) {
    cleaned.aspectRatio = overrides.aspectRatio;
  }

  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

/**
 * Validates and builds a serializable custom Obtura FilmRecipe with derived swatches and optional C1–C3/U1–U3 slot.
 */
export function createCustomRecipe(input: CreateCustomRecipeInput): FilmRecipe {
  const name = (input.name ?? '').trim();
  if (!name) {
    throw new Error('Nome da receita é obrigatório.');
  }

  const adjustments = clampRawAdjustments(
    input.adjustments ?? {},
    input.baseAdjustments ?? DEFAULT_RAW_ADJUSTMENTS
  );

  const slot = input.slot && VALID_SLOTS.has(input.slot) ? input.slot : undefined;
  const category: RecipeCategory =
    input.category && VALID_CATEGORIES.has(input.category)
      ? input.category
      : 'custom';

  const shortCode = (input.shortCode?.trim() || deriveShortCode(name, slot))
    .toUpperCase()
    .slice(0, 6);

  const slug = slugifyName(name);
  const id = input.id?.trim() || `custom-${slug}`;

  const swatches: [string, string, string, string] =
    Array.isArray(input.swatches) &&
    input.swatches.length === 4 &&
    input.swatches.every((s) => typeof s === 'string' && s.trim().length > 0)
      ? [
          input.swatches[0].trim(),
          input.swatches[1].trim(),
          input.swatches[2].trim(),
          input.swatches[3].trim(),
        ]
      : computeRecipeSwatches(adjustments);

  const cameraOverrides = sanitizeCameraOverrides(input.cameraOverrides);
  const createdAt = input.createdAt ?? new Date().toISOString();

  const recipe: FilmRecipe = {
    id,
    name,
    shortCode,
    inspiredBy: input.inspiredBy?.trim() || 'Receita Autoral Obtura',
    category,
    description:
      input.description?.trim() ||
      'Receita personalizada de revelação RAW criada no Estúdio Obtura.',
    bestFor:
      input.bestFor?.trim() || 'Uso geral em fotografia de rua, viagem e estúdio',
    isBuiltIn: false,
    swatches,
    adjustments,
    createdAt,
  };

  if (slot) recipe.slot = slot;
  if (cameraOverrides) recipe.cameraOverrides = cameraOverrides;

  return recipe;
}

/**
 * Serializes an Obtura FilmRecipe to clean, versioned JSON for sharing/backup.
 */
export function exportRecipeJson(recipe: FilmRecipe): string {
  const envelope: RecipeExportEnvelope = {
    schema: 'org.selfstream.obtura.recipe',
    version: 1,
    recipe: {
      ...recipe,
      adjustments: clampRawAdjustments(recipe.adjustments),
    },
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * Parses and validates an exported Obtura FilmRecipe JSON string (envelope or bare recipe object).
 */
export function importRecipeJson(rawJson: string): FilmRecipe {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('JSON de receita inválido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Formato de receita inválido.');
  }

  const candidateRecord = parsed as Record<string, unknown>;
  let recipeObj: Record<string, unknown>;

  if (
    candidateRecord.schema === 'org.selfstream.obtura.recipe' &&
    candidateRecord.recipe &&
    typeof candidateRecord.recipe === 'object'
  ) {
    recipeObj = candidateRecord.recipe as Record<string, unknown>;
  } else {
    recipeObj = candidateRecord;
  }

  if (typeof recipeObj.name !== 'string' || !recipeObj.name.trim()) {
    throw new Error('Receita importada precisa conter um campo "name" válido.');
  }
  if (!recipeObj.adjustments || typeof recipeObj.adjustments !== 'object') {
    throw new Error(
      'Receita importada precisa conter um objeto "adjustments" válido.'
    );
  }

  return createCustomRecipe({
    id: typeof recipeObj.id === 'string' ? recipeObj.id : undefined,
    name: recipeObj.name,
    shortCode:
      typeof recipeObj.shortCode === 'string' ? recipeObj.shortCode : undefined,
    inspiredBy:
      typeof recipeObj.inspiredBy === 'string'
        ? recipeObj.inspiredBy
        : undefined,
    category:
      typeof recipeObj.category === 'string'
        ? (recipeObj.category as RecipeCategory)
        : undefined,
    description:
      typeof recipeObj.description === 'string'
        ? recipeObj.description
        : undefined,
    bestFor:
      typeof recipeObj.bestFor === 'string' ? recipeObj.bestFor : undefined,
    slot:
      typeof recipeObj.slot === 'string'
        ? (recipeObj.slot as RecipeSlot)
        : undefined,
    swatches: Array.isArray(recipeObj.swatches)
      ? (recipeObj.swatches as [string, string, string, string])
      : undefined,
    adjustments: recipeObj.adjustments as Partial<RawAdjustments>,
    cameraOverrides:
      recipeObj.cameraOverrides && typeof recipeObj.cameraOverrides === 'object'
        ? (recipeObj.cameraOverrides as CameraOverrides)
        : undefined,
    createdAt:
      typeof recipeObj.createdAt === 'string' ? recipeObj.createdAt : undefined,
  });
}
