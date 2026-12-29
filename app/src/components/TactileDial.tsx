import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { triggerMechanicalHaptic } from '../../modules/obtura-system/src/index';
import {
  computeHyperfocalRange,
  formatShutterSpeed,
  type LensId,
} from '../camera/presets';
import type { ActiveDial } from '../state/types';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';
import { MachinedChassisBackdrop, VernierBarrelShading } from './TactileMaterials';

interface DialStop {
  label: string;
  value: number;
  major?: boolean;
}

const MAJOR_ISO = new Set([100, 400, 800, 1600, 3200]);
const ISO_STOPS: DialStop[] = [50, 80, 100, 160, 200, 320, 400, 640, 800, 1250, 1600, 2500, 3200].map(
  (v) => ({ label: String(v), value: v, major: MAJOR_ISO.has(v) }),
);

const SHUTTER_VALUES = [
  1 / 4000,
  1 / 2000,
  1 / 1000,
  1 / 500,
  1 / 250,
  1 / 125,
  1 / 60,
  1 / 30,
  1 / 15,
  1 / 8,
  1 / 4,
  0.5,
  1,
  2,
  4,
];
const SHUTTER_STOPS: DialStop[] = SHUTTER_VALUES.map((v, idx) => ({
  label: formatShutterSpeed(v),
  value: v,
  major: idx === 2 || idx === 4 || idx === 6 || idx === 9 || idx === 12,
}));

const EV_STOPS: DialStop[] = [
  -3.0, -2.3, -2.0, -1.7, -1.3, -1.0, -0.7, -0.3, 0.0, 0.3, 0.7, 1.0, 1.3, 1.7, 2.0, 2.3, 3.0,
].map((v) => ({
  label: v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1),
  value: v,
  major: Math.abs(v - Math.round(v)) < 0.01,
}));

const FOCUS_STOPS: DialStop[] = [
  { label: '0.2m', value: 0.2 },
  { label: '0.4m', value: 0.4 },
  { label: '0.8m', value: 0.8 },
  { label: '1.2m', value: 1.2, major: true },
  { label: '1.8m', value: 1.8 },
  { label: '2.5m', value: 2.5, major: true },
  { label: '3.5m', value: 3.5 },
  { label: '5.0m', value: 5.0, major: true },
  { label: '10m', value: 10.0 },
  { label: '∞', value: 30.0, major: true },
];

const MAJOR_WB = new Set([3200, 4200, 5400, 6800]);
const WB_STOPS: DialStop[] = [
  2800, 3200, 3500, 3800, 4200, 4600, 5000, 5400, 5800, 6200, 6800, 7500, 8500,
].map((v) => ({ label: `${v}K`, value: v, major: MAJOR_WB.has(v) }));

interface TactileDialProps {
  dial: Exclude<ActiveDial, null>;
  lensId: LensId;
  currentValue: number | 'auto';
  onSelectValue: (value: number | 'auto') => void;
  onClose: () => void;
}

export const TactileDial: React.FC<TactileDialProps> = ({
  dial,
  lensId,
  currentValue,
  onSelectValue,
  onClose,
}) => {
  const stops =
    dial === 'iso'
      ? ISO_STOPS
      : dial === 'shutter'
        ? SHUTTER_STOPS
        : dial === 'ev'
          ? EV_STOPS
          : dial === 'focus'
            ? FOCUS_STOPS
            : WB_STOPS;

  const title =
    dial === 'iso'
      ? 'SENSIBILIDADE ISO'
      : dial === 'shutter'
        ? 'VELOCIDADE DO OBTURADOR'
        : dial === 'ev'
          ? 'COMPENSAÇÃO DE EXPOSIÇÃO (EV)'
          : dial === 'focus'
            ? 'FOCO MANUAL & HIPERFOCAL'
            : 'TEMPERATURA DE COR (KELVIN)';

  const canAuto = dial !== 'ev';
  const isAuto = currentValue === 'auto';

  const currentFocusMeters =
    dial === 'focus' && typeof currentValue === 'number' ? currentValue : 2.5;
  const dofInfo =
    dial === 'focus' ? computeHyperfocalRange(lensId, currentFocusMeters) : null;

  const isSelectedStop = (stopVal: number): boolean => {
    if (typeof currentValue !== 'number') return false;
    if (dial === 'shutter') {
      return Math.abs(Math.log2(currentValue / stopVal)) < 0.2;
    }
    return Math.abs(currentValue - stopVal) < 0.08;
  };

  const describeStop = (stop: DialStop): string => {
    if (dial === 'iso') return `Sensibilidade ISO ${stop.label}`;
    if (dial === 'shutter') return `Velocidade do obturador ${stop.label}`;
    if (dial === 'ev') return `Compensação de exposição ${stop.label} EV`;
    if (dial === 'focus') {
      return stop.label === '∞'
        ? 'Foco manual no infinito'
        : `Foco manual em ${stop.label.replace('m', ' metros')}`;
    }
    return `Temperatura de cor ${stop.label.replace('K', ' Kelvin')}`;
  };

  const isHyperfocalActive =
    typeof currentValue === 'number' && Math.abs(currentValue - 2.5) < 0.1;

  return (
    <View
      style={styles.housing}
      accessibilityRole="adjustable"
      accessibilityLabel={`Controle rotativo de ${title.toLowerCase()}`}
    >
      <MachinedChassisBackdrop variant="anodized" topHighlight />

      <View style={styles.headerRow}>
        <View style={styles.titleCluster}>
          <View style={styles.amberNeedleDot} />
          <Text style={styles.title}>{title}</Text>
        </View>

        <View style={styles.headerActions}>
          {dial === 'focus' && (
            <Pressable
              onPress={() => {
                triggerMechanicalHaptic('level_lock');
                onSelectValue(2.5);
              }}
              accessibilityRole="radio"
              accessibilityLabel="Foco hiperfocal de rua em 2,5 metros"
              accessibilityState={{ selected: isHyperfocalActive }}
              style={[styles.quickBtn, isHyperfocalActive && styles.quickBtnActive]}
            >
              <Text
                style={[styles.quickBtnText, isHyperfocalActive && styles.quickBtnTextActive]}
              >
                HIPERFOCAL 2.5m
              </Text>
            </Pressable>
          )}

          {canAuto && (
            <Pressable
              onPress={() => {
                triggerMechanicalHaptic('dial_major');
                onSelectValue(isAuto ? stops[Math.floor(stops.length / 2)].value : 'auto');
              }}
              accessibilityRole="switch"
              accessibilityLabel={`Modo automático para ${title.toLowerCase()}`}
              accessibilityState={{ checked: isAuto, selected: isAuto }}
              style={[styles.autoBtn, isAuto && styles.autoBtnActive]}
            >
              <Text style={[styles.autoBtnText, isAuto && styles.autoBtnTextActive]}>
                {isAuto ? 'AUTO ✓' : 'AUTO'}
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => {
              triggerMechanicalHaptic('dial_tick');
              onClose();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Fechar controle de ${title.toLowerCase()}`}
            style={styles.closeBtn}
          >
            <Text style={styles.closeBtnText}>✕</Text>
          </Pressable>
        </View>
      </View>

      {dofInfo && (
        <View style={styles.dofStrip}>
          <Text style={styles.dofLabel}>
            FAIXA DE NITIDEZ ({lensId === 'wide' ? '24mm' : lensId === 'tele3x' ? '69mm' : '13mm'}):
          </Text>
          <Text style={styles.dofValue}>{dofInfo.label}</Text>
          <Text style={styles.dofHint}>H = {dofInfo.hyperfocalMeters.toFixed(2)}m</Text>
        </View>
      )}

      {/* Recessed cylindrical vernier drum */}
      <View style={styles.rulerTrack} accessibilityRole="radiogroup">
        <View style={styles.centerNeedle} pointerEvents="none" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rulerContent}
        >
          {stops.map((stop, idx) => {
            const active = isSelectedStop(stop.value);
            const isEdge = idx === 0 || idx === stops.length - 1;
            return (
              <Pressable
                key={`${dial}-${idx}`}
                onPress={() => {
                  triggerMechanicalHaptic(
                    isEdge ? 'dial_limit' : stop.major ? 'dial_major' : 'dial_tick',
                  );
                  onSelectValue(stop.value);
                }}
                accessibilityRole="radio"
                accessibilityLabel={describeStop(stop)}
                accessibilityState={{ selected: active }}
                style={[styles.tickStop, active && styles.tickStopActive]}
              >
                <View style={styles.tickMarksRow}>
                  <View style={styles.minorTick} />
                  <View
                    style={[
                      styles.majorTick,
                      stop.major && styles.majorTickProminent,
                      active && styles.majorTickActive,
                    ]}
                  />
                  <View style={styles.minorTick} />
                </View>
                <Text
                  style={[
                    styles.stopLabel,
                    stop.major && styles.stopLabelMajor,
                    active && styles.stopLabelActive,
                  ]}
                >
                  {stop.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <VernierBarrelShading />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  housing: {
    backgroundColor: '#101319',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderBrass,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  amberNeedleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.amber,
  },
  title: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.borderBrass,
  },
  quickBtnActive: {
    backgroundColor: COLORS.amber,
  },
  quickBtnText: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
    ...TABULAR_NUMS,
  },
  quickBtnTextActive: {
    color: COLORS.textInverse,
  },
  autoBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
  },
  autoBtnActive: {
    backgroundColor: COLORS.amber,
    borderColor: COLORS.amber,
  },
  autoBtnText: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  autoBtnTextActive: {
    color: COLORS.textInverse,
  },
  closeBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  dofStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(245, 166, 35, 0.08)',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(245, 166, 35, 0.18)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 7,
  },
  dofLabel: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '700',
  },
  dofValue: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  dofHint: {
    color: COLORS.textMuted,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
  rulerTrack: {
    position: 'relative',
    backgroundColor: '#07080B',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderTopColor: 'rgba(0,0,0,0.85)',
    overflow: 'hidden',
  },
  centerNeedle: {
    position: 'absolute',
    top: 0,
    left: '50%',
    width: 2,
    height: 11,
    backgroundColor: COLORS.amber,
    zIndex: 5,
  },
  rulerContent: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    gap: 4,
  },
  tickStop: {
    minWidth: 50,
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tickStopActive: {
    backgroundColor: 'rgba(245, 166, 35, 0.16)',
    borderColor: COLORS.borderBrass,
  },
  tickMarksRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    marginBottom: 4,
  },
  minorTick: {
    width: 1,
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  majorTick: {
    width: 1.5,
    height: 10,
    backgroundColor: 'rgba(255,255,255,0.42)',
  },
  majorTickProminent: {
    width: 1.8,
    height: 13,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  majorTickActive: {
    backgroundColor: COLORS.amber,
    height: 15,
  },
  stopLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    ...TABULAR_NUMS,
  },
  stopLabelMajor: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  stopLabelActive: {
    color: COLORS.amber,
    fontWeight: '800',
  },
});
