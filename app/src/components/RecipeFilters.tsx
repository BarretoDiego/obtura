import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { RECIPE_FILTERS, type RecipeFilter } from '../raw/recipeLibrary';
import { COLORS, RADIUS } from '../theme/tokens';

export function RecipeFilters({
  value,
  onChange,
}: {
  value: RecipeFilter;
  onChange: (filter: RecipeFilter) => void;
}) {
  return (
    <ScrollView
      horizontal
      accessibilityLabel="Categorias de receitas"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {RECIPE_FILTERS.map(({ id, label }) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityState={{ selected: id === value }}
          onPress={() => onChange(id)}
          style={[styles.chip, id === value && styles.selectedChip]}
        >
          <Text style={[styles.label, id === value && styles.selectedLabel]}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 6, paddingVertical: 4 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
  },
  selectedChip: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.borderBrass,
  },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  selectedLabel: { color: COLORS.amber },
});
