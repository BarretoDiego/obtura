import React, { useEffect, useState } from 'react';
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

import {
  addLaunchIntentListener,
  getLaunchCameraIntent,
  triggerMechanicalHaptic,
} from './modules/obtura-system/src/index';
import { useViewfinderLevel } from './src/camera/useViewfinderLevel';
import { usesLandscapeLayout } from './src/camera/viewfinderExperience';
import {
  DockHardwareIcon,
  MachinedChassisBackdrop,
} from './src/components/TactileMaterials';
import { AcademyScreen } from './src/screens/AcademyScreen';
import { CameraScreen } from './src/screens/CameraScreen';
import { RawStudioScreen } from './src/screens/RawStudioScreen';
import { RollScreen } from './src/screens/RollScreen';
import { SyncScreen } from './src/screens/SyncScreen';
import { ObturaProvider, useObtura } from './src/state/store';
import type { AppTab } from './src/state/types';
import { parsePairingUri } from './src/sync/pairing';
import { BRAND_ICON } from './src/theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from './src/theme/tokens';

const NAV_TABS: { id: AppTab; label: string }[] = [
  { id: 'camera', label: 'Visor' },
  { id: 'raw', label: 'Lab' },
  { id: 'academy', label: 'Academia' },
  { id: 'roll', label: 'Rolo' },
  { id: 'sync', label: 'Sistema' },
];

const ObturaShell: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    isSecureLockScreen,
    desktopViewportMode,
    setDesktopViewportMode,
    toast,
    syncPrefs,
  } = useObtura();
  const { width, height } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 900;
  const landscape = usesLandscapeLayout(width, height, isWideWeb && desktopViewportMode === 's24-frame');
  const [viewfinderLevel, selectViewfinderLevel] = useViewfinderLevel();
  const [pairingUri, setPairingUri] = useState<string>();

  useEffect(() => {
    if (Platform.OS !== 'android' || isSecureLockScreen) return;
    const handleLaunchIntent = (intent: { rawUri?: string | null }) => {
      const uri = intent.rawUri;
      if (!uri?.startsWith('obtura://pair?')) return;
      try {
        parsePairingUri(uri);
        setPairingUri(uri);
        setActiveTab('sync');
      } catch {
        // Leave the current screen in place for an invalid link.
      }
    };
    handleLaunchIntent(getLaunchCameraIntent());
    return addLaunchIntentListener(handleLaunchIntent);
  }, [isSecureLockScreen, setActiveTab]);

  const visibleTabs = isSecureLockScreen
    ? NAV_TABS.filter((t) => t.id === 'camera' || t.id === 'roll')
    : NAV_TABS;

  const screen = isSecureLockScreen && activeTab !== 'camera' && activeTab !== 'roll'
    ? 'camera'
    : activeTab;

  const showBrandBar = isWideWeb || (screen !== 'camera' && !landscape);

  const renderScreen = () => {
    switch (screen) {
      case 'camera':
        return (
          <CameraScreen
            landscape={landscape}
            level={isSecureLockScreen ? 'essential' : viewfinderLevel}
            onSelectLevel={selectViewfinderLevel}
          />
        );
      case 'raw':
        return <RawStudioScreen />;
      case 'academy':
        return <AcademyScreen />;
      case 'roll':
        return <RollScreen />;
      case 'sync':
        return <SyncScreen initialPairingUri={pairingUri} />;
    }
  };

  const appSurface = (
    <SafeAreaView
      style={[
        styles.appContainer,
        isWideWeb && desktopViewportMode === 's24-frame' && styles.s24Chassis,
        isWideWeb && desktopViewportMode === 'darkroom-wide' && styles.darkroomWide,
      ]}
      edges={['top', 'right', 'bottom', 'left']}
    >
      {/* Minimal brand strip; the camera screen keeps the full viewfinder */}
      {showBrandBar && (
      <View style={styles.brandBar}>
        <MachinedChassisBackdrop variant="anodized" topHighlight={false} />
        <View style={styles.brandLeft}>
          <Image source={BRAND_ICON} style={styles.brandLogo} />
          <View>
            <View style={styles.brandTitleRow}>
              <Text style={styles.brandTitle}>OBTURA</Text>
            </View>
            <View style={styles.brandSubRow}>
              <View
                style={[
                  styles.brandLed,
                  {
                    backgroundColor: isSecureLockScreen
                      ? COLORS.crimson
                      : syncPrefs.connected
                        ? COLORS.emerald
                        : COLORS.amber,
                  },
                ]}
              />
              <Text style={styles.brandSub}>
                {isSecureLockScreen
                  ? 'Tela bloqueada'
                  : syncPrefs.connected
                    ? 'Homelab conectado'
                    : 'Offline local'}
              </Text>
            </View>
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
      )}

      {/* Secure Lockscreen Banner */}
      {isSecureLockScreen && (
        <View style={styles.lockBanner}>
          <Text style={styles.lockBannerText}>
            Tela bloqueada · desbloqueie para acessar o rolo e ajustes
          </Text>
        </View>
      )}

      <View style={[styles.screenFrame, landscape && styles.screenFrameLandscape]}>
        <View style={styles.screenHost}>{renderScreen()}</View>
        <View style={landscape ? styles.tabRail : styles.tabBar} accessibilityRole="tablist">
          <MachinedChassisBackdrop variant="dock" topHighlight={!landscape} />
          {visibleTabs.map((tab) => {
            const active = screen === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => {
                  if (screen !== tab.id) {
                    triggerMechanicalHaptic('dial_tick');
                  }
                  setActiveTab(tab.id);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
              >
                {active && !landscape && <View style={styles.tabActiveHairline} />}
                <DockHardwareIcon tab={tab.id} active={active} />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {isSecureLockScreen && tab.id === 'roll' ? 'Sessão' : tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Toast Notification Pill */}
      {toast && (
        <View
          pointerEvents="none"
          style={[
            styles.toastPill,
            landscape && styles.toastLandscape,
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
    overflow: 'hidden',
    position: 'relative',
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
  brandSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  brandLed: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
  },
  brandSub: {
    color: COLORS.textSecondary,
    fontSize: 9.5,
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
    minHeight: 0,
    minWidth: 0,
  },
  screenFrame: {
    flex: 1,
    minHeight: 0,
  },
  screenFrameLandscape: {
    flexDirection: 'row-reverse',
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
  toastLandscape: {
    bottom: 12,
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
    borderTopColor: COLORS.borderStrong,
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  tabRail: {
    width: 64,
    backgroundColor: '#0C0E12',
    borderRightWidth: 1,
    borderRightColor: COLORS.borderStrong,
    padding: 4,
    gap: 3,
    overflow: 'hidden',
    position: 'relative',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 3,
    position: 'relative',
  },
  tabBtnActive: {
    backgroundColor: 'rgba(9, 11, 15, 0.72)',
    borderColor: 'rgba(245, 166, 35, 0.36)',
    borderTopColor: 'rgba(0, 0, 0, 0.85)',
    borderBottomColor: 'rgba(255, 255, 255, 0.16)',
  },
  tabActiveHairline: {
    position: 'absolute',
    top: 1,
    width: 24,
    height: 2.2,
    borderRadius: 2,
    backgroundColor: COLORS.amber,
  },
  tabLabel: {
    color: COLORS.textSecondary,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  tabLabelActive: {
    color: COLORS.amber,
    fontWeight: '800',
  },
});
