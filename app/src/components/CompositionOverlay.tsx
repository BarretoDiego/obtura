import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import type { AspectRatio, CompositionGuide } from '../camera/presets';
import { COLORS, TABULAR_NUMS } from '../theme/tokens';
import { CompositionGuideOverlay } from './CompositionGuideOverlay';

interface CompositionOverlayProps {
  guide: CompositionGuide;
  aspectRatio: AspectRatio;
  showLevel: boolean;
  rollDeg: number;
  pitchDeg: number;
  showZebra: boolean;
  highlightClippingPct: number;
  showPeaking: boolean;
  focusSharpnessScore: number;
}

export const CompositionOverlay: React.FC<CompositionOverlayProps> = ({
  guide,
  aspectRatio,
  showLevel,
  rollDeg,
  pitchDeg,
  showZebra,
  highlightClippingPct,
  showPeaking,
  focusSharpnessScore,
}) => {
  const isLevelLocked = Math.abs(rollDeg) <= 1.0 && Math.abs(pitchDeg) <= 2.5;
  const zebraActive = showZebra && highlightClippingPct > 2.0;
  const peakingStrong = showPeaking && focusSharpnessScore >= 72;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {aspectRatio === '65:24' && (
        <>
          <View style={[styles.xpanMask, styles.xpanTop]}>
            <Text style={styles.xpanLabel}>XPAN 65:24 · ANAMÓRFICO</Text>
          </View>
          <View style={[styles.xpanMask, styles.xpanBottom]} />
        </>
      )}

      <CompositionGuideOverlay guide={guide} />

      {zebraActive && (
        <View
          style={[
            styles.zebraPatch,
            Platform.OS === 'web'
              ? ({
                  opacity: Math.min(0.75, 0.2 + highlightClippingPct / 28),
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, rgba(229,72,77,0.68) 0px, rgba(229,72,77,0.68) 4px, transparent 4px, transparent 10px)',
                } as unknown as Record<string, unknown>)
              : { backgroundColor: 'rgba(229, 72, 77, 0.2)' },
          ]}
        >
          <Text style={styles.zebraBadge}>ZEBRA 95% · {highlightClippingPct.toFixed(1)}%</Text>
        </View>
      )}

      {showPeaking && (
        <View
          style={[
            styles.peakingFrame,
            {
              borderColor: peakingStrong
                ? 'rgba(56, 189, 248, 0.55)'
                : 'rgba(245, 166, 35, 0.26)',
            },
          ]}
        >
          <View style={styles.peakingTag}>
            <View
              style={[
                styles.peakingDot,
                { backgroundColor: peakingStrong ? COLORS.cyan : COLORS.amber },
              ]}
            />
            <Text style={styles.peakingText}>
              PEAKING {focusSharpnessScore}% {peakingStrong ? '· CRAVADO' : '· AJUSTAR'}
            </Text>
          </View>
        </View>
      )}

      {showLevel && (
        <View style={styles.levelWrap}>
          <View style={styles.levelWingLeft} />
          <View
            style={[
              styles.levelBar,
              {
                borderColor: isLevelLocked ? COLORS.emerald : COLORS.amber,
                backgroundColor: isLevelLocked ? COLORS.emerald : COLORS.amber,
                transform: [{ rotate: `${Math.max(-18, Math.min(18, rollDeg))}deg` }],
              },
            ]}
          />
          <View style={styles.levelWingRight} />
          <View style={styles.levelReadout}>
            <Text
              style={[
                styles.levelText,
                { color: isLevelLocked ? COLORS.emerald : COLORS.amber },
              ]}
            >
              {rollDeg >= 0 ? `+${rollDeg.toFixed(1)}°` : `${rollDeg.toFixed(1)}°`}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  xpanMask: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: '22%',
    backgroundColor: 'rgba(5, 6, 8, 0.92)',
    zIndex: 4,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 6,
  },
  xpanTop: {
    top: 0,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(245,166,35,0.35)',
  },
  xpanBottom: {
    bottom: 0,
    borderTopWidth: 1,
    borderTopColor: 'rgba(245,166,35,0.35)',
  },
  xpanLabel: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.6,
    ...TABULAR_NUMS,
  },
  zebraPatch: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 132,
    height: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(229, 72, 77, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zebraBadge: {
    backgroundColor: 'rgba(9, 10, 12, 0.82)',
    color: COLORS.crimson,
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    ...TABULAR_NUMS,
  },
  peakingFrame: {
    position: 'absolute',
    left: '16%',
    right: '16%',
    top: '26%',
    bottom: '26%',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    alignItems: 'flex-start',
    justifyContent: 'flex-end',
    padding: 6,
  },
  peakingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.hudGlassStrong,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  peakingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  peakingText: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  levelWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    marginTop: -12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  levelWingLeft: {
    width: 20,
    height: 1,
    backgroundColor: COLORS.borderStrong,
  },
  levelWingRight: {
    width: 20,
    height: 1,
    backgroundColor: COLORS.borderStrong,
  },
  levelBar: {
    width: 72,
    height: 2,
    borderRadius: 2,
  },
  levelReadout: {
    position: 'absolute',
    top: 8,
    backgroundColor: COLORS.hudGlassStrong,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  levelText: {
    fontSize: 9,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
});
