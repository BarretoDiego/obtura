import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import type { AspectRatio, CompositionGuide } from '../camera/presets';
import { COLORS, TABULAR_NUMS } from '../theme/tokens';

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
      {/* XPan 65:24 Cinema Mask */}
      {aspectRatio === '65:24' && (
        <>
          <View style={[styles.xpanMask, styles.xpanTop]}>
            <Text style={styles.xpanLabel}>XPAN 65:24 · ANAMÓRFICO</Text>
          </View>
          <View style={[styles.xpanMask, styles.xpanBottom]} />
        </>
      )}

      {/* Optical Composition Guides */}
      {guide !== 'none' && Platform.OS === 'web' && (
        <View style={StyleSheet.absoluteFill}>
          {React.createElement(
            'svg',
            {
              width: '100%',
              height: '100%',
              viewBox: '0 0 300 200',
              preserveAspectRatio: 'none',
              style: { display: 'block', width: '100%', height: '100%' },
            },
            guide === 'thirds' &&
              React.createElement(
                'g',
                { stroke: 'rgba(255,255,255,0.28)', strokeWidth: 0.75 },
                React.createElement('line', { x1: 100, y1: 0, x2: 100, y2: 200 }),
                React.createElement('line', { x1: 200, y1: 0, x2: 200, y2: 200 }),
                React.createElement('line', { x1: 0, y1: 66.6, x2: 300, y2: 66.6 }),
                React.createElement('line', { x1: 0, y1: 133.3, x2: 300, y2: 133.3 }),
                // Power intersection brass micro-crosses
                ...[
                  [100, 66.6],
                  [200, 66.6],
                  [100, 133.3],
                  [200, 133.3],
                ].map(([cx, cy], idx) =>
                  React.createElement('circle', {
                    key: idx,
                    cx,
                    cy,
                    r: 2.2,
                    fill: 'rgba(245, 166, 35, 0.55)',
                    stroke: 'none',
                  }),
                ),
              ),
            guide === 'golden-spiral' &&
              React.createElement(
                'g',
                { fill: 'none', stroke: 'rgba(245, 166, 35, 0.48)', strokeWidth: 0.9 },
                // Phi grid divisions
                React.createElement('line', {
                  x1: 185.4,
                  y1: 0,
                  x2: 185.4,
                  y2: 200,
                  stroke: 'rgba(255,255,255,0.20)',
                }),
                React.createElement('line', {
                  x1: 185.4,
                  y1: 123.6,
                  x2: 300,
                  y2: 123.6,
                  stroke: 'rgba(255,255,255,0.20)',
                }),
                React.createElement('line', {
                  x1: 229.2,
                  y1: 123.6,
                  x2: 229.2,
                  y2: 200,
                  stroke: 'rgba(255,255,255,0.18)',
                }),
                // Fibonacci Golden Spiral curve
                React.createElement('path', {
                  d: 'M 0 200 A 185.4 200 0 0 1 185.4 0 A 114.6 123.6 0 0 1 300 123.6 A 70.8 76.4 0 0 1 229.2 200 A 43.8 47.2 0 0 1 185.4 152.8 A 27 29.2 0 0 1 212.4 123.6',
                  strokeWidth: 1.2,
                }),
              ),
            guide === 'dynamic-symmetry' &&
              React.createElement(
                'g',
                { stroke: 'rgba(245, 166, 35, 0.36)', strokeWidth: 0.8 },
                React.createElement('line', { x1: 0, y1: 0, x2: 300, y2: 200 }),
                React.createElement('line', { x1: 300, y1: 0, x2: 0, y2: 200 }),
                React.createElement('line', { x1: 0, y1: 200, x2: 133.3, y2: 0 }),
                React.createElement('line', { x1: 300, y1: 0, x2: 166.7, y2: 200 }),
                React.createElement('line', { x1: 0, y1: 0, x2: 133.3, y2: 200 }),
                React.createElement('line', { x1: 300, y1: 200, x2: 166.7, y2: 0 }),
              ),
            guide === 'center' &&
              React.createElement(
                'g',
                { stroke: 'rgba(255,255,255,0.4)', strokeWidth: 0.9, fill: 'none' },
                React.createElement('circle', { cx: 150, cy: 100, r: 22 }),
                React.createElement('line', { x1: 120, y1: 100, x2: 142, y2: 100 }),
                React.createElement('line', { x1: 158, y1: 100, x2: 180, y2: 100 }),
                React.createElement('line', { x1: 150, y1: 72, x2: 150, y2: 92 }),
                React.createElement('line', { x1: 150, y1: 108, x2: 150, y2: 128 }),
              ),
          )}
        </View>
      )}

      {/* Native fallback for Rule of Thirds */}
      {guide === 'thirds' && Platform.OS !== 'web' && (
        <View style={StyleSheet.absoluteFill}>
          <View style={[styles.nativeLineV, { left: '33.3%' }]} />
          <View style={[styles.nativeLineV, { left: '66.6%' }]} />
          <View style={[styles.nativeLineH, { top: '33.3%' }]} />
          <View style={[styles.nativeLineH, { top: '66.6%' }]} />
        </View>
      )}

      {/* Zebra Highlight Clipping Hatch Overlay */}
      {zebraActive && Platform.OS === 'web' && (
        <View
          style={[
            styles.zebraPatch,
            {
              opacity: Math.min(0.75, 0.2 + highlightClippingPct / 28),
              backgroundImage:
                'repeating-linear-gradient(-45deg, rgba(229,72,77,0.68) 0px, rgba(229,72,77,0.68) 4px, transparent 4px, transparent 10px)',
            } as unknown as Record<string, unknown>,
          ]}
        >
          <Text style={styles.zebraBadge}>ZEBRA 95% · {highlightClippingPct.toFixed(1)}%</Text>
        </View>
      )}

      {/* Focus Peaking Edge Highlight Indicator */}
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
              PEAKING {focusSharpnessScore}% {peakingStrong ? '· CRAVADO' : '· AJUSTAR MF'}
            </Text>
          </View>
        </View>
      )}

      {/* Dual-Axis Electronic Level */}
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
  nativeLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.24)',
  },
  nativeLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.24)',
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
    backgroundColor: 'rgba(9,10,12,0.85)',
    color: COLORS.crimson,
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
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
    backgroundColor: 'rgba(9,10,12,0.72)',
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
    letterSpacing: 0.6,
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
    height: 1.5,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  levelWingRight: {
    width: 20,
    height: 1.5,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  levelBar: {
    width: 72,
    height: 2,
    borderRadius: 2,
  },
  levelReadout: {
    position: 'absolute',
    top: 8,
    backgroundColor: 'rgba(9,10,12,0.72)',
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
