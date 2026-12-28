import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  formatLightCountdownPtBr,
  type SunlightSnapshot,
  type WidgetType,
} from '../../modules/obtura-system/src/index';
import { BRAND_ICON } from '../theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';

interface WidgetShowcase3DProps {
  sunlight: SunlightSnapshot;
  activeMissionTitle: string;
  queuedCount: number;
  connected: boolean;
  pinnedWidgets: WidgetType[];
  onPinWidget: (type: WidgetType) => void;
  onQuickLaunchMode: (mode: 'snap' | 'raw50' | 'night' | 'dual') => void;
}

export const WidgetShowcase3D: React.FC<WidgetShowcase3DProps> = ({
  sunlight,
  activeMissionTitle,
  queuedCount,
  connected,
  pinnedWidgets,
  onPinWidget,
  onQuickLaunchMode,
}) => {
  const isPinned = (t: WidgetType) => pinnedWidgets.includes(t);

  const perspectiveCardStyle =
    Platform.OS === 'web'
      ? ({
          transform: 'perspective(900px) rotateX(4deg) rotateY(-2deg)',
          boxShadow: '0 18px 36px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255,255,255,0.12)',
          transition: 'transform 220ms ease',
        } as unknown as Record<string, unknown>)
      : undefined;

  return (
    <View style={styles.stack}>
      {/* Widget 1: Disparo Rápido 4×2 */}
      <View style={[styles.widgetCard, perspectiveCardStyle]}>
        <View style={styles.widgetTopRow}>
          <View style={styles.widgetBrand}>
            <Image source={BRAND_ICON} style={styles.miniIcon} />
            <View>
              <Text style={styles.widgetTitle}>OBTURA · DISPARO RÁPIDO</Text>
              <Text style={styles.widgetMeta}>Widget Android 4×2 · One UI / Galaxy S24</Text>
            </View>
          </View>
          <Pressable
            onPress={() => onPinWidget('quick_shoot')}
            style={[styles.pinBtn, isPinned('quick_shoot') && styles.pinBtnDone]}
          >
            <Text style={[styles.pinBtnText, isPinned('quick_shoot') && styles.pinBtnTextDone]}>
              {isPinned('quick_shoot') ? 'FIXADO ✓' : 'Fixar Widget'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.quickGrid}>
          {[
            { id: 'snap' as const, label: 'RUA SNAP', sub: '2.5m · 1/500s', color: COLORS.amber },
            { id: 'raw50' as const, label: 'RAW 50MP', sub: '24mm DNG', color: COLORS.crimson },
            { id: 'night' as const, label: 'NOITE 800T', sub: '1/60s · ISO800', color: COLORS.textSecondary },
            { id: 'dual' as const, label: 'DUAL-CAM', sub: '24 + 13mm', color: COLORS.cyan },
          ].map((btn) => (
            <Pressable
              key={btn.id}
              onPress={() => onQuickLaunchMode(btn.id)}
              style={[styles.quickTile, { borderColor: `${btn.color}44` }]}
            >
              <View style={[styles.tileDot, { backgroundColor: btn.color }]} />
              <Text style={styles.tileLabel}>{btn.label}</Text>
              <Text style={styles.tileSub}>{btn.sub}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Widget 2: Missão & Luz SP 4×2 */}
      <View style={[styles.widgetCard, perspectiveCardStyle]}>
        <View style={styles.widgetTopRow}>
          <View style={styles.widgetBrand}>
            <View style={styles.sunOrb} />
            <View>
              <Text style={styles.widgetTitle}>MISSÃO & LUZ SÃO PAULO</Text>
              <Text style={styles.widgetMeta}>Widget Android 4×2 · Efemérides NOAA ao Vivo</Text>
            </View>
          </View>
          <Pressable
            onPress={() => onPinWidget('mission_light')}
            style={[styles.pinBtn, isPinned('mission_light') && styles.pinBtnDone]}
          >
            <Text style={[styles.pinBtnText, isPinned('mission_light') && styles.pinBtnTextDone]}>
              {isPinned('mission_light') ? 'FIXADO ✓' : 'Fixar Widget'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.solarBox}>
          <View style={styles.solarRow}>
            <Text style={styles.solarPhase}>{sunlight.phaseLabelPtBr}</Text>
            <Text style={styles.solarWindow}>{sunlight.activeWindowLabel}</Text>
          </View>
          <Text style={styles.solarCountdown}>{formatLightCountdownPtBr(sunlight)}</Text>
          <View style={styles.solarGrid}>
            <View style={styles.solarCell}>
              <Text style={styles.solarCellLabel}>GOLDEN MANHÃ</Text>
              <Text style={styles.solarCellVal}>{sunlight.morningGoldenHour.label}</Text>
            </View>
            <View style={styles.solarCell}>
              <Text style={styles.solarCellLabel}>GOLDEN TARDE</Text>
              <Text style={styles.solarCellVal}>{sunlight.eveningGoldenHour.label}</Text>
            </View>
            <View style={styles.solarCell}>
              <Text style={styles.solarCellLabel}>BLUE HOUR</Text>
              <Text style={styles.solarCellVal}>{sunlight.eveningBlueHour.label}</Text>
            </View>
          </View>
          <Text style={styles.missionLine} numberOfLines={1}>
            Missão ativa: {activeMissionTitle}
          </Text>
        </View>
      </View>

      {/* Widget 3: Obturador Compacto 2×1 */}
      <View style={[styles.widgetCardCompact, perspectiveCardStyle]}>
        <View style={styles.compactLeft}>
          <Pressable onPress={() => onQuickLaunchMode('snap')} style={styles.compactShutterOrb}>
            <View style={styles.compactShutterInner} />
          </Pressable>
          <View>
            <Text style={styles.widgetTitle}>OBTURADOR COMPACTO 2×1</Text>
            <Text style={styles.compactSyncLine}>
              {connected ? 'Tailscale Online' : 'Fila Local'} · {queuedCount} pendente(s)
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => onPinWidget('compact_shutter')}
          style={[styles.pinBtn, isPinned('compact_shutter') && styles.pinBtnDone]}
        >
          <Text style={[styles.pinBtnText, isPinned('compact_shutter') && styles.pinBtnTextDone]}>
            {isPinned('compact_shutter') ? 'FIXADO ✓' : 'Fixar 2×1'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: 12,
  },
  widgetCard: {
    backgroundColor: '#12151C',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 13,
    gap: 10,
  },
  widgetCardCompact: {
    backgroundColor: '#12151C',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  widgetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  widgetBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  miniIcon: {
    width: 28,
    height: 28,
    borderRadius: 7,
  },
  sunOrb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.amber,
    borderWidth: 3,
    borderColor: COLORS.amberSoft,
  },
  widgetTitle: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  widgetMeta: {
    color: COLORS.textMuted,
    fontSize: 10,
    marginTop: 1,
  },
  pinBtn: {
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.borderBrass,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  pinBtnDone: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: COLORS.emerald,
  },
  pinBtnText: {
    color: COLORS.amber,
    fontSize: 10,
    fontWeight: '800',
  },
  pinBtnTextDone: {
    color: COLORS.emerald,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickTile: {
    flex: 1,
    minWidth: 110,
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    padding: 9,
    gap: 2,
  },
  tileDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginBottom: 3,
  },
  tileLabel: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  tileSub: {
    color: COLORS.textSecondary,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
  solarBox: {
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 6,
  },
  solarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  solarPhase: {
    color: COLORS.amber,
    fontSize: 12,
    fontWeight: '800',
  },
  solarWindow: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  solarCountdown: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  solarGrid: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
  },
  solarCell: {
    flex: 1,
    backgroundColor: COLORS.chassis,
    borderRadius: 6,
    padding: 6,
  },
  solarCellLabel: {
    color: COLORS.textMuted,
    fontSize: 8,
    fontWeight: '700',
  },
  solarCellVal: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  missionLine: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  compactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  compactShutterOrb: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: COLORS.crimson,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B0D11',
  },
  compactShutterInner: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.textPrimary,
  },
  compactSyncLine: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
});
