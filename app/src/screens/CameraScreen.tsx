import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  S24_LENS_SPECS,
  VIEWFINDER_SCENES,
  formatShutterSpeed,
  type AspectRatio,
  type CompositionGuide,
  type LensId,
} from '../camera/presets';
import { getMissionById, getQuickMissionById } from '../learning/index';
import { getPhotoSpotById } from '../learning/spotsAtlas';
import { CoachBanner } from '../components/CoachBanner';
import { HistogramSvg } from '../components/HistogramSvg';
import { ProViewfinderCanvas, simulatedViewfinder } from '../components/ProViewfinderCanvas';
import { ShutterButton } from '../components/ShutterButton';
import { TactileDial } from '../components/TactileDial';
import { useObtura } from '../state/store';
import type { ActiveDial, ShootingMode } from '../state/types';
import { getSceneImage } from '../theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';

const GUIDE_ORDER: CompositionGuide[] = [
  'thirds',
  'golden-spiral',
  'dynamic-symmetry',
  'center',
  'none',
];

const GUIDE_LABELS: Record<CompositionGuide, string> = {
  thirds: '3×3',
  'golden-spiral': 'φ Espiral',
  'dynamic-symmetry': 'Simetria',
  center: 'Mira',
  none: 'Sem Guia',
};

const ASPECT_ORDER: AspectRatio[] = ['4:3', '3:2', '16:9', '65:24'];

const MODE_ITEMS: { id: ShootingMode; label: string }[] = [
  { id: 'pro', label: 'PRO' },
  { id: 'snap', label: 'RUA SNAP' },
  { id: 'dual', label: 'DUAL' },
  { id: 'raw50', label: 'RAW 50MP' },
  { id: 'night', label: 'NOITE' },
  { id: 'aeb', label: 'AEB' },
];

const LENS_ITEMS: { id: LensId; badge: string; mm: string }[] = [
  { id: 'ultrawide', badge: '0.6x', mm: '13mm' },
  { id: 'wide', badge: '1x', mm: '24mm' },
  { id: 'tele3x', badge: '3x', mm: '69mm' },
  { id: 'front', badge: 'FR', mm: '26mm' },
];

export const CameraScreen: React.FC = () => {
  const {
    cameraSettings,
    updateCameraSettings,
    shootingMode,
    applyShootingMode,
    activeDial,
    setActiveDial,
    activeSceneId,
    setActiveSceneId,
    hud,
    toggleHud,
    setCompositionGuide,
    tapFocusPoint,
    handleTapFocus,
    shutterFlashing,
    triggerCapture,
    telemetry,
    orientation,
    sunlight,
    coachTips,
    allRecipes,
    activeRecipe,
    selectRecipe,
    visibleCaptures,
    isSecureLockScreen,
    setSelectedPhotoId,
    setActiveTab,
    academy,
    syncPrefs,
  } = useObtura();

  const lastCapture = visibleCaptures[0];
  const activeSpot = academy.activeSpotId ? getPhotoSpotById(academy.activeSpotId) : undefined;
  const activeMission = academy.activeMissionId
    ? getMissionById(academy.activeMissionId) ?? getQuickMissionById(academy.activeMissionId)
    : undefined;

  const cycleGuide = () => {
    const idx = GUIDE_ORDER.indexOf(hud.guide);
    const next = GUIDE_ORDER[(idx + 1) % GUIDE_ORDER.length];
    setCompositionGuide(next);
  };

  const cycleAspect = () => {
    const idx = ASPECT_ORDER.indexOf(cameraSettings.aspectRatio);
    const next = ASPECT_ORDER[(idx + 1) % ASPECT_ORDER.length];
    updateCameraSettings({ aspectRatio: next });
  };

  const toggleFormat = () => {
    updateCameraSettings({
      captureFormat: cameraSettings.captureFormat === 'raw+jpeg' ? 'jpeg' : 'raw+jpeg',
    });
  };

  const toggleDial = (dial: Exclude<ActiveDial, null>) => {
    setActiveDial(activeDial === dial ? null : dial);
  };

  const getCurrentDialValue = (): number | 'auto' => {
    if (activeDial === 'iso') return cameraSettings.iso;
    if (activeDial === 'shutter') return cameraSettings.shutterSpeedSec;
    if (activeDial === 'ev') return cameraSettings.evCompensation;
    if (activeDial === 'focus') return cameraSettings.focusDistanceMeters;
    if (activeDial === 'wb') return cameraSettings.whiteBalanceKelvin;
    return 'auto';
  };

  const handleDialSelect = (val: number | 'auto') => {
    if (activeDial === 'iso') updateCameraSettings({ iso: val });
    else if (activeDial === 'shutter') updateCameraSettings({ shutterSpeedSec: val });
    else if (activeDial === 'ev' && typeof val === 'number')
      updateCameraSettings({ evCompensation: val });
    else if (activeDial === 'focus') updateCameraSettings({ focusDistanceMeters: val });
    else if (activeDial === 'wb') updateCameraSettings({ whiteBalanceKelvin: val });
  };

  const handleSwapDual = () => {
    const prevPrimary = cameraSettings.lensId;
    const prevSecondary = cameraSettings.secondaryLensId;
    updateCameraSettings({
      lensId: prevSecondary,
      secondaryLensId: prevPrimary,
    });
  };

  const paramPills: {
    id: Exclude<ActiveDial, null>;
    label: string;
    value: string;
    isManual: boolean;
  }[] = [
    {
      id: 'iso',
      label: 'ISO',
      value: cameraSettings.iso === 'auto' ? `A ${telemetry.effectiveIso}` : `${cameraSettings.iso}`,
      isManual: cameraSettings.iso !== 'auto',
    },
    {
      id: 'shutter',
      label: 'S',
      value:
        cameraSettings.shutterSpeedSec === 'auto'
          ? `A ${formatShutterSpeed(telemetry.effectiveShutterSec)}`
          : formatShutterSpeed(cameraSettings.shutterSpeedSec),
      isManual: cameraSettings.shutterSpeedSec !== 'auto',
    },
    {
      id: 'ev',
      label: 'EV',
      value:
        cameraSettings.evCompensation > 0
          ? `+${cameraSettings.evCompensation.toFixed(1)}`
          : cameraSettings.evCompensation.toFixed(1),
      isManual: Math.abs(cameraSettings.evCompensation) > 0.05,
    },
    {
      id: 'focus',
      label: 'MF',
      value:
        cameraSettings.focusDistanceMeters === 'auto'
          ? 'AF-C'
          : cameraSettings.focusDistanceMeters >= 25
            ? '∞'
            : `${cameraSettings.focusDistanceMeters.toFixed(1)}m`,
      isManual: cameraSettings.focusDistanceMeters !== 'auto',
    },
    {
      id: 'wb',
      label: 'WB',
      value:
        cameraSettings.whiteBalanceKelvin === 'auto'
          ? `A ${Math.round(telemetry.effectiveKelvin / 100) * 100}K`
          : `${cameraSettings.whiteBalanceKelvin}K`,
      isManual: cameraSettings.whiteBalanceKelvin !== 'auto',
    },
  ];

  return (
    <View style={styles.root}>
      {/* Optical Viewfinder Area */}
      <View style={styles.viewfinderWrap}>
        <ProViewfinderCanvas
          sceneId={activeSceneId}
          settings={cameraSettings}
          adjustments={activeRecipe.adjustments}
          exposureDeltaEv={telemetry.exposureDeltaEv ?? 0}
          effectiveKelvin={telemetry.effectiveKelvin}
          highlightClippingPct={telemetry.highlightClippingPct}
          focusSharpnessScore={telemetry.focusSharpnessScore}
          rollDeg={orientation.rollDeg}
          pitchDeg={orientation.pitchDeg}
          hud={hud}
          tapFocusPoint={tapFocusPoint}
          shutterFlashing={shutterFlashing}
          onTapFocus={handleTapFocus}
          onSwapDualLenses={handleSwapDual}
          onSelectSecondaryLens={(secondaryLensId) => updateCameraSettings({ secondaryLensId })}
        />

        {/* Top Optical HUD Overlay */}
        <View style={[styles.topHud, { pointerEvents: 'box-none' }]}>
          <View style={styles.topHudRow}>
            {/* Left Badges: Format, Resolution, Aspect, Solar, Sync */}
            <View style={styles.topBadgesCol}>
              <View style={styles.badgeStrip}>
                <Pressable onPress={toggleFormat} style={styles.hudChip}>
                  <Text style={styles.hudChipAmber}>
                    {cameraSettings.captureFormat === 'raw+jpeg' ? 'DNG+JPG 12b' : 'JPEG 8b'}
                  </Text>
                </Pressable>
                {cameraSettings.resolutionMode === '50mp' && (
                  <View style={[styles.hudChip, styles.hudChipCrimson]}>
                    <Text style={styles.hudChipCrimsonText}>50MP</Text>
                  </View>
                )}
                {cameraSettings.bracketingMode !== 'off' && (
                  <View style={[styles.hudChip, styles.hudChipAmberBorder]}>
                    <Text style={styles.hudChipAmber}>AEB ±2EV</Text>
                  </View>
                )}
                <Pressable onPress={cycleAspect} style={styles.hudChip}>
                  <Text style={styles.hudChipText}>
                    {cameraSettings.aspectRatio === '65:24' ? 'XPAN 65:24' : cameraSettings.aspectRatio}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setActiveTab('sync')}
                  style={styles.hudChip}
                >
                  <View
                    style={[
                      styles.syncDot,
                      {
                        backgroundColor: syncPrefs.connected ? COLORS.emerald : COLORS.amber,
                      },
                    ]}
                  />
                  <Text style={styles.hudChipText}>
                    {syncPrefs.connected ? 'Tailscale' : 'Local'}
                  </Text>
                </Pressable>
              </View>

              {/* São Paulo Sun/Light Phase + Active Spot/Mission */}
              <View style={styles.badgeStrip}>
                <View style={styles.sunPill}>
                  <Text style={styles.sunPillText}>
                    LUZ · {sunlight.phaseLabelPtBr} · {sunlight.activeWindowLabel}
                  </Text>
                </View>
                {(activeSpot || activeMission) && (
                  <Pressable
                    onPress={() => setActiveTab('academy')}
                    style={styles.missionPill}
                  >
                    <Text style={styles.missionPillText} numberOfLines={1}>
                      ◎ {activeSpot ? activeSpot.name : activeMission?.title}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>

            {/* Right Live RGB+Luma Histogram */}
            {hud.showHistogram && (
              <HistogramSvg
                luma={telemetry.lumaHistogram}
                red={telemetry.redHistogram}
                green={telemetry.greenHistogram}
                blue={telemetry.blueHistogram}
                width={112}
                height={38}
                clipHighlightsPct={telemetry.highlightClippingPct}
                crushShadowsPct={telemetry.shadowCrushingPct}
              />
            )}
          </View>

          {/* Instrument Toggles + Scene Switcher */}
          <View style={styles.instrumentRow}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.instrumentScroll}
            >
              <Pressable onPress={cycleGuide} style={[styles.toolChip, hud.guide !== 'none' && styles.toolChipActive]}>
                <Text style={[styles.toolChipText, hud.guide !== 'none' && styles.toolChipTextActive]}>
                  Guia: {GUIDE_LABELS[hud.guide]}
                </Text>
              </Pressable>
              <Pressable onPress={() => toggleHud('showZebra')} style={[styles.toolChip, hud.showZebra && styles.toolChipCrimson]}>
                <Text style={[styles.toolChipText, hud.showZebra && styles.toolChipCrimsonText]}>Zebra</Text>
              </Pressable>
              <Pressable onPress={() => toggleHud('showPeaking')} style={[styles.toolChip, hud.showPeaking && styles.toolChipCyan]}>
                <Text style={[styles.toolChipText, hud.showPeaking && styles.toolChipCyanText]}>Peaking</Text>
              </Pressable>
              <Pressable onPress={() => toggleHud('showLevel')} style={[styles.toolChip, hud.showLevel && styles.toolChipActive]}>
                <Text style={[styles.toolChipText, hud.showLevel && styles.toolChipTextActive]}>Nível</Text>
              </Pressable>
              <Pressable onPress={() => toggleHud('showHistogram')} style={[styles.toolChip, hud.showHistogram && styles.toolChipActive]}>
                <Text style={[styles.toolChipText, hud.showHistogram && styles.toolChipTextActive]}>Hist</Text>
              </Pressable>
              <Pressable onPress={() => toggleHud('showCoach')} style={[styles.toolChip, hud.showCoach && styles.toolChipActive]}>
                <Text style={[styles.toolChipText, hud.showCoach && styles.toolChipTextActive]}>Coach</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>

        {/* Bottom-of-Viewfinder Demo Scene Switcher + Live Coach */}
        <View style={[styles.viewfinderFooter, { pointerEvents: 'box-none' }]}>
          {simulatedViewfinder && <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sceneSwitcher}
          >
            <Text style={styles.sceneTagLabel}>CENA:</Text>
            {VIEWFINDER_SCENES.map((sc) => {
              const active = sc.id === activeSceneId;
              const shortTitle = sc.title.split('·')[0].trim();
              return (
                <Pressable
                  key={sc.id}
                  onPress={() => setActiveSceneId(sc.id)}
                  style={[styles.scenePill, active && styles.scenePillActive]}
                >
                  <Text style={[styles.scenePillText, active && styles.scenePillTextActive]}>
                    {shortTitle}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>}

          {hud.showCoach && coachTips.length > 0 && (
            <CoachBanner
              tip={coachTips[0]}
              onApplyPatch={(patch) => updateCameraSettings(patch)}
            />
          )}
        </View>
      </View>

      {/* Thumb-Zone Precision Control Deck */}
      <View style={styles.controlDeck}>
        {/* Expanded Mechanical Rotary Dial */}
        {activeDial && (
          <TactileDial
            dial={activeDial}
            lensId={cameraSettings.lensId}
            currentValue={getCurrentDialValue()}
            onSelectValue={handleDialSelect}
            onClose={() => setActiveDial(null)}
          />
        )}

        {/* Quick Film Recipe Selector Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.recipeStrip}
        >
          {allRecipes.map((rec) => {
            const active = rec.id === activeRecipe.id;
            return (
              <Pressable
                key={rec.id}
                onPress={() => selectRecipe(rec.id)}
                style={[styles.recipeChip, active && styles.recipeChipActive]}
              >
                <View style={styles.recipeSwatchDots}>
                  <View style={[styles.swatchDot, { backgroundColor: rec.swatches[1] }]} />
                  <View style={[styles.swatchDot, { backgroundColor: rec.swatches[2] }]} />
                </View>
                <Text style={[styles.recipeCode, active && styles.recipeCodeActive]}>
                  {rec.slot ?? rec.shortCode}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* S24 Lens Strip + Shooting Mode Strip */}
        <View style={styles.lensModeRow}>
          <View style={styles.lensCluster}>
            {LENS_ITEMS.map((lens) => {
              const active = cameraSettings.lensId === lens.id;
              return (
                <Pressable
                  key={lens.id}
                  onPress={() => updateCameraSettings({ lensId: lens.id })}
                  style={[styles.lensBtn, active && styles.lensBtnActive]}
                >
                  <Text style={[styles.lensBadge, active && styles.lensBadgeActive]}>
                    {lens.badge}
                  </Text>
                  <Text style={[styles.lensMm, active && styles.lensMmActive]}>
                    {lens.mm}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() =>
                applyShootingMode(cameraSettings.dualCamEnabled ? 'pro' : 'dual')
              }
              style={[styles.lensBtn, cameraSettings.dualCamEnabled && styles.lensBtnDual]}
            >
              <Text
                style={[
                  styles.lensBadge,
                  cameraSettings.dualCamEnabled && styles.lensBadgeDual,
                ]}
              >
                DUAL
              </Text>
              <Text
                style={[
                  styles.lensMm,
                  cameraSettings.dualCamEnabled && styles.lensBadgeDual,
                ]}
              >
                {S24_LENS_SPECS[cameraSettings.secondaryLensId].equiv35mm}mm
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Parameter Readout Pills (ISO, S, EV, MF, WB) */}
        <View style={styles.paramRow}>
          {paramPills.map((p) => {
            const isOpen = activeDial === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => toggleDial(p.id)}
                style={[
                  styles.paramPill,
                  isOpen && styles.paramPillOpen,
                  p.isManual && !isOpen && styles.paramPillManual,
                ]}
              >
                <Text style={[styles.paramLabel, isOpen && styles.paramLabelOpen]}>
                  {p.label}
                </Text>
                <Text
                  style={[
                    styles.paramValue,
                    (isOpen || p.isManual) && styles.paramValueAmber,
                  ]}
                  numberOfLines={1}
                >
                  {p.value}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Mode Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.modeStrip}
        >
          {MODE_ITEMS.map((m) => {
            const active = shootingMode === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => applyShootingMode(m.id)}
                style={[styles.modePill, active && styles.modePillActive]}
              >
                <Text style={[styles.modeText, active && styles.modeTextActive]}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Bottom Machined Shutter Bar */}
        <View style={styles.shutterBar}>
          <Pressable
            onPress={() => {
              if (lastCapture) setSelectedPhotoId(lastCapture.id);
              setActiveTab('roll');
            }}
            style={styles.lastThumbWrap}
          >
            {lastCapture ? (
              <Image
                source={lastCapture.localFileUri ? { uri: lastCapture.localFileUri } : getSceneImage(lastCapture.sceneId)}
                style={styles.lastThumbImg}
              />
            ) : (
              <View style={styles.lastThumbEmpty} />
            )}
            <View style={styles.thumbCountBadge}>
              <Text style={styles.thumbCountText}>{visibleCaptures.length}</Text>
            </View>
          </Pressable>

          <ShutterButton
            onPress={() => void triggerCapture()}
            isRawArmed={cameraSettings.captureFormat === 'raw+jpeg'}
            isDualCam={cameraSettings.dualCamEnabled}
            isAeb={cameraSettings.bracketingMode !== 'off'}
          />

          <Pressable
            onPress={() => setActiveTab('raw')}
            style={[styles.rawShortcutBtn, isSecureLockScreen && { opacity: 0.45 }]}
          >
            <Text style={styles.rawShortcutTitle}>
              {isSecureLockScreen ? 'BLOQ.' : 'LAB RAW'}
            </Text>
            <Text style={styles.rawShortcutSub} numberOfLines={1}>
              {activeRecipe.shortCode}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.obsidian,
  },
  viewfinderWrap: {
    flex: 1,
    minHeight: 280,
    position: 'relative',
    backgroundColor: '#050608',
  },
  topHud: {
    position: 'absolute',
    top: 8,
    left: 10,
    right: 10,
    gap: 6,
    zIndex: 10,
  },
  topHudRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  topBadgesCol: {
    flex: 1,
    gap: 5,
  },
  badgeStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    alignItems: 'center',
  },
  hudChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.hudGlass,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  hudChipAmberBorder: {
    borderColor: COLORS.borderBrass,
  },
  hudChipCrimson: {
    backgroundColor: COLORS.crimsonSoft,
    borderColor: COLORS.crimson,
  },
  hudChipAmber: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  hudChipCrimsonText: {
    color: COLORS.crimson,
    fontSize: 9,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  hudChipText: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sunPill: {
    backgroundColor: 'rgba(245, 166, 35, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 166, 35, 0.3)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  sunPillText: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  missionPill: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: 190,
  },
  missionPillText: {
    color: COLORS.cyan,
    fontSize: 9,
    fontWeight: '700',
  },
  instrumentRow: {
    flexDirection: 'row',
  },
  instrumentScroll: {
    gap: 5,
  },
  toolChip: {
    backgroundColor: COLORS.hudGlass,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  toolChipActive: {
    borderColor: COLORS.borderBrass,
    backgroundColor: 'rgba(245, 166, 35, 0.16)',
  },
  toolChipCrimson: {
    borderColor: COLORS.crimson,
    backgroundColor: COLORS.crimsonSoft,
  },
  toolChipCyan: {
    borderColor: COLORS.cyan,
    backgroundColor: COLORS.cyanSoft,
  },
  toolChipText: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '700',
  },
  toolChipTextActive: {
    color: COLORS.amber,
  },
  toolChipCrimsonText: {
    color: COLORS.crimson,
  },
  toolChipCyanText: {
    color: COLORS.cyan,
  },
  viewfinderFooter: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 8,
    gap: 6,
    zIndex: 9,
  },
  sceneSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sceneTagLabel: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    backgroundColor: COLORS.hudGlass,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
  },
  scenePill: {
    backgroundColor: COLORS.hudGlass,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  scenePillActive: {
    backgroundColor: COLORS.textPrimary,
    borderColor: COLORS.textPrimary,
  },
  scenePillText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  scenePillTextActive: {
    color: COLORS.textInverse,
  },
  controlDeck: {
    backgroundColor: COLORS.chassis,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderHairline,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 7,
  },
  recipeStrip: {
    gap: 6,
    paddingVertical: 1,
  },
  recipeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  recipeChipActive: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amber,
  },
  recipeSwatchDots: {
    flexDirection: 'row',
    gap: 2,
  },
  swatchDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  recipeCode: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  recipeCodeActive: {
    color: COLORS.amber,
  },
  lensModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lensCluster: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 3,
  },
  lensBtn: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  lensBtnActive: {
    backgroundColor: COLORS.elevated,
    borderWidth: 1,
    borderColor: COLORS.borderBrass,
  },
  lensBtnDual: {
    backgroundColor: COLORS.cyanSoft,
    borderWidth: 1,
    borderColor: COLORS.cyan,
  },
  lensBadge: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  lensBadgeActive: {
    color: COLORS.amber,
  },
  lensBadgeDual: {
    color: COLORS.cyan,
  },
  lensMm: {
    color: COLORS.textMuted,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
  lensMmActive: {
    color: COLORS.textSecondary,
  },
  paramRow: {
    flexDirection: 'row',
    gap: 5,
  },
  paramPill: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingVertical: 5,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  paramPillOpen: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amber,
  },
  paramPillManual: {
    borderColor: 'rgba(245, 166, 35, 0.28)',
  },
  paramLabel: {
    color: COLORS.textMuted,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  paramLabelOpen: {
    color: COLORS.amber,
  },
  paramValue: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 1,
    ...TABULAR_NUMS,
  },
  paramValueAmber: {
    color: COLORS.amber,
  },
  modeStrip: {
    gap: 6,
    justifyContent: 'center',
    flexGrow: 1,
  },
  modePill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  modePillActive: {
    backgroundColor: 'rgba(245, 166, 35, 0.14)',
  },
  modeText: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  modeTextActive: {
    color: COLORS.amber,
  },
  shutterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 2,
  },
  lastThumbWrap: {
    width: 52,
    height: 52,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: COLORS.machined,
  },
  lastThumbImg: {
    width: '100%',
    height: '100%',
  },
  lastThumbEmpty: {
    flex: 1,
    backgroundColor: COLORS.machined,
  },
  thumbCountBadge: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    backgroundColor: 'rgba(9,10,12,0.85)',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  thumbCountText: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  rawShortcutBtn: {
    width: 68,
    height: 48,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderBrass,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  rawShortcutTitle: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  rawShortcutSub: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
    ...TABULAR_NUMS,
  },
});
