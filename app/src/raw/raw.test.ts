import { recipesForFilter } from './recipeLibrary.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ADJUSTMENT_GROUPS,
  ADJUSTMENT_LIMITS,
  DEFAULT_RAW_ADJUSTMENTS,
  FAMOUS_FILM_RECIPES,
  getBuiltInRecipeById,
} from './recipes.ts';
import {
  applyRawPixelPipeline,
  buildCssFilterPreview,
  clampRawAdjustments,
  computeHistogramFromRgba,
  createCustomRecipe,
  diffAdjustments,
  exportRecipeJson,
  importRecipeJson,
} from './processor.ts';
import type { NumericAdjustmentKey, RawAdjustments } from './types.ts';

function makeSolidImage(
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  a = 255
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = a;
  }
  return buf;
}

describe('FAMOUS_FILM_RECIPES & metadata', () => {
  it('contains 35 built-in recipes with valid ranges and distinct short codes', () => {
    assert.equal(FAMOUS_FILM_RECIPES.length, 35);

    const ids = new Set<string>();
    const shortCodes = new Set<string>();
    const numericKeys = Object.keys(ADJUSTMENT_LIMITS) as NumericAdjustmentKey[];

    for (const recipe of FAMOUS_FILM_RECIPES) {
      assert.equal(recipe.isBuiltIn, true);
      assert.ok(recipe.id.length > 0);
      assert.ok(recipe.name.length > 0);
      assert.ok(recipe.shortCode.length > 0);
      assert.ok(recipe.description.length > 10);
      assert.ok(recipe.bestFor.length > 5);
      assert.equal(recipe.swatches.length, 4);

      assert.equal(ids.has(recipe.id), false, `Duplicate id: ${recipe.id}`);
      assert.equal(
        shortCodes.has(recipe.shortCode),
        false,
        `Duplicate shortCode: ${recipe.shortCode}`
      );
      ids.add(recipe.id);
      shortCodes.add(recipe.shortCode);

      for (const key of numericKeys) {
        const val = recipe.adjustments[key];
        const { min, max } = ADJUSTMENT_LIMITS[key];
        assert.ok(
          val >= min && val <= max,
          `Recipe ${recipe.id} field ${key}=${val} out of [${min}, ${max}]`
        );
      }
    }

    // Verify iconic presets match required characteristics
    const cinestill = getBuiltInRecipeById('cinestill-800t');
    assert.ok(cinestill);
    assert.equal(cinestill.shortCode, 'C800T');
    assert.equal(cinestill.adjustments.halation, 78);
    assert.equal(cinestill.adjustments.bloom, 45);
    assert.equal(cinestill.adjustments.grainSize, 'medium');

    const classicChrome = getBuiltInRecipeById('fuji-classic-chrome');
    assert.ok(classicChrome);
    assert.equal(classicChrome.adjustments.colorChrome, 68);

    const velvia = getBuiltInRecipeById('fuji-velvia-50');
    assert.ok(velvia);
    assert.equal(velvia.adjustments.colorChrome, 55);
  });

  it('ADJUSTMENT_GROUPS covers all 24 numeric sliders with PT-BR educational hints', () => {
    const groupIds = ADJUSTMENT_GROUPS.map((g) => g.id);
    assert.deepEqual(groupIds, ['tone', 'color', 'split', 'texture']);

    const allSliders = ADJUSTMENT_GROUPS.flatMap((g) => g.sliders);
    const limitKeys = Object.keys(ADJUSTMENT_LIMITS);
    assert.equal(allSliders.length, limitKeys.length);

    for (const slider of allSliders) {
      assert.ok(slider.label.length > 0);
      assert.ok(slider.hint.length > 15);
      assert.equal(slider.min, ADJUSTMENT_LIMITS[slider.key].min);
      assert.equal(slider.max, ADJUSTMENT_LIMITS[slider.key].max);
    }
  });
});

describe('applyRawPixelPipeline', () => {
  it('returns identical pixels when using DEFAULT_RAW_ADJUSTMENTS', () => {
    const src = new Uint8ClampedArray([
      12, 45, 98, 255,
      128, 128, 128, 200,
      240, 180, 60, 255,
      0, 255, 10, 128,
    ]);
    const out = applyRawPixelPipeline(src, 2, 2, DEFAULT_RAW_ADJUSTMENTS);
    assert.deepEqual(Array.from(out), Array.from(src));
  });

  it('brightens midtone pixels when exposureEv is positive and darkens when negative', () => {
    const mid = makeSolidImage(4, 4, 110, 110, 110);
    const brighter = applyRawPixelPipeline(mid, 4, 4, {
      ...DEFAULT_RAW_ADJUSTMENTS,
      exposureEv: 1.0,
    });
    const darker = applyRawPixelPipeline(mid, 4, 4, {
      ...DEFAULT_RAW_ADJUSTMENTS,
      exposureEv: -1.0,
    });

    assert.ok(brighter[0] > 140, `Expected brightened pixel > 140, got ${brighter[0]}`);
    assert.ok(darker[0] < 85, `Expected darkened pixel < 85, got ${darker[0]}`);
    assert.equal(brighter[3], 255);
  });

  it('produces pure monochrome R === G === B for B&W recipes', () => {
    const colorful = new Uint8ClampedArray([
      220, 40, 30, 255,
      30, 180, 70, 255,
      35, 90, 230, 255,
      210, 190, 80, 255,
    ]);

    for (const id of ['ricoh-gr-hcbw', 'leica-m11-mono', 'kodak-trix-400']) {
      const recipe = getBuiltInRecipeById(id);
      assert.ok(recipe);
      const out = applyRawPixelPipeline(colorful, 2, 2, recipe.adjustments);
      for (let i = 0; i < out.length; i += 4) {
        assert.equal(out[i], out[i + 1], `${id}: R should equal G`);
        assert.equal(out[i + 1], out[i + 2], `${id}: G should equal B`);
      }
    }
  });

  it('red B&W optical filter darkens blue sky relative to red tones', () => {
    // Left pixel: blue sky (40, 100, 220). Right pixel: warm red (220, 60, 40).
    const src = new Uint8ClampedArray([
      40, 100, 220, 255,
      220, 60, 40, 255,
    ]);

    const neutralBw = applyRawPixelPipeline(src, 2, 1, {
      ...DEFAULT_RAW_ADJUSTMENTS,
      monochrome: true,
      bwFilter: 'none',
    });
    const redFilterBw = applyRawPixelPipeline(src, 2, 1, {
      ...DEFAULT_RAW_ADJUSTMENTS,
      monochrome: true,
      bwFilter: 'red',
    });

    const blueNeutral = neutralBw[0];
    const blueWithRed = redFilterBw[0];
    const redWithRed = redFilterBw[4];

    assert.ok(
      blueWithRed < blueNeutral,
      `Red filter should darken blue sky (${blueWithRed} < ${blueNeutral})`
    );
    assert.ok(
      redWithRed > blueWithRed + 50,
      `Red filter should render red much brighter than blue sky (${redWithRed} vs ${blueWithRed})`
    );
  });

  it('Color Chrome deepens saturated colors more than neutral gray', () => {
    const src = new Uint8ClampedArray([
      220, 30, 30, 255, // high chroma red
      130, 130, 130, 255, // neutral gray
    ]);
    const out = applyRawPixelPipeline(src, 2, 1, {
      ...DEFAULT_RAW_ADJUSTMENTS,
      colorChrome: 80,
    });

    assert.ok(out[0] < 210, `Expected saturated red to darken under Color Chrome, got ${out[0]}`);
    assert.equal(out[4], 130, 'Neutral gray should remain unaffected by Color Chrome');
  });

  it('CineStill halation boosts the red channel in dark pixels adjacent to bright highlights', () => {
    const w = 24;
    const h = 24;
    const img = makeSolidImage(w, h, 14, 14, 18);

    // Draw a bright neon light source in the center (10..13, 10..13)
    for (let y = 10; y <= 13; y++) {
      for (let x = 10; x <= 13; x++) {
        const idx = (y * w + x) * 4;
        img[idx] = 255;
        img[idx + 1] = 252;
        img[idx + 2] = 248;
      }
    }

    const out = applyRawPixelPipeline(img, w, h, {
      ...DEFAULT_RAW_ADJUSTMENTS,
      halation: 85,
    });

    // Check pixel just outside the neon core at (9, 11)
    const neighborIdx = (11 * w + 9) * 4;
    const r = out[neighborIdx];
    const g = out[neighborIdx + 1];
    const b = out[neighborIdx + 2];

    assert.ok(r > 40, `Expected strong red halation glow near highlight, got R=${r}`);
    assert.ok(
      r > g + 15 && r > b + 20,
      `Expected crimson-orange halation dominance (R=${r}, G=${g}, B=${b})`
    );
  });

  it('film grain adds deterministic non-zero luminance variance on a uniform surface', () => {
    const flat = makeSolidImage(20, 20, 128, 128, 128);
    const adj: RawAdjustments = {
      ...DEFAULT_RAW_ADJUSTMENTS,
      grainAmount: 60,
      grainSize: 'medium',
      grainRoughness: 55,
    };

    const run1 = applyRawPixelPipeline(flat, 20, 20, adj);
    const run2 = applyRawPixelPipeline(flat, 20, 20, adj);

    // Deterministic check
    assert.deepEqual(Array.from(run1), Array.from(run2));

    // Non-zero variance check
    let sum = 0;
    const vals: number[] = [];
    for (let i = 0; i < run1.length; i += 4) {
      vals.push(run1[i]);
      sum += run1[i];
    }
    const mean = sum / vals.length;
    const variance =
      vals.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / vals.length;

    assert.ok(variance > 8, `Expected non-zero film grain variance > 8, got ${variance}`);
  });

  it('negative optical vignette darkens corners relative to frame center', () => {
    const w = 32;
    const h = 32;
    const flat = makeSolidImage(w, h, 180, 180, 180);

    const out = applyRawPixelPipeline(flat, w, h, {
      ...DEFAULT_RAW_ADJUSTMENTS,
      vignette: -70,
    });

    const centerIdx = (16 * w + 16) * 4;
    const cornerIdx = 0; // (0, 0)

    assert.ok(
      out[centerIdx] > out[cornerIdx] + 45,
      `Expected center (${out[centerIdx]}) to be much brighter than corner (${out[cornerIdx]})`
    );
  });

  it('develops every built-in recipe into a distinct rendition of a color gradient', () => {
    const w = 32;
    const h = 32;
    const scene = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        scene[idx] = Math.round((x / (w - 1)) * 255);
        scene[idx + 1] = Math.round((y / (h - 1)) * 255);
        scene[idx + 2] = Math.round(((w - 1 - x) / (w - 1)) * 255);
        scene[idx + 3] = 255;
      }
    }

    const renditions = new Set<string>();
    for (const recipe of FAMOUS_FILM_RECIPES) {
      const out = applyRawPixelPipeline(scene, w, h, recipe.adjustments);
      assert.equal(out.length, scene.length);
      const hist = computeHistogramFromRgba(out, 64);
      assert.equal(hist.pixelCount, w * h);
      const preview = buildCssFilterPreview(recipe.adjustments);
      assert.ok(preview.filterString.length > 0);
      const signature = Buffer.from(out).toString('base64');
      assert.ok(!renditions.has(signature), `${recipe.id} did not produce a distinct rendition`);
      renditions.add(signature);
    }
  });
});

describe('recipe library filters', () => {
  it('keeps the active look within reach and exposes the full catalog by category', () => {
    const featured = recipesForFilter(FAMOUS_FILM_RECIPES, 'featured', 'reflx-800t');
    assert.equal(featured[0]?.id, 'reflx-800t');
    assert.equal(new Set(featured.map((recipe) => recipe.id)).size, featured.length);
    assert.equal(recipesForFilter(FAMOUS_FILM_RECIPES, 'all', '').length, 35);

    const textures = recipesForFilter(FAMOUS_FILM_RECIPES, 'texture', '');
    assert.deepEqual(textures.map((recipe) => recipe.id), [
      'optical-promist-quarter', 'optical-veloptics', 'texture-grain-35', 'texture-grain-push',
    ]);
    const custom = createCustomRecipe({ name: 'Minha lente', category: 'texture', adjustments: {} });
    assert.deepEqual(recipesForFilter([...FAMOUS_FILM_RECIPES, custom], 'custom', ''), [custom]);
  });

  it('renders distinct fine and pushed grain without making a color tint', () => {
    const flatPhoto = new Uint8ClampedArray(32 * 32 * 4).fill(128);
    const fairGrain = getBuiltInRecipeById('texture-grain-35')!;
    const pushedGrain = getBuiltInRecipeById('texture-grain-push')!;
    const render = (recipe: typeof fairGrain) => applyRawPixelPipeline(flatPhoto, 32, 32, recipe.adjustments);
    const fine = render(fairGrain);
    const coarse = render(pushedGrain);
    const fineReds = fine.filter((_, index) => index % 4 === 0);
    const coarseReds = coarse.filter((_, index) => index % 4 === 0);
    assert.ok(Math.max(...coarseReds) - Math.min(...coarseReds) > Math.max(...fineReds) - Math.min(...fineReds));
    for (let i = 0; i < coarse.length; i += 4) {
      assert.equal(coarse[i], coarse[i + 1]);
      assert.equal(coarse[i], coarse[i + 2]);
    }
  });
});

describe('Histogram, CSS Preview, Diff & Custom Recipe Studio', () => {
  it('computeHistogramFromRgba sums cleanly to total pixel count and tracks clipping', () => {
    const w = 8;
    const h = 8;
    const img = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      const v = i < 4 ? 0 : i >= 60 ? 255 : Math.floor((i / 64) * 255);
      img[idx] = v;
      img[idx + 1] = v;
      img[idx + 2] = v;
      img[idx + 3] = 255;
    }

    const hist = computeHistogramFromRgba(img, 64);
    assert.equal(hist.bins, 64);
    assert.equal(hist.pixelCount, 64);

    const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
    assert.equal(sum(hist.luma), 64);
    assert.equal(sum(hist.red), 64);
    assert.equal(sum(hist.green), 64);
    assert.equal(sum(hist.blue), 64);
    assert.ok(hist.clippedShadowsPct > 0);
    assert.ok(hist.clippedHighlightsPct > 0);
  });

  it('buildCssFilterPreview reflects recipe properties and stays neutral on defaults', () => {
    const neutral = buildCssFilterPreview(DEFAULT_RAW_ADJUSTMENTS);
    assert.equal(neutral.filterString, 'none');
    assert.equal(neutral.halationOpacity, 0);
    assert.equal(neutral.grainOpacity, 0);

    const cinestill = getBuiltInRecipeById('cinestill-800t')!;
    const preview = buildCssFilterPreview(cinestill.adjustments);
    assert.notEqual(preview.filterString, 'none');
    assert.ok(preview.halationOpacity > 0.5);
    assert.ok(preview.bloomOpacity > 0.25);
    assert.ok(preview.grainOpacity > 0.2);
    assert.equal(preview.grainScale, 1.5);
    assert.ok(preview.splitShadowRgba.startsWith('rgba('));
  });

  it('diffAdjustments counts changed fields and builds a readable summary', () => {
    const same = diffAdjustments(DEFAULT_RAW_ADJUSTMENTS, DEFAULT_RAW_ADJUSTMENTS);
    assert.equal(same.changedCount, 0);
    assert.equal(same.summary, 'Sem alterações');

    const edited: RawAdjustments = {
      ...DEFAULT_RAW_ADJUSTMENTS,
      exposureEv: 0.5,
      contrast: 22,
      halation: 78,
    };
    const diff = diffAdjustments(DEFAULT_RAW_ADJUSTMENTS, edited);
    assert.equal(diff.changedCount, 3);
    assert.deepEqual(diff.changedKeys, ['exposureEv', 'contrast', 'halation']);
    assert.ok(diff.summary.includes('Exposição +0.5 EV'));
    assert.ok(diff.summary.includes('Halation 800T +78'));
  });

  it('createCustomRecipe clamps values, derives swatches, and round-trips via JSON', () => {
    const custom = createCustomRecipe({
      name: 'Paulista Chuva Noturna',
      slot: 'C1',
      inspiredBy: 'CineStill 800T + Ricoh GR',
      bestFor: 'Ciclovia da Paulista sob garoa',
      adjustments: {
        exposureEv: 9.5, // should clamp to 3.0
        contrast: 32,
        tempShift: -30,
        halation: 140, // should clamp to 100
        bloom: 40,
        grainAmount: 35,
        grainSize: 'medium',
        vignette: -28,
      },
      cameraOverrides: {
        evCompensation: -0.3,
        whiteBalanceKelvin: 3400,
        captureFormat: 'raw+jpeg',
        aspectRatio: '16:9',
      },
    });

    assert.equal(custom.isBuiltIn, false);
    assert.equal(custom.slot, 'C1');
    assert.equal(custom.shortCode, 'C1');
    assert.equal(custom.adjustments.exposureEv, 3.0);
    assert.equal(custom.adjustments.halation, 100);
    assert.equal(custom.swatches.length, 4);
    for (const hex of custom.swatches) {
      assert.match(hex, /^#[0-9A-F]{6}$/);
    }

    const exported = exportRecipeJson(custom);
    const imported = importRecipeJson(exported);
    assert.deepEqual(imported, custom);

    assert.throws(() => importRecipeJson('not-json'), /JSON de receita inválido/);
    assert.throws(
      () => createCustomRecipe({ name: '   ', adjustments: {} }),
      /Nome da receita/
    );
    assert.deepEqual(clampRawAdjustments({}), DEFAULT_RAW_ADJUSTMENTS);
  });
});
