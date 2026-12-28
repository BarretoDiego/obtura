import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ManualCameraSettings } from '../camera/presets';
import type { CoachTip } from '../learning/index';
import { COLORS, RADIUS } from '../theme/tokens';

interface CoachBannerProps {
  tip: CoachTip | undefined;
  onApplyPatch: (patch: Partial<ManualCameraSettings>) => void;
}

export const CoachBanner: React.FC<CoachBannerProps> = ({ tip, onApplyPatch }) => {
  if (!tip) return null;

  const accent =
    tip.severity === 'warning'
      ? COLORS.crimson
      : tip.severity === 'ok'
        ? COLORS.emerald
        : COLORS.amber;

  return (
    <View style={[styles.banner, { borderColor: `${accent}55` }]}>
      <View style={[styles.indicator, { backgroundColor: accent }]} />
      <View style={styles.textCol}>
        <Text style={[styles.title, { color: accent }]} numberOfLines={1}>
          COACH · {tip.title}
        </Text>
        <Text style={styles.message} numberOfLines={2}>
          {tip.message}
        </Text>
      </View>
      {tip.suggestedPatch && (
        <Pressable
          onPress={() => onApplyPatch(tip.suggestedPatch!)}
          style={[styles.applyBtn, { backgroundColor: accent }]}
        >
          <Text style={styles.applyText}>{tip.actionLabel ?? 'Aplicar'}</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.hudGlassStrong,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  indicator: {
    width: 4,
    alignSelf: 'stretch',
    borderRadius: 2,
  },
  textCol: {
    flex: 1,
  },
  title: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 1,
  },
  message: {
    color: COLORS.textPrimary,
    fontSize: 11,
    lineHeight: 14,
  },
  applyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  applyText: {
    color: COLORS.textInverse,
    fontSize: 10,
    fontWeight: '800',
  },
});
