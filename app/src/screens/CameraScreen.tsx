import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { triggerMechanicalHaptic } from '../../modules/obtura-system/src/index';
import {
  VIEWFINDER_SCENES,
  formatShutterSpeed,
  type AspectRatio,
  type CompositionGuide,
  type LensId,
} from '../camera/presets';
import {
  AUTOMATIC_CAPTURE,
  VIEWFINDER_LEVELS,
  canAdjustDial,
  hasCaptureOverrides,
  type ViewfinderLevel,
} from '../camera/viewfinderExperience';
import { getMissionById, getQuickMissionById } from '../learning/index';
import { getPhotoSpotById } from '../learning/spotsAtlas';
import { CoachBanner } from '../components/CoachBanner';
import { HistogramSvg } from '../components/HistogramSvg';
import { ProViewfinderCanvas, simulatedViewfinder } from '../components/ProViewfinderCanvas';
import { RecipeFilters } from '../components/RecipeFilters';
import { recipesForFilter, type RecipeFilter } from '../raw/recipeLibrary';
import { ShutterButton } from '../components/ShutterButton';
import { TactileDial } from '../components/TactileDial';
import {
  MachinedChassisBackdrop,
  ViewfinderOpticalReticles,
} from '../components/TactileMaterials';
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
  thirds: 'Terços',
  'golden-spiral': 'Espiral',
  'dynamic-symmetry': 'Simetria',
  center: 'Centro',
  none: 'Sem guia',
};

const ASPECT_ORDER: AspectRatio[] = ['4:3', '3:2', '16:9', '65:24'];

const MODE_ITEMS: { id: ShootingMode; label: string }[] = [
  { id: 'pro', label: 'Foto única' },
  { id: 'snap', label: 'Rua rápida' },
  { id: 'dual', label: 'Duas câmeras' },
  { id: 'raw50', label: 'RAW 50 MP' },
  { id: 'night', label: 'Noturna' },
  { id: 'aeb', label: 'Exposições múltiplas' },
];

const LENS_ITEMS: { id: LensId; badge: string; label: string; mm: string }[] = [
  { id: 'ultrawide', badge: '0,6×', label: 'Grande angular', mm: '13 mm' },
  { id: 'wide', badge: '1×', label: 'Principal', mm: '24 mm' },
  { id: 'tele3x', badge: '3×', label: 'Teleobjetiva', mm: '69 mm' },
  { id: 'front', badge: 'Frontal', label: 'Frontal', mm: '26 mm' },
];

interface CameraScreenProps {
  landscape: boolean;
  level: ViewfinderLevel;
  onSelectLevel: (level: ViewfinderLevel) => void;
}

export const CameraScreen: React.FC<CameraScreenProps> = ({ landscape, level, onSelectLevel }) => {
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
    rawStudioAdjustments,
    selectRecipe,
    visibleCaptures,
    isSecureLockScreen,
    setSelectedPhotoId,
    setActiveTab,
    academy,
  } = useObtura();

  const [recipeFilter, setRecipeFilter] = React.useState<RecipeFilter>('featured');
  const visibleRecipes = recipesForFilter(allRecipes, recipeFilter, activeRecipe.id);
  const lastCapture = visibleCaptures[0];
  const activeSpot = academy.activeSpotId ? getPhotoSpotById(academy.activeSpotId) : undefined;
  const activeMission = academy.activeMissionId
    ? getMissionById(academy.activeMissionId) ?? getQuickMissionById(academy.activeMissionId)
    : undefined;

  const pro = level === 'pro';
  const guided = level !== 'essential';
  const visibleHud = {
    ...hud,
    guide: guided || activeSpot || activeMission ? hud.guide : ('none' as const),
    showLevel: guided && hud.showLevel,
    showPeaking: pro && hud.showPeaking,
    showZebra: pro && hud.showZebra,
  };
  const visibleDial = activeDial && canAdjustDial(level, activeDial) ? activeDial : null;
  const levelDescription = VIEWFINDER_LEVELS.find((item) => item.id === level)?.description;
  const hasOverrides = !guided && hasCaptureOverrides(cameraSettings);

  const cycleGuide = () => {
    const idx = GUIDE_ORDER.indexOf(hud.guide);
    const next = GUIDE_ORDER[(idx + 1) % GUIDE_ORDER.length];
    setCompositionGuide(next);
  };

  const cycleAspect = () => {
    triggerMechanicalHaptic('dial_tick');
    const idx = ASPECT_ORDER.indexOf(cameraSettings.aspectRatio);
    const next = ASPECT_ORDER[(idx + 1) % ASPECT_ORDER.length];
    updateCameraSettings({ aspectRatio: next });
  };

  const toggleFormat = () => {
    triggerMechanicalHaptic('dial_major');
    updateCameraSettings({
      captureFormat: cameraSettings.captureFormat === 'raw+jpeg' ? 'jpeg' : 'raw+jpeg',
    });
  };

  const toggleDial = (dial: Exclude<ActiveDial, null>) => {
    triggerMechanicalHaptic(activeDial === dial ? 'dial_tick' : 'dial_major');
    setActiveDial(activeDial === dial ? null : dial);
  };

  const formatLux = (lux: number): string => {
    if (lux >= 1000) return `${(lux / 1000).toFixed(1)}k lx`;
    return `${Math.round(lux)} lx`;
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
      label: 'Tempo',
      value:
        cameraSettings.shutterSpeedSec === 'auto'
          ? `A ${formatShutterSpeed(telemetry.effectiveShutterSec)}`
          : formatShutterSpeed(cameraSettings.shutterSpeedSec),
      isManual: cameraSettings.shutterSpeedSec !== 'auto',
    },
    {
      id: 'ev',
      label: pro ? 'Exposição' : 'Brilho',
      value:
        cameraSettings.evCompensation > 0
          ? `+${cameraSettings.evCompensation.toFixed(1)}`
          : cameraSettings.evCompensation.toFixed(1),
      isManual: Math.abs(cameraSettings.evCompensation) > 0.05,
    },
    {
      id: 'focus',
      label: 'Foco',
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
      label: pro ? 'Balanço de branco' : 'Tom',
      value:
        cameraSettings.whiteBalanceKelvin === 'auto'
          ? `A ${Math.round(telemetry.effectiveKelvin / 100) * 100}K`
          : `${cameraSettings.whiteBalanceKelvin}K`,
      isManual: cameraSettings.whiteBalanceKelvin !== 'auto',
    },
  ];

  const resetCapture = () => {
    applyShootingMode('pro');
    updateCameraSettings(AUTOMATIC_CAPTURE);
  };

  const renderToggle = (
    label: string,
    checked: boolean,
    onPress: () => void,
  ) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      style={[styles.toolChip, checked && styles.toolChipActive]}
    >
      <Text style={[styles.toolChipText, checked && styles.toolChipTextActive]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.root, landscape && styles.landscapeRoot]} testID={landscape ? 'camera-landscape' : 'camera-portrait'}>
      <View style={styles.viewfinderWrap} testID="camera-viewfinder">
        <ProViewfinderCanvas
          sceneId={activeSceneId}
          settings={cameraSettings}
          adjustments={rawStudioAdjustments}
          exposureDeltaEv={telemetry.exposureDeltaEv ?? 0}
          effectiveKelvin={telemetry.effectiveKelvin}
          highlightClippingPct={telemetry.highlightClippingPct}
          focusSharpnessScore={telemetry.focusSharpnessScore}
          rollDeg={orientation.rollDeg}
          pitchDeg={orientation.pitchDeg}
          hud={visibleHud}
          tapFocusPoint={tapFocusPoint}
          shutterFlashing={shutterFlashing}
          onTapFocus={handleTapFocus}
          onSwapDualLenses={handleSwapDual}
          onSelectSecondaryLens={(secondaryLensId) => updateCameraSettings({ secondaryLensId })}
        />

        <ViewfinderOpticalReticles />

        <View style={styles.topHud} pointerEvents="box-none">
          <View style={styles.topHudRow} pointerEvents="box-none">
            <View style={styles.topBadgesCol} pointerEvents="box-none">
              {simulatedViewfinder && (
                <Text style={[styles.statusTag, styles.previewTag]}>SIMULAÇÃO</Text>
              )}
              {pro && (
                <View style={styles.topPlateLcd}>
                  <View
                    style={[
                      styles.topPlateLed,
                      {
                        backgroundColor:
                          cameraSettings.captureFormat === 'raw+jpeg'
                            ? COLORS.crimson
                            : COLORS.emerald,
                      },
                    ]}
                  />
                  <Text style={styles.topPlateText}>
                    {cameraSettings.captureFormat === 'raw+jpeg' ? 'RAW+JPG' : 'JPEG'}
                    {' · '}{cameraSettings.aspectRatio}
                    {cameraSettings.resolutionMode === '50mp' ? ' · 50MP' : ''}
                    {typeof orientation.ambientLux === 'number'
                      ? ` · ${formatLux(orientation.ambientLux)}`
                      : ''}
                  </Text>
                </View>
              )}
              {guided && simulatedViewfinder && (
                <Text style={styles.statusTag}>Luz simulada · {sunlight.phaseLabelPtBr}</Text>
              )}
              {(activeSpot || activeMission) && !isSecureLockScreen && (
                <Pressable onPress={() => setActiveTab('academy')} style={styles.missionPill}>
                  <Text style={styles.missionPillText} numberOfLines={1}>
                    {activeSpot?.name ?? activeMission?.title}
                  </Text>
                </Pressable>
              )}
            </View>

            {pro && hud.showHistogram && (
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
        </View>

        {guided && hud.showCoach && coachTips.length > 0 && (
          <View style={styles.viewfinderFooter} pointerEvents="box-none">
            <CoachBanner tip={coachTips[0]} onApplyPatch={updateCameraSettings} />
          </View>
        )}
      </View>

      <View style={[styles.controlDeck, landscape && styles.landscapeDeck]} testID="camera-controls">
        <MachinedChassisBackdrop variant="leatherette" topHighlight={!landscape} showScrews={!landscape} />
        {!isSecureLockScreen && (
          <View style={styles.levelBar} accessibilityRole="tablist" accessibilityLabel="Nível de controle da câmera">
            {VIEWFINDER_LEVELS.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => {
                  if (item.id === level) return;
                  triggerMechanicalHaptic('dial_major');
                  setActiveDial(null);
                  onSelectLevel(item.id);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: level === item.id }}
                accessibilityHint={item.description}
                style={[styles.levelButton, level === item.id && styles.levelButtonActive]}
              >
                <Text style={[styles.levelLabel, level === item.id && styles.levelLabelActive]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {guided ? (
          <ScrollView
            style={landscape ? styles.landscapeOptions : styles.portraitOptions}
            contentContainerStyle={styles.optionsContent}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            <Text style={styles.assistText}>{levelDescription}</Text>

            <View style={styles.paramRow}>
              {paramPills.filter(({ id }) => canAdjustDial(level, id)).map((param) => {
                const isOpen = visibleDial === param.id;
                return (
                  <Pressable
                    key={param.id}
                    onPress={() => toggleDial(param.id)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    accessibilityLabel={`${param.label}: ${param.value}`}
                    style={[
                      styles.paramPill,
                      isOpen && styles.paramPillOpen,
                      param.isManual && !isOpen && styles.paramPillManual,
                    ]}
                  >
                    <View style={styles.paramHeaderRow}>
                      {(isOpen || param.isManual) && <View style={styles.paramManualLed} />}
                      <Text style={[styles.paramLabel, isOpen && styles.paramLabelOpen]}>{param.label}</Text>
                    </View>
                    <Text style={[styles.paramValue, (isOpen || param.isManual) && styles.paramValueAmber]}>
                      {param.value}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {visibleDial && (
              <TactileDial
                dial={visibleDial}
                lensId={cameraSettings.lensId}
                currentValue={getCurrentDialValue()}
                onSelectValue={handleDialSelect}
                onClose={() => setActiveDial(null)}
              />
            )}

            <View style={styles.toolRow}>
              <Pressable onPress={cycleGuide} accessibilityRole="button" style={styles.toolChip}>
                <Text style={styles.toolChipText}>Guia · {GUIDE_LABELS[hud.guide]}</Text>
              </Pressable>
              {renderToggle('Nível', hud.showLevel, () => toggleHud('showLevel'))}
              {renderToggle('Dicas', hud.showCoach, () => toggleHud('showCoach'))}
              {pro && renderToggle('Histograma', hud.showHistogram, () => toggleHud('showHistogram'))}
              {pro && renderToggle('Zebra', hud.showZebra, () => toggleHud('showZebra'))}
              {pro && renderToggle('Realce de foco', hud.showPeaking, () => toggleHud('showPeaking'))}
            </View>

            {pro && (
              <>
                <View style={styles.toolRow}>
                  <Pressable onPress={toggleFormat} accessibilityRole="button" style={styles.toolChip}>
                    <Text style={styles.toolChipText}>
                      Formato · {cameraSettings.captureFormat === 'raw+jpeg' ? 'RAW + JPEG' : 'JPEG'}
                    </Text>
                  </Pressable>
                  <Pressable onPress={cycleAspect} accessibilityRole="button" style={styles.toolChip}>
                    <Text style={styles.toolChipText}>Proporção · {cameraSettings.aspectRatio}</Text>
                  </Pressable>
                </View>
                <View style={styles.toolRow}>
                  {MODE_ITEMS.map((mode) => {
                    const active = shootingMode === mode.id;
                    return (
                      <Pressable
                        key={mode.id}
                        onPress={() => applyShootingMode(mode.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[styles.toolChip, active && styles.toolChipActive]}
                      >
                        <Text style={[styles.toolChipText, active && styles.toolChipTextActive]}>{mode.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            <Text style={styles.optionHeading}>Aparência da foto</Text>
            <RecipeFilters value={recipeFilter} onChange={setRecipeFilter} />
            {visibleRecipes.length === 0 && (
              <Text style={styles.optionHeading}>Suas receitas salvas aparecem aqui.</Text>
            )}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recipeStrip}>
              {visibleRecipes.map((recipe) => {
                const active = recipe.id === activeRecipe.id;
                return (
                  <Pressable
                    key={recipe.id}
                    onPress={() => selectRecipe(recipe.id)}
                    accessibilityRole="button"
                    accessibilityLabel={recipe.name}
                    accessibilityState={{ selected: active }}
                    style={[styles.recipeChip, active && styles.recipeChipActive]}
                  >
                    <View style={styles.recipeSwatchDots}>
                      <View style={[styles.swatchDot, { backgroundColor: recipe.swatches[1] }]} />
                      <View style={[styles.swatchDot, { backgroundColor: recipe.swatches[2] }]} />
                    </View>
                    <Text style={[styles.recipeCode, active && styles.recipeCodeActive]}>
                      {pro ? recipe.slot ?? recipe.shortCode : recipe.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {simulatedViewfinder && (
              <>
                <Text style={styles.optionHeading}>Cenas para praticar</Text>
                <View style={styles.toolRow}>
                  {VIEWFINDER_SCENES.map((scene) => {
                    const active = scene.id === activeSceneId;
                    return (
                      <Pressable
                        key={scene.id}
                        onPress={() => setActiveSceneId(scene.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[styles.toolChip, active && styles.toolChipActive]}
                      >
                        <Text style={[styles.toolChipText, active && styles.toolChipTextActive]}>
                          {scene.title.split('·')[0].trim()}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>
        ) : (
          <View style={[styles.essentialHelp, landscape && styles.landscapeHelp]}>
            {hasOverrides ? (
              <Pressable onPress={resetCapture} accessibilityRole="button" style={styles.toolChip}>
                <Text style={styles.toolChipText}>Voltar ao automático</Text>
              </Pressable>
            ) : (
              <Text style={styles.assistText}>{levelDescription}</Text>
            )}
          </View>
        )}

        <View style={styles.lensCluster} accessibilityLabel="Lentes">
          {LENS_ITEMS.map((lens) => {
            const active = cameraSettings.lensId === lens.id;
            return (
              <Pressable
                key={lens.id}
                onPress={() => {
                  if (cameraSettings.lensId !== lens.id) {
                    triggerMechanicalHaptic('lens_bayonet');
                    updateCameraSettings({ lensId: lens.id });
                  }
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${lens.label}, ${lens.badge}`}
                style={[styles.lensBtn, active && styles.lensBtnActive]}
              >
                <View style={styles.lensBadgeRow}>
                  {active && <View style={styles.bayonetIndexDot} />}
                  <Text style={[styles.lensBadge, active && styles.lensBadgeActive]}>{lens.badge}</Text>
                </View>
                {pro && <Text style={styles.lensMm}>{lens.mm}</Text>}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.shutterBar}>
          <Pressable
            onPress={() => {
              if (lastCapture) setSelectedPhotoId(lastCapture.id);
              setActiveTab('roll');
            }}
            accessibilityRole="button"
            accessibilityLabel={lastCapture ? 'Abrir última foto' : 'Abrir rolo de fotos'}
            style={styles.lastThumbWrap}
          >
            {lastCapture ? (
              <Image
                source={lastCapture.localFileUri ? { uri: lastCapture.localFileUri } : getSceneImage(lastCapture.sceneId)}
                style={styles.lastThumbImg}
              />
            ) : (
              <Text style={styles.shortcutText}>Rolo</Text>
            )}
          </Pressable>

          <ShutterButton
            onPress={() => void triggerCapture()}
            isRawArmed={cameraSettings.captureFormat === 'raw+jpeg'}
            isDualCam={cameraSettings.dualCamEnabled}
            isAeb={cameraSettings.bracketingMode !== 'off'}
          />

          {isSecureLockScreen ? (
            <View style={styles.shortcutPlaceholder} />
          ) : (
            <Pressable
              onPress={() => {
                triggerMechanicalHaptic('dial_tick');
                setActiveTab(pro ? 'raw' : 'academy');
              }}
              accessibilityRole="button"
              style={styles.shortcutKeycap}
            >
              <Text style={styles.shortcutMicro}>{pro ? 'DARKROOM' : 'ESCOLA'}</Text>
              <Text style={styles.shortcutText}>{pro ? 'Lab RAW' : 'Academia'}</Text>
            </Pressable>
          )}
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
  landscapeRoot: {
    flexDirection: 'row',
  },
  viewfinderWrap: {
    flex: 1,
    position: 'relative',
    minWidth: 0,
    minHeight: 0,
    backgroundColor: '#050608',
    overflow: 'hidden',
  },
  topHud: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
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
    alignItems: 'flex-start',
    gap: 6,
  },
  topPlateLcd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(8, 10, 14, 0.86)',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderTopColor: 'rgba(0,0,0,0.9)',
    borderBottomColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  topPlateLed: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  topPlateText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    ...TABULAR_NUMS,
  },
  statusTag: {
    color: COLORS.textPrimary,
    backgroundColor: COLORS.hudGlass,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 10,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  previewTag: {
    color: COLORS.amber,
  },
  missionPill: {
    backgroundColor: COLORS.hudGlass,
    borderColor: COLORS.borderStrong,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 7,
    minHeight: 36,
    justifyContent: 'center',
    maxWidth: '100%',
  },
  missionPillText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  viewfinderFooter: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 8,
    zIndex: 9,
  },
  controlDeck: {
    backgroundColor: COLORS.chassis,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 7,
    overflow: 'hidden',
    position: 'relative',
  },
  landscapeDeck: {
    width: '34%',
    minWidth: 230,
    maxWidth: 310,
    borderTopWidth: 0,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.borderHairline,
  },
  levelBar: {
    flexDirection: 'row',
    gap: 3,
    padding: 3.5,
    borderRadius: RADIUS.md,
    backgroundColor: '#07080B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.11)',
    borderTopColor: 'rgba(0,0,0,0.9)',
    borderBottomColor: 'rgba(255,255,255,0.18)',
  },
  levelButton: {
    flex: 1,
    minHeight: 38,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  levelButtonActive: {
    backgroundColor: '#252B37',
    borderColor: 'rgba(255,255,255,0.16)',
    borderTopColor: 'rgba(255,255,255,0.32)',
    borderBottomColor: 'rgba(0,0,0,0.85)',
  },
  levelLabel: {
    color: COLORS.textSecondary,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 12,
  },
  levelLabelActive: {
    color: COLORS.amber,
  },
  essentialHelp: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  landscapeHelp: {
    flex: 1,
  },
  assistText: {
    color: COLORS.textSecondary,
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 16,
  },
  landscapeOptions: {
    flex: 1,
  },
  portraitOptions: {
    flexGrow: 0,
    maxHeight: 178,
  },
  optionsContent: {
    gap: 8,
    paddingBottom: 2,
  },
  optionHeading: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  toolRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  toolChip: {
    backgroundColor: '#1B1F29',
    borderColor: 'rgba(255,255,255,0.12)',
    borderTopColor: 'rgba(255,255,255,0.24)',
    borderBottomColor: 'rgba(0,0,0,0.82)',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    minHeight: 38,
    justifyContent: 'center',
  },
  toolChipActive: {
    borderColor: COLORS.borderBrass,
    borderTopColor: 'rgba(245,166,35,0.55)',
    backgroundColor: 'rgba(245,166,35,0.16)',
  },
  toolChipText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  toolChipTextActive: {
    color: COLORS.amber,
  },
  recipeStrip: {
    gap: 6,
  },
  recipeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    minHeight: 38,
  },
  recipeChipActive: {
    borderColor: COLORS.borderBrass,
    backgroundColor: COLORS.amberSoft,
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
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  recipeCodeActive: {
    color: COLORS.amber,
  },
  lensCluster: {
    flexDirection: 'row',
    gap: 3,
    padding: 3,
    backgroundColor: '#07080B',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    borderTopColor: 'rgba(0,0,0,0.85)',
  },
  lensBtn: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 2,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  lensBtnActive: {
    backgroundColor: '#1F242F',
    borderColor: COLORS.borderBrass,
    borderTopColor: 'rgba(255,255,255,0.22)',
  },
  lensBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bayonetIndexDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: COLORS.crimson,
  },
  lensBadge: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  lensBadgeActive: {
    color: COLORS.amber,
  },
  lensMm: {
    color: COLORS.textSecondary,
    fontSize: 10,
    ...TABULAR_NUMS,
  },
  paramRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  paramPill: {
    flexGrow: 1,
    flexBasis: 62,
    minHeight: 44,
    backgroundColor: '#0A0C11',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    borderTopColor: 'rgba(0,0,0,0.9)',
    borderBottomColor: 'rgba(255,255,255,0.2)',
    borderRadius: RADIUS.sm,
    paddingVertical: 5,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paramPillOpen: {
    backgroundColor: 'rgba(245, 166, 35, 0.16)',
    borderColor: COLORS.amber,
    borderTopColor: 'rgba(245, 166, 35, 0.55)',
  },
  paramPillManual: {
    borderColor: COLORS.borderBrass,
  },
  paramHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  paramManualLed: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: COLORS.amber,
  },
  paramLabel: {
    color: COLORS.textSecondary,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
  },
  paramLabelOpen: {
    color: COLORS.amber,
  },
  paramValue: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  paramValueAmber: {
    color: COLORS.amber,
  },
  shutterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 7,
  },
  lastThumbWrap: {
    width: 58,
    height: 54,
    borderRadius: RADIUS.md,
    backgroundColor: '#090B0E',
    borderWidth: 2,
    borderColor: '#3A4152',
    borderTopColor: 'rgba(255,255,255,0.34)',
    borderBottomColor: 'rgba(0,0,0,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 2,
  },
  lastThumbImg: {
    width: '100%',
    height: '100%',
    borderRadius: RADIUS.sm - 2,
  },
  shortcutPlaceholder: {
    width: 72,
    minHeight: 52,
  },
  shortcutKeycap: {
    minWidth: 72,
    minHeight: 50,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    backgroundColor: '#1E232E',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderTopColor: 'rgba(255,255,255,0.32)',
    borderBottomColor: 'rgba(0,0,0,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  shortcutMicro: {
    color: COLORS.amber,
    fontSize: 7.5,
    fontWeight: '800',
    letterSpacing: 1,
    ...TABULAR_NUMS,
  },
  shortcutText: {
    color: COLORS.textPrimary,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
  },
});
