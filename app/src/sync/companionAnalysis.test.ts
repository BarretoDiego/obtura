import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sanitizeSuggestedAdjustments } from './companionAnalysis.ts';

describe('Companion suggested RAW adjustments', () => {
  it('keeps only known numeric adjustments and ignores arbitrary fields', () => {
    const clean = sanitizeSuggestedAdjustments({
      exposureEv: -0.4,
      highlights: -25,
      shadows: '18',
      monochrome: true,
      grainSize: 'coarse',
      evil: 999,
      clarity: Number.NaN,
    });

    assert.deepEqual(clean, { exposureEv: -0.4, highlights: -25, shadows: 18 });
  });

  it('returns an empty patch for malformed payloads', () => {
    assert.deepEqual(sanitizeSuggestedAdjustments(null), {});
    assert.deepEqual(sanitizeSuggestedAdjustments([]), {});
    assert.deepEqual(sanitizeSuggestedAdjustments('exposureEv=1'), {});
  });
});
