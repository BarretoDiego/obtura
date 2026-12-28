import React from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { AcademyScreen } from './src/screens/AcademyScreen';
import { CameraScreen } from './src/screens/CameraScreen';
import { RawStudioScreen } from './src/screens/RawStudioScreen';
import { RollScreen } from './src/screens/RollScreen';
import { SyncScreen } from './src/screens/SyncScreen';
import { ObturaProvider, useObtura } from './src/state/store';
import type { AppTab } from './src/state/types';
import { BRAND_ICON } from './src/theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from './src/theme/tokens';

const NAV_TABS: { id: AppTab; label: string; glyph: string }[] = [
  { id: 'camera', label: 'Visor', glyph: '◎' },
  { id: 'raw', label: 'Lab RAW', glyph: '◈' },
  { id: 'academy', label: 'Academia', glyph: '△' },
  { id: 'roll', label: 'Rolo', glyph: '▤' },
  { id: 'sync', label: 'Sistema', glyph: '⬡' },
];

const ObturaShell: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    isSecureLockScreen,
    desktopViewportMode,
    setDesktopViewportMode,
    toast,
    visibleCaptures,
    syncPrefs,
    activeRecipe,
  } = useObtura();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 900;

  const visibleTabs = isSecureLockScreen
    ? NAV_TABS.filter((t) => t.id === 'camera' || t.id === 'roll')
    : NAV_TABS;

  const renderScreen = () => {
    if (isSecureLockScreen && activeTab !== 'camera' && activeTab !== 'roll') {
      return <CameraScreen />;
    }
    switch (activeTab) {
      case 'camera':
        return <CameraScreen />;
      case 'raw':
        return <RawStudioScreen />;
      case 'academy':
        return <AcademyScreen />;
      case 'roll':
        return <RollScreen />;
      case 'sync':
        return <SyncScreen />;
    }
  };

  const appSurface = (
    <SafeAreaView
      style={[
        styles.appContainer,
        isWideWeb && desktopViewportMode === 's24-frame' && styles.s24Chassis,
        isWideWeb && desktopViewportMode === 'darkroom-wide' && styles.darkroomWide,
      ]}
      edges={['top', 'bottom']}
    >
      {/* Top Industrial Brand Strip (Compact on Mobile, Rich on Wide Darkroom) */}
      <View style={styles.brandBar}>
        <View style={styles.brandLeft}>
          <Image source={BRAND_ICON} style={styles.brandLogo} />
          <View>
            <View style={styles.brandTitleRow}>
              <Text style={styles.brandTitle}>OBTURA</Text>
              <Text style={styles.brandTag}>PRO · S24</Text>
            </View>
            <Text style={styles.brandSub}>
              {activeRecipe.shortCode} · {visibleCaptures.length} fotos ·{' '}
              {isSecureLockScreen
                ? 'Sessão Bloqueada'
                : syncPrefs.connected
                  ? 'Homelab OK'
                  : 'Offline/Demo'}
            </Text>
          </View>
        </View>

        {isWideWeb && (
          <View style={styles.shellToggleRow}>
            <Pressable
              onPress={() => setDesktopViewportMode('s24-frame')}
              style={[
                styles.shellBtn,
                desktopViewportMode === 's24-frame' && styles.shellBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.shellBtnText,
                  desktopViewportMode === 's24-frame' && styles.shellBtnTextActive,
                ]}
              >
                Galaxy S24
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setDesktopViewportMode('darkroom-wide')}
              style={[
                styles.shellBtn,
                desktopViewportMode === 'darkroom-wide' && styles.shellBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.shellBtnText,
                  desktopViewportMode === 'darkroom-wide' && styles.shellBtnTextActive,
                ]}
              >
                Darkroom Wide
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Secure Lockscreen Banner */}
      {isSecureLockScreen && (
        <View style={styles.lockBanner}>
          <Text style={styles.lockBannerText}>
            🔒 Desbloqueie o aparelho para acessar o rolo completo e configurações
          </Text>
        </View>
      )}

      {/* Main Active Screen */}
      <View style={styles.screenHost}>{renderScreen()}</View>

      {/* Toast Notification Pill */}
      {toast && (
        <View
          pointerEvents="none"
          style={[
            styles.toastPill,
            {
              borderColor:
                toast.tone === 'emerald'
                  ? COLORS.emerald
                  : toast.tone === 'crimson'
                    ? COLORS.crimson
                    : toast.tone === 'cyan'
                      ? COLORS.cyan
                      : COLORS.amber,
            },
          ]}
        >
          <View
            style={[
              styles.toastDot,
              {
                backgroundColor:
                  toast.tone === 'emerald'
                    ? COLORS.emerald
                    : toast.tone === 'crimson'
                      ? COLORS.crimson
                      : toast.tone === 'cyan'
                        ? COLORS.cyan
                        : COLORS.amber,
              },
            ]}
          />
          <Text style={styles.toastText}>{toast.message}</Text>
        </View>
      )}

      {/* Bottom Precision Navigation Bar */}
      <View style={styles.tabBar}>
        {visibleTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
            >
              <Text style={[styles.tabGlyph, active && styles.tabGlyphActive]}>
                {tab.glyph}
              </Text>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {isSecureLockScreen && tab.id === 'roll' ? 'Sessão' : tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );

  if (isWideWeb) {
    return (
      <View style={styles.desktopStage}>
        <StatusBar style="light" />
        {appSurface}
      </View>
    );
  }

  return (
    <View style={styles.mobileStage}>
      <StatusBar style="light" />
      {appSurface}
    </View>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <ObturaProvider>
        <ObturaShell />
      </ObturaProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  mobileStage: {
    flex: 1,
    backgroundColor: COLORS.obsidian,
  },
  desktopStage: {
    flex: 1,
    backgroundColor: '#050608',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  appContainer: {
    flex: 1,
    width: '100%',
    backgroundColor: COLORS.obsidian,
    overflow: 'hidden',
    position: 'relative',
  },
  s24Chassis: {
    maxWidth: 430,
    maxHeight: 900,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: '#2B313F',
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 28px 80px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(255,255,255,0.06)',
        } as unknown as Record<string, unknown>)
      : {}),
  },
  darkroomWide: {
    maxWidth: 1180,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 24px 70px rgba(0, 0, 0, 0.72)',
        } as unknown as Record<string, unknown>)
      : {}),
  },
  brandBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.chassis,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderHairline,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandLogo: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
  brandTag: {
    color: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
    fontSize: 8,
    fontWeight: '800',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    ...TABULAR_NUMS,
  },
  brandSub: {
    color: COLORS.textMuted,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
  shellToggleRow: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: '#0A0B0E',
    padding: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  shellBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  shellBtnActive: {
    backgroundColor: COLORS.amberSoft,
  },
  shellBtnText: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  shellBtnTextActive: {
    color: COLORS.amber,
    fontWeight: '800',
  },
  screenHost: {
    flex: 1,
  },
  lockBanner: {
    backgroundColor: COLORS.crimsonSoft,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.crimson,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
  },
  lockBannerText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
  },
  toastPill: {
    position: 'absolute',
    bottom: 66,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(11, 13, 18, 0.94)',
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: '92%',
    zIndex: 50,
  },
  toastDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  toastText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#0C0E12',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderHairline,
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    gap: 2,
  },
  tabBtnActive: {
    backgroundColor: 'rgba(245, 166, 35, 0.13)',
  },
  tabGlyph: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: '700',
  },
  tabGlyphActive: {
    color: COLORS.amber,
  },
  tabLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  tabLabelActive: {
    color: COLORS.amber,
    fontWeight: '800',
  },
});
