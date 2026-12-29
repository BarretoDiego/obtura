import type { FilmRecipe, RecipeCategory } from './types.ts';

export type RecipeFilter = 'featured' | RecipeCategory | 'all';

export const RECIPE_FILTERS: readonly { id: RecipeFilter; label: string }[] = [
  { id: 'featured', label: 'Destaques' },
  { id: 'portrait', label: 'Retrato' },
  { id: 'street', label: 'Rua' },
  { id: 'landscape', label: 'Paisagem' },
  { id: 'night', label: 'Baixa luz' },
  { id: 'bw', label: 'P&B' },
  { id: 'texture', label: 'Texturas' },
  { id: 'custom', label: 'Minhas' },
  { id: 'all', label: 'Todas' },
];

const featuredIds = [
  'raw-neutral',
  'ricoh-gr-positive',
  'fuji-pro-400h',
  'kodak-ektar-100',
  'kodak-vision3-500t',
  'ilford-hp5-push',
  'texture-grain-35',
];

export function recipesForFilter(
  recipes: readonly FilmRecipe[],
  filter: RecipeFilter,
  selectedId: string,
): readonly FilmRecipe[] {
  if (filter === 'all') return recipes;
  if (filter === 'custom') return recipes.filter((recipe) => !recipe.isBuiltIn);
  if (filter !== 'featured') return recipes.filter((recipe) => recipe.category === filter);

  const visibleIds = featuredIds.includes(selectedId)
    ? featuredIds
    : [selectedId, ...featuredIds];
  return visibleIds.flatMap((id) => {
    const recipe = recipes.find((item) => item.id === id);
    return recipe ? [recipe] : [];
  });
}
