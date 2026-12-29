import React from 'react';
import { requireNativeView } from 'expo';
import {
  AppState,
  Image,
  PermissionsAndroid,
  type ViewProps,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';

import {
  S24_LENS_SPECS,
  VIEWFINDER_SCENES,
  getSceneById,
  type LensId,
  type ManualCameraSettings,
} from '../camera/presets';
import { buildCssFilterPreview, type RawAdjustments } from '../raw/index';
import type { HudToggles } from '../state/types';
import { getSceneImage } from '../theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';
import { getCameraCapabilities, isNativeCamera2Available } from '../../modules/obtura-camera/src/index';
import { CompositionOverlay } from './CompositionOverlay';

type CameraPreviewProps = ViewProps & {
  concurrentMode: boolean;
  aspectRatio: string;
  lookJson: string;
  onTapFocus: (event: { nativeEvent: { x: number; y: number } }) => void;
};

const AndroidPreview =
  Platform.OS === 'android' && isNativeCamera2Available()
    ? requireNativeView<CameraPreviewProps>('ObturaCamera')
    : null;

export const simulatedViewfinder =
  Platform.OS !== 'android' || process.env.EXPO_PUBLIC_DEMO_MODE === '1';

function HardwarePreview({
  settings,
  onTapFocus,
  lookJson,
}: Pick<ProViewfinderCanvasProps, 'settings' | 'onTapFocus'> & { lookJson: string }) {
  const [appActive, setAppActive] = React.useState(AppState.currentState === 'active');
  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  const [state, setState] = React.useState<'loading' | 'ready' | 'denied' | 'unavailable'>(
    AndroidPreview ? 'loading' : 'unavailable',
  );

  const enableCamera = React.useCallback(async () => {
    setState('loading');
    try {
      const permission = PermissionsAndroid.PERMISSIONS.CAMERA;
      const granted = (await PermissionsAndroid.check(permission)) ||
        (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
      if (!granted) {
        setState('denied');
        return;
      }
      await getCameraCapabilities();
      setState('ready');
    } catch {
      setState('unavailable');
    }
  }, []);

  React.useEffect(() => {
    if (AndroidPreview) void enableCamera();
  }, [enableCamera]);

  if (!appActive) return null;
  if (state === 'ready' && AndroidPreview) {
    return (
      <AndroidPreview
        style={StyleSheet.absoluteFill}
        concurrentMode={settings.dualCamEnabled}
        aspectRatio={settings.aspectRatio}
        lookJson={lookJson}
        onTapFocus={({ nativeEvent: { x, y } }) => onTapFocus(x, y)}
      />
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, styles.previewStatus]}>
      <Text style={styles.reticleTag}>
        {state === 'loading' ? 'Abrindo câmera…' :
          state === 'denied' ? 'Permita o acesso à câmera para fotografar' : 'Câmera indisponível'}
      </Text>
      {state === 'denied' && (
        <Pressable accessibilityRole="button" onPress={enableCamera}>
          <Text style={styles.reticleTag}>Solicitar acesso</Text>
        </Pressable>
      )}
    </View>
  );
}

interface ProViewfinderCanvasProps {
  sceneId: string;
  settings: ManualCameraSettings;
  adjustments: RawAdjustments;
  exposureDeltaEv: number;
  effectiveKelvin: number;
  highlightClippingPct: number;
  focusSharpnessScore: number;
  rollDeg: number;
  pitchDeg: number;
  hud: HudToggles;
  tapFocusPoint: { x: number; y: number; locked: boolean } | null;
  shutterFlashing: boolean;
  onTapFocus: (x: number, y: number, lockAe?: boolean) => void;
  onSwapDualLenses: () => void;
  onSelectSecondaryLens: (lens: LensId) => void;
}

const DUAL_SECONDARY_OPTIONS: { id: LensId; label: string }[] = [
  { id: 'ultrawide', label: '13mm' },
  { id: 'tele3x', label: '69mm' },
  { id: 'front', label: 'Front' },
];

export const ProViewfinderCanvas: React.FC<ProViewfinderCanvasProps> = ({
  sceneId,
  settings,
  adjustments,
  exposureDeltaEv,
  effectiveKelvin,
  highlightClippingPct,
  focusSharpnessScore,
  rollDeg,
  pitchDeg,
  hud,
  tapFocusPoint,
  shutterFlashing,
  onTapFocus,
  onSwapDualLenses,
  onSelectSecondaryLens,
}) => {
  const scene = getSceneById(sceneId);
  const preview = buildCssFilterPreview(adjustments);
  const lookJson = React.useMemo(
    () => JSON.stringify({ adjustments }),
    [adjustments],
  );

  // Real-time optical physics preview
  const lensScale =
    settings.lensId === 'ultrawide'
      ? 1.0
      : settings.lensId === 'wide'
        ? 1.14
        : settings.lensId === 'tele3x'
          ? 1.56
          : 1.24;

  // Exposure brightness multiplier driven by manual EV delta
  const evBrightness = Math.max(0.42, Math.min(1.85, Math.pow(2, exposureDeltaEv * 0.34)));

  // Optical defocus blur when manual focus deviates from subject distance
  const focusBlurPx =
    typeof settings.focusDistanceMeters === 'number'
      ? Math.min(
          6.5,
          Math.max(
            0,
            Math.abs(settings.focusDistanceMeters - scene.subjectDistanceMeters) *
              (settings.lensId === 'ultrawide' ? 0.14 : settings.lensId === 'tele3x' ? 0.55 : 0.34),
          ),
        )
      : 0;

  // Kelvin color temperature tint overlay relative to neutral 5400K
  const kelvinDelta = (effectiveKelvin - 5400) / 3600; // -0.9..+1.1
  const kelvinTintColor =
    kelvinDelta > 0.05
      ? `rgba(255, 168, 76, ${Math.min(0.24, kelvinDelta * 0.22).toFixed(3)})`
      : kelvinDelta < -0.05
        ? `rgba(74, 168, 255, ${Math.min(0.24, Math.abs(kelvinDelta) * 0.22).toFixed(3)})`
        : 'transparent';

  const combinedWebFilter = `${preview.filterString} brightness(${evBrightness.toFixed(2)})${
    focusBlurPx > 0.25 ? ` blur(${focusBlurPx.toFixed(1)}px)` : ''
  }`;

  const secondaryScene =
    VIEWFINDER_SCENES.find((s) => s.id !== scene.id) ?? VIEWFINDER_SCENES[0];
  const secondarySpec = S24_LENS_SPECS[settings.secondaryLensId];

  const handlePress = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    // Normalize within typical viewfinder box
    const x = Math.max(0.1, Math.min(0.9, locationX / 360));
    const y = Math.max(0.12, Math.min(0.88, locationY / 420));
    onTapFocus(x, y, false);
  };

  return (
    <Pressable style={styles.root} onPress={simulatedViewfinder ? handlePress : undefined}>
      {!simulatedViewfinder && (
        <HardwarePreview settings={settings} onTapFocus={onTapFocus} lookJson={lookJson} />
      )}
      {simulatedViewfinder && <>
      <Image
        source={getSceneImage(scene.id)}
        resizeMode="cover"
        style={[
          styles.sceneImage,
          { transform: [{ scale: lensScale }] },
          Platform.OS === 'web'
            ? ({
                filter: combinedWebFilter,
                transition: 'filter 120ms ease-out, transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
              } as unknown as Record<string, unknown>)
            : undefined,
        ]}
      />

      {/* Kelvin White Balance Color Overlay */}
      {kelvinTintColor !== 'transparent' && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: kelvinTintColor },
            Platform.OS === 'web'
              ? ({ mixBlendMode: 'soft-light' } as unknown as Record<string, unknown>)
              : undefined,
          ]}
        />
      )}

      {/* Split Toning Shadows & Highlights */}
      {preview.splitShadowRgba !== 'rgba(0,0,0,0)' && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: preview.splitShadowRgba },
            Platform.OS === 'web'
              ? ({ mixBlendMode: 'multiply' } as unknown as Record<string, unknown>)
              : undefined,
          ]}
        />
      )}
      {preview.splitHighlightRgba !== 'rgba(0,0,0,0)' && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: preview.splitHighlightRgba },
            Platform.OS === 'web'
              ? ({ mixBlendMode: 'screen' } as unknown as Record<string, unknown>)
              : undefined,
          ]}
        />
      )}

      {/* CineStill 800T Crimson-Orange Halation Glow */}
      {preview.halationOpacity > 0.02 && Platform.OS === 'web' && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: Math.min(0.65, preview.halationOpacity * 1.15),
              backgroundImage:
                'radial-gradient(circle at 68% 34%, rgba(255,59,31,0.52) 0%, rgba(255,112,48,0.16) 28%, transparent 62%), radial-gradient(circle at 26% 58%, rgba(255,59,31,0.34) 0%, transparent 45%)',
              mixBlendMode: 'screen',
            } as unknown as Record<string, unknown>,
          ]}
        />
      )}

      {/* Pro-Mist 1/4 Bloom Highlight Diffusion */}
      {preview.bloomOpacity > 0.02 && Platform.OS === 'web' && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: Math.min(0.5, preview.bloomOpacity),
              backgroundImage:
                'radial-gradient(circle at 50% 40%, rgba(255,244,225,0.42) 0%, transparent 68%)',
              mixBlendMode: 'screen',
            } as unknown as Record<string, unknown>,
          ]}
        />
      )}

      {/* Film Grain Texture Overlay */}
      {preview.grainOpacity > 0.02 && Platform.OS === 'web' && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: Math.min(0.32, preview.grainOpacity * 0.9),
              backgroundImage:
                'repeating-radial-gradient(circle at 17% 32%, rgba(255,255,255,0.12) 0, rgba(0,0,0,0.12) 1px, transparent 2px)',
              backgroundSize: `${Math.max(2, Math.round(preview.grainScale * 3))}px ${Math.max(
                2,
                Math.round(preview.grainScale * 3),
              )}px`,
              mixBlendMode: 'overlay',
            } as unknown as Record<string, unknown>,
          ]}
        />
      )}

      {/* Optical Vignette Falloff */}
      {preview.vignetteOpacity > 0.02 && Platform.OS === 'web' && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: Math.min(0.82, preview.vignetteOpacity * 1.15),
              backgroundImage: `radial-gradient(circle at 50% 50%, transparent 46%, ${preview.vignetteColor} 100%)`,
            } as unknown as Record<string, unknown>,
          ]}
        />
      )}

      </>}

      {/* Optical Composition, Level, Zebra & Peaking Overlays */}
      <CompositionOverlay
        guide={hud.guide}
        aspectRatio={settings.aspectRatio}
        showLevel={hud.showLevel}
        rollDeg={rollDeg}
        pitchDeg={pitchDeg}
        showZebra={hud.showZebra}
        highlightClippingPct={highlightClippingPct}
        showPeaking={hud.showPeaking}
        focusSharpnessScore={focusSharpnessScore}
      />

      {/* Tap-to-Focus Optical Reticle */}
      {tapFocusPoint && (
        <View
          pointerEvents="none"
          style={[
            styles.reticle,
            {
              left: `${Math.round(tapFocusPoint.x * 100)}%`,
              top: `${Math.round(tapFocusPoint.y * 100)}%`,
              borderColor: tapFocusPoint.locked ? COLORS.amber : COLORS.textPrimary,
            },
          ]}
        >
          <Text style={styles.reticleTag}>
            {tapFocusPoint.locked ? 'AE/AF LOCK' : 'AF · SPOT'}
          </Text>
        </View>
      )}

      {/* Synchronized Dual-Cam Concurrent Picture-in-Picture Window */}
      {simulatedViewfinder && settings.dualCamEnabled && (
        <View style={styles.dualPipCard}>
          <View style={styles.dualPipHeader}>
            <View style={styles.dualDot} />
            <Text style={styles.dualPipTitle}>
              DUAL · {secondarySpec.equiv35mm}mm
            </Text>
            <Pressable onPress={onSwapDualLenses} style={styles.dualSwapBtn}>
              <Text style={styles.dualSwapText}>⇄</Text>
            </Pressable>
          </View>
          <View style={styles.dualImageBox}>
            <Image
              source={getSceneImage(secondaryScene.id)}
              resizeMode="cover"
              style={[
                styles.dualImage,
                {
                  transform: [
                    {
                      scale:
                        settings.secondaryLensId === 'tele3x'
                          ? 1.5
                          : settings.secondaryLensId === 'ultrawide'
                            ? 1.0
                            : 1.2,
                    },
                  ],
                },
                Platform.OS === 'web'
                  ? ({ filter: preview.filterString } as unknown as Record<string, unknown>)
                  : undefined,
              ]}
            />
            <Text style={styles.dualDeltaTag}>Δ 1.8ms SYNC</Text>
          </View>
          <View style={styles.dualLensPicker}>
            {DUAL_SECONDARY_OPTIONS.filter((o) => o.id !== settings.lensId).map((opt) => {
              const active = settings.secondaryLensId === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => onSelectSecondaryLens(opt.id)}
                  style={[styles.dualChip, active && styles.dualChipActive]}
                >
                  <Text style={[styles.dualChipText, active && styles.dualChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* Native dual-camera selector (the native view renders the PiP preview) */}
      {!simulatedViewfinder && settings.dualCamEnabled && (
        <View style={styles.nativeDualBar} pointerEvents="box-none">
          <Text style={styles.nativeDualLabel}>DUAL · {secondarySpec.equiv35mm}mm</Text>
          {DUAL_SECONDARY_OPTIONS.filter((o) => o.id !== settings.lensId).map((opt) => {
            const active = settings.secondaryLensId === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => onSelectSecondaryLens(opt.id)}
                style={[styles.nativeDualChip, active && styles.nativeDualChipActive]}
              >
                <Text style={[styles.nativeDualChipText, active && styles.nativeDualChipTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable onPress={onSwapDualLenses} style={styles.nativeDualChip}>
            <Text style={styles.nativeDualChipText}>Trocar</Text>
          </Pressable>
        </View>
      )}

      {/* Mechanical Shutter Blackout Flash */}
      {shutterFlashing && <View style={styles.shutterFlash} pointerEvents="none" />}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  previewStatus: { alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#090A0C' },
  root: {
    flex: 1,
    backgroundColor: '#050608',
    overflow: 'hidden',
    position: 'relative',
  },
  sceneImage: {
    width: '100%',
    height: '100%',
  },
  reticle: {
    position: 'absolute',
    width: 62,
    height: 62,
    marginLeft: -31,
    marginTop: -31,
    borderWidth: 1.5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 3,
  },
  reticleTag: {
    backgroundColor: 'rgba(9,10,12,0.82)',
    color: COLORS.amber,
    fontSize: 8,
    fontWeight: '800',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    ...TABULAR_NUMS,
  },
  dualPipCard: {
    position: 'absolute',
    right: 12,
    bottom: 14,
    width: 138,
    backgroundColor: 'rgba(11, 13, 18, 0.90)',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.55)',
    overflow: 'hidden',
    zIndex: 8,
  },
  dualPipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  dualDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.cyan,
  },
  dualPipTitle: {
    flex: 1,
    marginLeft: 5,
    color: COLORS.cyan,
    fontSize: 9,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  dualSwapBtn: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: COLORS.cyanSoft,
  },
  dualSwapText: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
  },
  dualImageBox: {
    height: 84,
    position: 'relative',
    overflow: 'hidden',
  },
  dualImage: {
    width: '100%',
    height: '100%',
  },
  dualDeltaTag: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: 'rgba(9,10,12,0.8)',
    color: COLORS.emerald,
    fontSize: 8,
    fontWeight: '700',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    ...TABULAR_NUMS,
  },
  dualLensPicker: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
  },
  dualChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 3,
    borderRadius: 4,
    backgroundColor: COLORS.machined,
  },
  dualChipActive: {
    backgroundColor: COLORS.cyan,
  },
  dualChipText: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  dualChipTextActive: {
    color: COLORS.textInverse,
  },
  nativeDualBar: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(11, 13, 18, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.45)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 4,
    zIndex: 9,
  },
  nativeDualLabel: {
    color: COLORS.cyan,
    fontSize: 9,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  nativeDualChip: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 99,
    backgroundColor: COLORS.machined,
  },
  nativeDualChipActive: {
    backgroundColor: COLORS.cyan,
  },
  nativeDualChipText: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  nativeDualChipTextActive: {
    color: COLORS.textInverse,
  },
  shutterFlash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    zIndex: 20,
  },
});
