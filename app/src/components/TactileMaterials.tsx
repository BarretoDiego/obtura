import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import type { AppTab } from '../state/types';
import { COLORS } from '../theme/tokens';

/**
 * High-craft physical camera chassis backdrop (Leica Q3 / Hasselblad X2D / Teenage Engineering).
 * Calibrated for real OLED contrast so brushed titanium, vulcanite camera grip leatherette,
 * chamfered aluminum edges, and recessed precision hex screws are genuinely visible and tactile.
 */
export const MachinedChassisBackdrop: React.FC<{
  variant?: 'anodized' | 'leatherette' | 'dock' | 'card';
  topHighlight?: boolean;
  showScrews?: boolean;
}> = ({ variant = 'anodized', topHighlight = true, showScrews = false }) => {
  const gradId = `chassis-grad-${variant}`;
  const patId = `chassis-pat-${variant}`;
  const sheenId = `chassis-sheen-${variant}`;

  const stops: [string, string][] =
    variant === 'dock'
      ? [
          ['0%', '#232833'],
          ['10%', '#171B23'],
          ['55%', '#11141B'],
          ['100%', '#090B0F'],
        ]
      : variant === 'leatherette'
        ? [
            ['0%', '#1E222B'],
            ['18%', '#14171E'],
            ['70%', '#0E1016'],
            ['100%', '#090A0E'],
          ]
        : variant === 'card'
          ? [
              ['0%', '#202530'],
              ['22%', '#151820'],
              ['100%', '#0F1218'],
            ]
          : [
              ['0%', '#282E3A'],
              ['18%', '#1A1E27'],
              ['60%', '#13161D'],
              ['100%', '#0C0E13'],
            ];

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            {stops.map(([offset, color]) => (
              <Stop key={offset} offset={offset} stopColor={color} stopOpacity="1" />
            ))}
          </LinearGradient>

          {/* Subtle diagonal metallic specular catchlight */}
          <LinearGradient id={sheenId} x1="0" y1="0" x2="1" y2="0.6">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={variant === 'leatherette' ? '0.03' : '0.07'} />
            <Stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.01" />
            <Stop offset="68%" stopColor="#000000" stopOpacity="0.04" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.04" />
          </LinearGradient>

          {variant === 'leatherette' ? (
            /* Embossed camera vulcanite diamond-pebble texture (real highlight + pit shadow) */
            <Pattern id={patId} width="10" height="10" patternUnits="userSpaceOnUse">
              <Circle cx="2.5" cy="2.5" r="1.45" fill="#000000" fillOpacity="0.52" />
              <Circle cx="2.1" cy="2.0" r="1.05" fill="#FFFFFF" fillOpacity="0.095" />
              <Circle cx="7.5" cy="7.5" r="1.45" fill="#000000" fillOpacity="0.52" />
              <Circle cx="7.1" cy="7.0" r="1.05" fill="#FFFFFF" fillOpacity="0.085" />
              <Circle cx="7.5" cy="2.5" r="1.1" fill="#000000" fillOpacity="0.35" />
              <Circle cx="2.5" cy="7.5" r="1.1" fill="#000000" fillOpacity="0.35" />
            </Pattern>
          ) : (
            /* Brushed anodized aluminum horizontal lathe lines */
            <Pattern id={patId} width="32" height="5" patternUnits="userSpaceOnUse">
              <Line
                x1="0"
                y1="1"
                x2="32"
                y2="1"
                stroke="#FFFFFF"
                strokeOpacity="0.065"
                strokeWidth="0.7"
              />
              <Line
                x1="0"
                y1="2.8"
                x2="32"
                y2="2.8"
                stroke="#000000"
                strokeOpacity="0.34"
                strokeWidth="0.8"
              />
              <Line
                x1="4"
                y1="4.3"
                x2="28"
                y2="4.3"
                stroke="#FFFFFF"
                strokeOpacity="0.032"
                strokeWidth="0.5"
              />
            </Pattern>
          )}
        </Defs>

        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${patId})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${sheenId})`} />

        {topHighlight && (
          <>
            {/* Machined 45-degree chamfered aluminum top bevel */}
            <Line
              x1="0"
              y1="0.8"
              x2="100%"
              y2="0.8"
              stroke="#E6ECF5"
              strokeOpacity="0.24"
              strokeWidth="1.2"
            />
            <Line
              x1="0"
              y1="2.2"
              x2="100%"
              y2="2.2"
              stroke="#000000"
              strokeOpacity="0.72"
              strokeWidth="1.2"
            />
          </>
        )}
      </Svg>

      {showScrews && (
        <>
          <View style={[styles.screwCorner, styles.screwTopLeft]}>
            <ChassisMicroScrew />
          </View>
          <View style={[styles.screwCorner, styles.screwTopRight]}>
            <ChassisMicroScrew />
          </View>
        </>
      )}
    </View>
  );
};

/**
 * Tiny recessed stainless steel camera body screw (3.5mm machined detail).
 */
export const ChassisMicroScrew: React.FC = () => (
  <Svg width={9} height={9} viewBox="0 0 10 10">
    <Defs>
      <RadialGradient id="screw-metal" cx="35%" cy="30%" r="70%">
        <Stop offset="0%" stopColor="#C8D0DC" />
        <Stop offset="55%" stopColor="#6B7384" />
        <Stop offset="100%" stopColor="#262B35" />
      </RadialGradient>
    </Defs>
    <Circle cx={5} cy={5} r={4.5} fill="#060709" />
    <Circle cx={5} cy={5} r={3.5} fill="url(#screw-metal)" stroke="rgba(255,255,255,0.25)" strokeWidth={0.5} />
    <Line x1={2.8} y1={3.2} x2={7.2} y2={6.8} stroke="#0B0D11" strokeWidth={1.1} strokeLinecap="round" />
  </Svg>
);

/**
 * Curved cylindrical glass + machined drum vignette for recessed optical vernier dials.
 */
export const VernierBarrelShading: React.FC = () => (
  <View style={StyleSheet.absoluteFill} pointerEvents="none">
    <Svg width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="vernier-drum" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0%" stopColor="#030406" stopOpacity="0.96" />
          <Stop offset="14%" stopColor="#050608" stopOpacity="0.34" />
          <Stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <Stop offset="86%" stopColor="#050608" stopOpacity="0.34" />
          <Stop offset="100%" stopColor="#030406" stopOpacity="0.96" />
        </LinearGradient>
        <LinearGradient id="vernier-glass" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.14" />
          <Stop offset="18%" stopColor="#FFFFFF" stopOpacity="0.02" />
          <Stop offset="78%" stopColor="#000000" stopOpacity="0.0" />
          <Stop offset="100%" stopColor="#000000" stopOpacity="0.62" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#vernier-drum)" />
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#vernier-glass)" />
    </Svg>
  </View>
);

/**
 * High-contrast 35mm cinema/photo acetate film perforation strip for film recipe cards.
 */
export const FilmSprocketStrip: React.FC<{ active?: boolean; count?: number }> = ({
  active = false,
  count = 6,
}) => {
  const holes = Array.from({ length: count }, (_, idx) => idx);
  return (
    <View style={styles.sprocketWrap} pointerEvents="none">
      <Svg width="100%" height="9" viewBox={`0 0 ${count * 18} 9`} preserveAspectRatio="none">
        <Rect
          x={0}
          y={0}
          width={count * 18}
          height={9}
          fill={active ? 'rgba(245,166,35,0.14)' : 'rgba(5,6,8,0.65)'}
        />
        {holes.map((i) => (
          <Rect
            key={i}
            x={i * 18 + 3.5}
            y={2}
            width={10}
            height={5}
            rx={1.5}
            fill={active ? '#0B0D11' : '#050608'}
            stroke={active ? 'rgba(245,166,35,0.85)' : 'rgba(255,255,255,0.24)'}
            strokeWidth={0.9}
          />
        ))}
      </Svg>
    </View>
  );
};

/**
 * Precision optical rangefinder corner reticles + micro-ticks overlaid on the viewfinder.
 */
export const ViewfinderOpticalReticles: React.FC = () => (
  <View style={styles.reticleOverlay} pointerEvents="none">
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      <Path
        d="M 2.5 8 L 2.5 2.5 L 8 2.5"
        stroke="#FFFFFF"
        strokeOpacity="0.42"
        strokeWidth="0.6"
        fill="none"
        vectorEffect="non-scaling-stroke"
      />
      <Path
        d="M 92 2.5 L 97.5 2.5 L 97.5 8"
        stroke="#FFFFFF"
        strokeOpacity="0.42"
        strokeWidth="0.6"
        fill="none"
        vectorEffect="non-scaling-stroke"
      />
      <Path
        d="M 2.5 92 L 2.5 97.5 L 8 97.5"
        stroke="#FFFFFF"
        strokeOpacity="0.42"
        strokeWidth="0.6"
        fill="none"
        vectorEffect="non-scaling-stroke"
      />
      <Path
        d="M 92 97.5 L 97.5 97.5 L 97.5 92"
        stroke="#FFFFFF"
        strokeOpacity="0.42"
        strokeWidth="0.6"
        fill="none"
        vectorEffect="non-scaling-stroke"
      />
    </Svg>
  </View>
);

/**
 * 40-tooth CNC-machined knurled titanium collar + concave lathe-turned aluminum shutter plunger.
 */
export const KnurledShutterSvg: React.FC<{
  size: number;
  ringColor: string;
  pressed: boolean;
}> = ({ size, ringColor, pressed }) => {
  const cx = size / 2;
  const cy = size / 2;
  const teethCount = 40;
  const outerRimR = size * 0.49;
  const toothOuterR = size * 0.475;
  const toothInnerR = size * 0.415;
  const wellR = size * 0.388;
  const plungerR = pressed ? size * 0.322 : size * 0.342;

  const teeth = Array.from({ length: teethCount }, (_, i) => {
    const rad = (i / teethCount) * Math.PI * 2;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      key: i,
      x1: cx + cos * toothInnerR,
      y1: cy + sin * toothInnerR,
      x2: cx + cos * toothOuterR,
      y2: cy + sin * toothOuterR,
      bright: i % 2 === 0,
    };
  });

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Defs>
        {/* Outer machined brushed titanium flange */}
        <LinearGradient id="shutter-flange" x1="0.12" y1="0.08" x2="0.88" y2="0.92">
          <Stop offset="0%" stopColor="#586173" />
          <Stop offset="24%" stopColor="#2B313E" />
          <Stop offset="62%" stopColor="#141820" />
          <Stop offset="88%" stopColor="#282E3A" />
          <Stop offset="100%" stopColor="#4A5263" />
        </LinearGradient>

        {/* Deep optical well shadow */}
        <RadialGradient id="shutter-well" cx="50%" cy="55%" r="52%">
          <Stop offset="68%" stopColor="#040507" />
          <Stop offset="92%" stopColor="#12151C" />
          <Stop offset="100%" stopColor="#2A303D" />
        </RadialGradient>

        {/* Concave CNC-turned aluminum shutter cap */}
        <RadialGradient
          id="shutter-cap"
          cx={pressed ? '46%' : '33%'}
          cy={pressed ? '46%' : '28%'}
          r="72%"
        >
          <Stop offset="0%" stopColor={pressed ? '#DDE2EC' : '#FFFFFF'} />
          <Stop offset="34%" stopColor={pressed ? '#C1C8D6' : '#E6EAF2'} />
          <Stop offset="70%" stopColor={pressed ? '#858E9F' : '#A6AFBF'} />
          <Stop offset="94%" stopColor="#5D6474" />
          <Stop offset="100%" stopColor="#8891A3" />
        </RadialGradient>
      </Defs>

      {/* Outer machined bevel rim */}
      <Circle
        cx={cx}
        cy={cy}
        r={outerRimR}
        fill="url(#shutter-flange)"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth={1.1}
      />

      {/* 40 high-contrast CNC knurling teeth */}
      {teeth.map((t) => (
        <Line
          key={t.key}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={t.bright ? 'rgba(235,242,255,0.46)' : 'rgba(0,0,0,0.82)'}
          strokeWidth={1.55}
          strokeLinecap="round"
        />
      ))}

      {/* Glowing mode collar ring (Crimson RAW / Cyan Dual / Tungsten Amber) */}
      <Circle
        cx={cx}
        cy={cy}
        r={toothInnerR - 0.5}
        fill="none"
        stroke={ringColor}
        strokeWidth={2.4}
        strokeOpacity={pressed ? 1 : 0.92}
      />

      {/* Recessed barrel well */}
      <Circle
        cx={cx}
        cy={cy}
        r={wellR}
        fill="url(#shutter-well)"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth={0.9}
      />

      {/* Concave machined aluminum plunger */}
      <Circle
        cx={cx}
        cy={cy}
        r={plungerR}
        fill="url(#shutter-cap)"
        stroke="rgba(255,255,255,0.88)"
        strokeWidth={1.15}
      />

      {/* Concentric CNC lathe rings */}
      <Circle
        cx={cx}
        cy={cy}
        r={plungerR * 0.78}
        fill="none"
        stroke="rgba(15,18,24,0.22)"
        strokeWidth={0.8}
      />
      <Circle
        cx={cx}
        cy={cy}
        r={plungerR * 0.54}
        fill="none"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth={0.65}
      />

      {/* Center enameled Leica/Hasselblad jewel */}
      <Circle
        cx={cx}
        cy={cy}
        r={6.2}
        fill={ringColor}
        stroke="rgba(9,10,12,0.58)"
        strokeWidth={1.4}
      />
      <Circle
        cx={cx - 1.8}
        cy={cy - 1.8}
        r={1.8}
        fill="#FFFFFF"
        fillOpacity={0.7}
      />
    </Svg>
  );
};

/**
 * Machined knurled metallic knob for horizontal darkroom sliders.
 */
export const KnurledSliderKnobSvg: React.FC<{ active?: boolean }> = ({ active = false }) => (
  <Svg width={24} height={24} viewBox="0 0 24 24">
    <Defs>
      <RadialGradient id="knob-metal" cx="34%" cy="28%" r="72%">
        <Stop offset="0%" stopColor="#FFFFFF" />
        <Stop offset="45%" stopColor="#CFD6E3" />
        <Stop offset="85%" stopColor="#7C8596" />
        <Stop offset="100%" stopColor="#464D5B" />
      </RadialGradient>
    </Defs>
    <Circle
      cx={12}
      cy={12}
      r={11}
      fill="#08090C"
      stroke={active ? COLORS.amber : 'rgba(255,255,255,0.32)'}
      strokeWidth={1.4}
    />
    <Circle cx={12} cy={12} r={8.8} fill="url(#knob-metal)" />
    <Line x1={9.2} y1={7.2} x2={9.2} y2={16.8} stroke="rgba(12,14,18,0.55)" strokeWidth={1.0} />
    <Line
      x1={12}
      y1={6.4}
      x2={12}
      y2={17.6}
      stroke={active ? COLORS.amber : 'rgba(12,14,18,0.8)'}
      strokeWidth={1.3}
    />
    <Line x1={14.8} y1={7.2} x2={14.8} y2={16.8} stroke="rgba(12,14,18,0.55)" strokeWidth={1.0} />
  </Svg>
);

/**
 * Precision custom SVG hardware icons for the machined navigation dock
 * (replaces generic Unicode glyphs with authentic optical instrument iconography).
 */
export const DockHardwareIcon: React.FC<{ tab: AppTab; active: boolean }> = ({ tab, active }) => {
  const stroke = active ? COLORS.amber : '#8C94A4';
  const fillAccent = active ? 'rgba(245,166,35,0.22)' : 'rgba(255,255,255,0.04)';

  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      {tab === 'camera' && (
        <G>
          {/* 6-blade optical aperture iris */}
          <Circle cx={12} cy={12} r={9.2} stroke={stroke} strokeWidth={1.6} fill={fillAccent} />
          <Circle cx={12} cy={12} r={3.4} stroke={stroke} strokeWidth={1.4} />
          <Line x1={12} y1={2.8} x2={14.8} y2={9.6} stroke={stroke} strokeWidth={1.25} />
          <Line x1={20} y1={7.4} x2={15.2} y2={13} stroke={stroke} strokeWidth={1.25} />
          <Line x1={20} y1={16.6} x2={12.4} y2={15.4} stroke={stroke} strokeWidth={1.25} />
          <Line x1={12} y1={21.2} x2={9.2} y2={14.4} stroke={stroke} strokeWidth={1.25} />
          <Line x1={4} y1={16.6} x2={8.8} y2={11} stroke={stroke} strokeWidth={1.25} />
          <Line x1={4} y1={7.4} x2={11.6} y2={8.6} stroke={stroke} strokeWidth={1.25} />
        </G>
      )}
      {tab === 'raw' && (
        <G>
          {/* Darkroom precision hardware faders */}
          <Rect x={3} y={3.5} width={18} height={17} rx={3} stroke={stroke} strokeWidth={1.5} fill={fillAccent} />
          <Line x1={8} y1={6.5} x2={8} y2={17.5} stroke={stroke} strokeWidth={1.4} />
          <Line x1={12} y1={6.5} x2={12} y2={17.5} stroke={stroke} strokeWidth={1.4} />
          <Line x1={16} y1={6.5} x2={16} y2={17.5} stroke={stroke} strokeWidth={1.4} />
          <Circle cx={8} cy={10} r={1.8} fill={active ? COLORS.amber : '#151820'} stroke={stroke} strokeWidth={1.3} />
          <Circle cx={12} cy={14.5} r={1.8} fill={active ? COLORS.amber : '#151820'} stroke={stroke} strokeWidth={1.3} />
          <Circle cx={16} cy={9} r={1.8} fill={active ? COLORS.amber : '#151820'} stroke={stroke} strokeWidth={1.3} />
        </G>
      )}
      {tab === 'academy' && (
        <G>
          {/* Optical rangefinder compass & horizon reticle */}
          <Circle cx={12} cy={12} r={9} stroke={stroke} strokeWidth={1.5} fill={fillAccent} />
          <Path d="M12 5.2 L14.6 12 L12 18.8 L9.4 12 Z" stroke={stroke} strokeWidth={1.4} fill={active ? 'rgba(245,166,35,0.35)' : 'none'} />
          <Circle cx={12} cy={12} r={1.4} fill={stroke} />
        </G>
      )}
      {tab === 'roll' && (
        <G>
          {/* 35mm film contact frame with perforations */}
          <Rect x={3} y={4.5} width={18} height={15} rx={2.2} stroke={stroke} strokeWidth={1.5} fill={fillAccent} />
          <Line x1={6.8} y1={4.5} x2={6.8} y2={19.5} stroke={stroke} strokeWidth={1.2} />
          <Line x1={17.2} y1={4.5} x2={17.2} y2={19.5} stroke={stroke} strokeWidth={1.2} />
          <Line x1={3.4} y1={8.5} x2={6.5} y2={8.5} stroke={stroke} strokeWidth={1.2} />
          <Line x1={3.4} y1={12} x2={6.5} y2={12} stroke={stroke} strokeWidth={1.2} />
          <Line x1={3.4} y1={15.5} x2={6.5} y2={15.5} stroke={stroke} strokeWidth={1.2} />
          <Line x1={17.5} y1={8.5} x2={20.6} y2={8.5} stroke={stroke} strokeWidth={1.2} />
          <Line x1={17.5} y1={12} x2={20.6} y2={12} stroke={stroke} strokeWidth={1.2} />
          <Line x1={17.5} y1={15.5} x2={20.6} y2={15.5} stroke={stroke} strokeWidth={1.2} />
        </G>
      )}
      {tab === 'sync' && (
        <G>
          {/* Machined hardware telemetry dial & mesh core */}
          <Circle cx={12} cy={12} r={8.8} stroke={stroke} strokeWidth={1.5} strokeDasharray="3.2 2.2" fill={fillAccent} />
          <Circle cx={12} cy={12} r={4.2} stroke={stroke} strokeWidth={1.5} />
          <Circle cx={12} cy={12} r={1.5} fill={stroke} />
          <Line x1={12} y1={2.5} x2={12} y2={5.5} stroke={stroke} strokeWidth={1.5} />
          <Line x1={12} y1={18.5} x2={12} y2={21.5} stroke={stroke} strokeWidth={1.5} />
        </G>
      )}
    </Svg>
  );
};

const styles = StyleSheet.create({
  sprocketWrap: {
    width: '100%',
    height: 9,
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 2,
  },
  reticleOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 4,
  },
  screwCorner: {
    position: 'absolute',
    zIndex: 2,
  },
  screwTopLeft: {
    top: 6,
    left: 6,
  },
  screwTopRight: {
    top: 6,
    right: 6,
  },
});
