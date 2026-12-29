import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import type { CompositionGuide } from '../camera/presets';
import { buildSpotVisualGuide } from '../learning/spotGuides';
import type { PhotoSpot } from '../learning/spotsAtlas';
import { getSceneImage } from '../theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';
import { CompositionGuideOverlay } from './CompositionGuideOverlay';

const GUIDE_LABELS: Record<CompositionGuide, string> = {
  thirds: 'Terços',
  'golden-spiral': 'Espiral áurea',
  'dynamic-symmetry': 'Simetria dinâmica',
  center: 'Centro',
  none: 'Livre',
};

type Props = {
  spot: PhotoSpot;
};

/**
 * Visual field guide for an Atlas spot: reference scene with a live
 * composition overlay, what to focus on, angles to try, light and checklist.
 */
export const SpotGuidePanel: React.FC<Props> = ({ spot }) => {
  const guide = buildSpotVisualGuide(spot);

  return (
    <View style={styles.root}>
      <View style={styles.refFrame}>
        <Image
          source={getSceneImage(spot.sceneId)}
          resizeMode="cover"
          accessible
          accessibilityLabel={`Referência visual para ${spot.name}`}
          style={styles.refImage}
        />
        <CompositionGuideOverlay guide={spot.recommendedGuide} />
        <View style={styles.refTag}>
          <Text style={styles.refTagText}>
            REFERÊNCIA · {GUIDE_LABELS[spot.recommendedGuide] ?? spot.recommendedGuide}
          </Text>
        </View>
      </View>
      <Text style={styles.refNote}>{guide.visualReferenceNote}</Text>

      <View style={styles.block}>
        <Text style={styles.blockLabel}>O QUE FOCAR</Text>
        <Text style={styles.bodyText}>{guide.focusCue}</Text>
      </View>

      <View style={styles.block}>
        <Text style={styles.blockLabel}>PONTOS DE ATENÇÃO</Text>
        {guide.attentionPoints.map((point, index) => (
          <View key={index} style={styles.bulletRow}>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.bulletText}>{point}</Text>
          </View>
        ))}
      </View>

      <View style={styles.block}>
        <Text style={styles.blockLabel}>ÂNGULOS PARA TENTAR</Text>
        {guide.angles.map((angle, index) => (
          <View key={index} style={styles.angleRow}>
            <View style={styles.angleNum}>
              <Text style={styles.angleNumText}>{index + 1}</Text>
            </View>
            <View style={styles.angleText}>
              <Text style={styles.angleTitle}>
                {angle.label}
                <Text style={styles.angleLens}> · {angle.lens}</Text>
              </Text>
              <Text style={styles.angleInstruction}>{angle.instruction}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.block}>
        <Text style={styles.blockLabel}>LUZ</Text>
        <Text style={styles.bodyText}>{guide.lightCue}</Text>
      </View>

      <View style={styles.block}>
        <Text style={styles.blockLabel}>ANTES DE DISPARAR</Text>
        {guide.compositionChecklist.map((item, index) => (
          <View key={index} style={styles.bulletRow}>
            <Text style={styles.checkMark}>✓</Text>
            <Text style={styles.bulletText}>{item}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: 12,
  },
  refFrame: {
    height: 190,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: '#050608',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  refImage: {
    width: '100%',
    height: '100%',
  },
  refTag: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    backgroundColor: COLORS.hudGlassStrong,
    borderRadius: RADIUS.xs,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  refTagText: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  refNote: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 15,
    marginTop: -4,
  },
  block: {
    gap: 6,
  },
  blockLabel: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    ...TABULAR_NUMS,
  },
  bodyText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: 7,
    alignItems: 'flex-start',
  },
  bulletDot: {
    color: COLORS.amber,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '800',
  },
  checkMark: {
    color: COLORS.emerald,
    fontSize: 11,
    lineHeight: 18,
    fontWeight: '800',
  },
  bulletText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  angleRow: {
    flexDirection: 'row',
    gap: 9,
    alignItems: 'flex-start',
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 9,
  },
  angleNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.amberSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  angleNumText: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  angleText: {
    flex: 1,
    gap: 3,
  },
  angleTitle: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  angleLens: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    ...TABULAR_NUMS,
  },
  angleInstruction: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
});
