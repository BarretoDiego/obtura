import type { RawAdjustments } from '../raw/index.ts';

/**
 * Keys the Companion analysis endpoint may suggest. Restricting the patch to
 * known numeric adjustments prevents malformed or unexpected JSON from
 * corrupting the local RAW studio state.
 */
export const COMPANION_ADJUSTMENT_KEYS = [
  'exposureEv',
  'highlights',
  'shadows',
  'contrast',
  'tempShift',
  'tintShift',
  'vibrance',
  'saturation',
  'clarity',
  'grainAmount',
  'halation',
  'bloom',
  'vignette',
  'fadeBlacks',
] as const satisfies readonly (keyof RawAdjustments)[];

const ALLOWED = new Set<string>(COMPANION_ADJUSTMENT_KEYS);

export type CompanionSuggestedAdjustments = Partial<
  Pick<RawAdjustments, (typeof COMPANION_ADJUSTMENT_KEYS)[number]>
>;

export function sanitizeSuggestedAdjustments(input: unknown): CompanionSuggestedAdjustments {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const clean: Record<string, number> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!ALLOWED.has(key)) continue;
    const numeric = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(numeric)) continue;
    clean[key] = numeric;
  }
  return clean as CompanionSuggestedAdjustments;
}
