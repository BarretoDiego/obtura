import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import type { CompositionGuide } from '../camera/presets';
import { COLORS } from '../theme/tokens';

type Props = {
  guide: CompositionGuide;
};

/**
 * Didactic composition guide drawn over a reference scene. Works on Android
 * and Web thanks to react-native-svg.
 */
export const CompositionGuideOverlay: React.FC<Props> = ({ guide }) => {
  if (guide === 'none') return null;

  const lineColor = 'rgba(255,255,255,0.34)';
  const accent = COLORS.amber;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 300 200" preserveAspectRatio="none">
        {guide === 'thirds' && (
          <>
            <Line x1={100} y1={0} x2={100} y2={200} stroke={lineColor} strokeWidth={0.8} />
            <Line x1={200} y1={0} x2={200} y2={200} stroke={lineColor} strokeWidth={0.8} />
            <Line x1={0} y1={66.6} x2={300} y2={66.6} stroke={lineColor} strokeWidth={0.8} />
            <Line x1={0} y1={133.3} x2={300} y2={133.3} stroke={lineColor} strokeWidth={0.8} />
            {[
              [100, 66.6],
              [200, 66.6],
              [100, 133.3],
              [200, 133.3],
            ].map(([cx, cy], idx) => (
              <Circle key={idx} cx={cx} cy={cy} r={2.4} fill={accent} />
            ))}
            <Circle cx={200} cy={66.6} r={8} fill="none" stroke={accent} strokeWidth={1} />
          </>
        )}

        {guide === 'golden-spiral' && (
          <>
            <Line x1={185.4} y1={0} x2={185.4} y2={200} stroke={lineColor} strokeWidth={0.6} />
            <Line x1={185.4} y1={123.6} x2={300} y2={123.6} stroke={lineColor} strokeWidth={0.6} />
            <Line x1={229.2} y1={123.6} x2={229.2} y2={200} stroke={lineColor} strokeWidth={0.6} />
            <Path
              d="M 0 200 A 185.4 200 0 0 1 185.4 0 A 114.6 123.6 0 0 1 300 123.6 A 70.8 76.4 0 0 1 229.2 200 A 43.8 47.2 0 0 1 185.4 152.8 A 27 29.2 0 0 1 212.4 123.6"
              fill="none"
              stroke={accent}
              strokeWidth={1.3}
              opacity={0.85}
            />
            <Circle cx={212.4} cy={123.6} r={5} fill="none" stroke={accent} strokeWidth={1.1} />
          </>
        )}

        {guide === 'dynamic-symmetry' && (
          <>
            <Line x1={0} y1={0} x2={300} y2={200} stroke={accent} strokeWidth={0.86} opacity={0.7} />
            <Line x1={300} y1={0} x2={0} y2={200} stroke={accent} strokeWidth={0.86} opacity={0.7} />
            <Line x1={0} y1={200} x2={133.3} y2={0} stroke={lineColor} strokeWidth={0.7} />
            <Line x1={300} y1={0} x2={166.7} y2={200} stroke={lineColor} strokeWidth={0.7} />
            <Line x1={0} y1={0} x2={133.3} y2={200} stroke={lineColor} strokeWidth={0.7} />
            <Line x1={300} y1={200} x2={166.7} y2={0} stroke={lineColor} strokeWidth={0.7} />
            <Circle cx={150} cy={100} r={13} fill="none" stroke={accent} strokeWidth={1.1} />
          </>
        )}

        {guide === 'center' && (
          <>
            <Circle cx={150} cy={100} r={24} fill="none" stroke={accent} strokeWidth={1.2} />
            <Line x1={112} y1={100} x2={140} y2={100} stroke={accent} strokeWidth={1} />
            <Line x1={160} y1={100} x2={188} y2={100} stroke={accent} strokeWidth={1} />
            <Line x1={150} y1={62} x2={150} y2={90} stroke={accent} strokeWidth={1} />
            <Line x1={150} y1={110} x2={150} y2={138} stroke={accent} strokeWidth={1} />
          </>
        )}
      </Svg>
    </View>
  );
};
