import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { COLORS, TABULAR_NUMS } from '../theme/tokens';

interface HistogramSvgProps {
  luma: number[];
  red?: number[];
  green?: number[];
  blue?: number[];
  width?: number;
  height?: number;
  clipHighlightsPct?: number;
  crushShadowsPct?: number;
  compact?: boolean;
}

function buildAreaPath(bins: number[], width: number, height: number): string {
  if (!bins || bins.length === 0) return '';
  const n = bins.length;
  const maxVal = Math.max(0.05, ...bins);
  const pts: string[] = [`M 0 ${height}`];
  for (let i = 0; i < n; i++) {
    const x = (i / Math.max(1, n - 1)) * width;
    const norm = Math.min(1, Math.max(0, bins[i] / maxVal));
    const y = height - norm * (height - 3);
    pts.push(`L ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  pts.push(`L ${width} ${height} Z`);
  return pts.join(' ');
}

function buildStrokePath(bins: number[], width: number, height: number): string {
  if (!bins || bins.length === 0) return '';
  const n = bins.length;
  const maxVal = Math.max(0.05, ...bins);
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = (i / Math.max(1, n - 1)) * width;
    const norm = Math.min(1, Math.max(0, bins[i] / maxVal));
    const y = height - norm * (height - 3);
    pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

export const HistogramSvg: React.FC<HistogramSvgProps> = ({
  luma,
  red,
  green,
  blue,
  width = 128,
  height = 42,
  clipHighlightsPct = 0,
  crushShadowsPct = 0,
  compact = false,
}) => {
  const highWarn = clipHighlightsPct > 4;
  const lowWarn = crushShadowsPct > 18;

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <View style={{ width, height, position: 'relative', overflow: 'hidden' }}>
        {Platform.OS === 'web' ? (
          React.createElement(
            'svg',
            {
              width,
              height,
              viewBox: `0 0 ${width} ${height}`,
              style: { display: 'block' },
            },
            // Subtle optical exposure stops gridlines (25%, 50%, 75%)
            React.createElement('line', {
              x1: width * 0.25,
              y1: 0,
              x2: width * 0.25,
              y2: height,
              stroke: 'rgba(255,255,255,0.08)',
              strokeWidth: 1,
            }),
            React.createElement('line', {
              x1: width * 0.5,
              y1: 0,
              x2: width * 0.5,
              y2: height,
              stroke: 'rgba(255,255,255,0.12)',
              strokeWidth: 1,
            }),
            React.createElement('line', {
              x1: width * 0.75,
              y1: 0,
              x2: width * 0.75,
              y2: height,
              stroke: 'rgba(255,255,255,0.08)',
              strokeWidth: 1,
            }),
            red &&
              React.createElement('path', {
                d: buildAreaPath(red, width, height),
                fill: 'rgba(229, 72, 77, 0.26)',
              }),
            green &&
              React.createElement('path', {
                d: buildAreaPath(green, width, height),
                fill: 'rgba(34, 197, 94, 0.22)',
              }),
            blue &&
              React.createElement('path', {
                d: buildAreaPath(blue, width, height),
                fill: 'rgba(56, 189, 248, 0.24)',
              }),
            React.createElement('path', {
              d: buildAreaPath(luma, width, height),
              fill: 'rgba(244, 245, 247, 0.20)',
            }),
            React.createElement('path', {
              d: buildStrokePath(luma, width, height),
              fill: 'none',
              stroke: 'rgba(244, 245, 247, 0.85)',
              strokeWidth: 1.25,
            }),
          )
        ) : (
          <View style={styles.nativeBars}>
            {luma.filter((_, idx) => idx % 2 === 0).map((val, idx) => (
              <View
                key={idx}
                style={[
                  styles.nativeBar,
                  { height: Math.max(2, Math.round(Math.min(1, val) * (height - 2))) },
                ]}
              />
            ))}
          </View>
        )}
      </View>

      {!compact && (
        <View style={styles.footer}>
          <Text style={[styles.metric, lowWarn && styles.metricCyan]}>
            S {crushShadowsPct.toFixed(1)}%
          </Text>
          <Text style={styles.metricTitle}>RGB+L</Text>
          <Text style={[styles.metric, highWarn && styles.metricCrimson]}>
            H {clipHighlightsPct.toFixed(1)}%
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.hudGlass,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    paddingHorizontal: 6,
    paddingTop: 5,
    paddingBottom: 4,
  },
  containerCompact: {
    paddingHorizontal: 4,
    paddingVertical: 3,
  },
  nativeBars: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 1,
  },
  nativeBar: {
    flex: 1,
    backgroundColor: 'rgba(244,245,247,0.72)',
    borderTopLeftRadius: 1,
    borderTopRightRadius: 1,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 3,
  },
  metricTitle: {
    color: COLORS.textMuted,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  metric: {
    color: COLORS.textSecondary,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
  metricCrimson: {
    color: COLORS.crimson,
    fontWeight: '700',
  },
  metricCyan: {
    color: COLORS.cyan,
    fontWeight: '700',
  },
});
