import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  renderEditedPhoto,
  type RenderedPhotoResult,
} from '../../modules/obtura-camera/src/index';
import { triggerMechanicalHaptic } from '../../modules/obtura-system/src/index';
import { VIEWFINDER_SCENES } from '../camera/presets';
import { CollapsibleCard } from '../components/CollapsibleCard';
import { HistogramSvg } from '../components/HistogramSvg';
import { LocalPortraitCard } from '../components/LocalPortraitCard';
import {
  MachinedChassisBackdrop,
} from '../components/TactileMaterials';
import { RecipeFilters } from '../components/RecipeFilters';
import { TouchSlider } from '../components/TouchSlider';
import { recipesForFilter, type RecipeFilter } from '../raw/recipeLibrary';
import {
  ADJUSTMENT_GROUPS,
  BW_FILTER_OPTIONS,
  DEFAULT_RAW_ADJUSTMENTS,
  GRAIN_SIZE_OPTIONS,
  buildCssFilterPreview,
  diffAdjustments,
  exportRecipeJson,
  type AdjustmentGroupId,
  type NumericAdjustmentKey,
  type RecipeSlot,
} from '../raw/index';
import { useObtura } from '../state/store';
import { getSceneImage } from '../theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';

const CUSTOM_SLOTS: RecipeSlot[] = ['C1', 'C2', 'C3', 'U1', 'U2', 'U3'];

const GROUP_LABELS: Record<AdjustmentGroupId, string> = {
  tone: 'Tom',
  color: 'Cor',
  split: 'Split',
  texture: 'Ótica',
};

export const RawStudioScreen: React.FC = () => {
  const {
    activeSceneId,
    setActiveSceneId,
    allRecipes,
    customRecipes,
    activeRecipe,
    selectRecipe,
    rawStudioAdjustments,
    updateRawAdjustment,
    resetRawStudioToRecipe,
    saveCustomRecipe,
    deleteCustomRecipe,
    captures,
    rawStudioPhotoId,
    selectRawStudioPhoto,
    savePhotoEdits,
    savePhotoEditsAsCopy,
    revertPhotoToOriginal,
    setActiveTab,
    showToast,
  } = useObtura();

  const [recipeFilter, setRecipeFilter] = useState<RecipeFilter>('featured');
  const visibleRecipes = recipesForFilter(allRecipes, recipeFilter, activeRecipe.id);
  const [activeGroup, setActiveGroup] = useState<AdjustmentGroupId>('tone');
  const [selectedSliderKey, setSelectedSliderKey] = useState<NumericAdjustmentKey>('exposureEv');
  const [compareBefore, setCompareBefore] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const [recipeName, setRecipeName] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<RecipeSlot>('C1');
  const [exportedJson, setExportedJson] = useState<string | null>(null);
  const [showLocalTools, setShowLocalTools] = useState(false);
  const [nativePreview, setNativePreview] = useState<RenderedPhotoResult | null>(null);
  const [renderingPreview, setRenderingPreview] = useState(false);
  const [savingEdits, setSavingEdits] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(0);
  const renderSeqRef = useRef(0);

  const selectedPhoto = useMemo(
    () => captures.find((c) => c.id === rawStudioPhotoId) ?? captures[0],
    [captures, rawStudioPhotoId],
  );
  const displaySceneId = selectedPhoto?.sceneId ?? activeSceneId;
  const originalSourceUri = selectedPhoto?.originalFileUri ?? selectedPhoto?.localFileUri;

  const preview = useMemo(
    () => buildCssFilterPreview(rawStudioAdjustments),
    [rawStudioAdjustments],
  );

  const diffFromNeutral = useMemo(
    () => diffAdjustments(DEFAULT_RAW_ADJUSTMENTS, rawStudioAdjustments),
    [rawStudioAdjustments],
  );

  const diffFromSavedPhoto = useMemo(
    () =>
      selectedPhoto
        ? diffAdjustments(selectedPhoto.adjustmentsSnapshot, rawStudioAdjustments)
        : diffFromNeutral,
    [selectedPhoto, rawStudioAdjustments, diffFromNeutral],
  );

  // Real native C++20 live preview rendering on Android whenever photo or adjustments change!
  useEffect(() => {
    if (Platform.OS !== 'android' || !originalSourceUri) {
      setNativePreview(null);
      setRenderingPreview(false);
      return;
    }

    const seq = ++renderSeqRef.current;
    setRenderingPreview(true);
    const timer = setTimeout(() => {
      void renderEditedPhoto(
        originalSourceUri,
        JSON.stringify({ adjustments: rawStudioAdjustments }),
        'preview',
        false,
      )
        .then((res) => {
          if (renderSeqRef.current !== seq) return;
          setNativePreview(res);
        })
        .catch(() => {
          // Keep last valid preview if a transient decode error happens
        })
        .finally(() => {
          if (renderSeqRef.current === seq) {
            setRenderingPreview(false);
          }
        });
    }, 65);

    return () => {
      clearTimeout(timer);
    };
  }, [originalSourceUri, rawStudioAdjustments]);

  const liveHistogram = useMemo(() => {
    if (nativePreview && nativePreview.lumaHistogram.length === 64) {
      return {
        luma: nativePreview.lumaHistogram,
        red: nativePreview.redHistogram,
        green: nativePreview.greenHistogram,
        blue: nativePreview.blueHistogram,
      };
    }
    const base = selectedPhoto?.lumaHistogram ?? Array.from({ length: 64 }, () => 0.4);
    const shift = Math.round(rawStudioAdjustments.exposureEv * 6 + rawStudioAdjustments.whites * 0.04);
    const shiftArr = (arr: number[], d: number) =>
      arr.map((_, i) => arr[Math.max(0, Math.min(63, i - d))] ?? 0.05);
    const luma = shiftArr(base, shift);
    return {
      luma,
      red: rawStudioAdjustments.monochrome
        ? luma
        : shiftArr(base, shift + Math.round(rawStudioAdjustments.tempShift * 0.05)),
      green: luma,
      blue: rawStudioAdjustments.monochrome
        ? luma
        : shiftArr(base, shift - Math.round(rawStudioAdjustments.tempShift * 0.05)),
    };
  }, [nativePreview, selectedPhoto, rawStudioAdjustments]);

  const handleSaveEdits = async () => {
    if (!selectedPhoto || savingEdits) return;
    setSavingEdits(true);
    try {
      await savePhotoEdits(selectedPhoto.id, rawStudioAdjustments, activeRecipe);
    } finally {
      setSavingEdits(false);
    }
  };

  const handleSaveCopy = async () => {
    if (!selectedPhoto || savingEdits) return;
    setSavingEdits(true);
    try {
      await savePhotoEditsAsCopy(selectedPhoto.id, rawStudioAdjustments, activeRecipe);
    } finally {
      setSavingEdits(false);
    }
  };

  const handleRevertPhoto = async () => {
    if (!selectedPhoto || savingEdits) return;
    setSavingEdits(true);
    try {
      await revertPhotoToOriginal(selectedPhoto.id);
    } finally {
      setSavingEdits(false);
    }
  };

  const currentGroup =
    ADJUSTMENT_GROUPS.find((g) => g.id === activeGroup) ?? ADJUSTMENT_GROUPS[0];
  const activeSliderMeta =
    currentGroup.sliders.find((s) => s.key === selectedSliderKey) ?? currentGroup.sliders[0];

  const handleSaveCustom = () => {
    const trimmed = recipeName.trim();
    if (!trimmed) {
      showToast('Digite um nome para salvar sua receita customizada', 'crimson');
      return;
    }
    saveCustomRecipe({
      name: trimmed,
      slot: selectedSlot,
      adjustments: rawStudioAdjustments,
      description: `Baseada em ${activeRecipe.name} · ${diffFromNeutral.summary}`,
    });
    setRecipeName('');
  };

  const handleExportJson = () => {
    const json = exportRecipeJson({
      ...activeRecipe,
      adjustments: rawStudioAdjustments,
    });
    setExportedJson(json);
    const nav =
      typeof globalThis !== 'undefined'
        ? (globalThis as { navigator?: Navigator }).navigator
        : undefined;
    if (nav?.clipboard?.writeText) {
      void nav.clipboard.writeText(json).catch(() => {});
    }
    showToast('JSON da receita gerado e copiado!', 'cyan');
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Lab RAW</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {activeRecipe.name}
            {diffFromNeutral.changedCount > 0 ? ` · ${diffFromNeutral.changedCount} ajustes` : ''}
          </Text>
        </View>
        <View style={styles.headerBtns}>
          <Pressable onPress={() => resetRawStudioToRecipe('raw-neutral')} style={styles.ghostBtn}>
            <Text style={styles.ghostBtnText}>Zerar</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setActiveTab('camera');
            }}
            style={styles.amberBtn}
          >
            <Text style={styles.amberBtnText}>Usar no Visor</Text>
          </Pressable>
        </View>
      </View>

      {/* Darkroom stage */}
      <View style={[styles.stageCard, styles.stageCardMachined]}>
        <MachinedChassisBackdrop variant="anodized" topHighlight />
        <View style={styles.stageTopBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sceneChips}
          >
            {captures.length > 0
              ? captures.slice(0, 12).map((cap) => {
                  const active = cap.id === selectedPhoto?.id;
                  return (
                    <Pressable
                      key={cap.id}
                      onPress={() => selectRawStudioPhoto(cap.id)}
                      style={[styles.miniChip, active && styles.miniChipActive]}
                    >
                      <Text
                        style={[styles.miniChipText, active && styles.miniChipTextActive]}
                        numberOfLines={1}
                      >
                        {cap.title.split('·')[0].trim().slice(0, 16)}
                      </Text>
                    </Pressable>
                  );
                })
              : VIEWFINDER_SCENES.map((sc) => {
                  const active = sc.id === displaySceneId;
                  return (
                    <Pressable
                      key={sc.id}
                      onPress={() => setActiveSceneId(sc.id)}
                      style={[styles.miniChip, active && styles.miniChipActive]}
                    >
                      <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                        {sc.title.split('·')[0].trim()}
                      </Text>
                    </Pressable>
                  );
                })}
          </ScrollView>
          <Pressable
            onPress={() => {
              triggerMechanicalHaptic('dial_tick');
              setCompareBefore((v) => !v);
            }}
            style={[styles.compareBtn, compareBefore && styles.compareBtnActive]}
          >
            <Text style={[styles.compareBtnText, compareBefore && styles.compareBtnTextActive]}>
              Antes/Depois
            </Text>
          </Pressable>
        </View>

        <View
          style={styles.previewViewport}
          onLayout={(e) => setViewportWidth(e.nativeEvent.layout.width)}
        >
          <Image
            source={
              nativePreview?.uri
                ? { uri: nativePreview.uri }
                : selectedPhoto?.localFileUri
                  ? { uri: selectedPhoto.localFileUri }
                  : getSceneImage(displaySceneId)
            }
            resizeMode="cover"
            style={[
              styles.previewImg,
              Platform.OS === 'web'
                ? ({ filter: preview.filterString } as unknown as Record<string, unknown>)
                : undefined,
            ]}
          />

          {nativePreview && (
            <View style={styles.engineBadge} pointerEvents="none">
              <Text style={styles.engineBadgeText}>
                {renderingPreview
                  ? 'PROCESSANDO…'
                  : `${nativePreview.engine.toUpperCase()} · ${nativePreview.elapsedMs}ms`}
              </Text>
            </View>
          )}

          {preview.halationOpacity > 0.02 && Platform.OS === 'web' && (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  opacity: Math.min(0.65, preview.halationOpacity * 1.1),
                  backgroundImage:
                    'radial-gradient(circle at 68% 35%, rgba(255,59,31,0.52) 0%, transparent 58%)',
                  mixBlendMode: 'screen',
                } as unknown as Record<string, unknown>,
              ]}
            />
          )}
          {preview.bloomOpacity > 0.02 && Platform.OS === 'web' && (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  opacity: Math.min(0.48, preview.bloomOpacity),
                  backgroundImage:
                    'linear-gradient(135deg, rgba(255,244,225,0.4) 0%, transparent 65%)',
                  mixBlendMode: 'screen',
                } as unknown as Record<string, unknown>,
              ]}
            />
          )}
          {preview.vignetteOpacity > 0.02 && Platform.OS === 'web' && (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  opacity: Math.min(0.8, preview.vignetteOpacity * 1.1),
                  backgroundImage: `radial-gradient(circle at 50% 50%, transparent 46%, ${preview.vignetteColor} 100%)`,
                } as unknown as Record<string, unknown>,
              ]}
            />
          )}

          {compareBefore && (
            <View
              style={[styles.beforeCurtain, { width: `${splitPct}%` }]}
              pointerEvents="none"
            >
              <Image
                source={
                  originalSourceUri
                    ? { uri: originalSourceUri }
                    : getSceneImage(displaySceneId)
                }
                resizeMode="cover"
                style={[
                  styles.previewImg,
                  viewportWidth > 0 ? { width: viewportWidth } : undefined,
                ]}
              />
              <View style={styles.curtainBadgeLeft}>
                <Text style={styles.curtainBadgeText}>ORIGINAL</Text>
              </View>
            </View>
          )}

          <View style={styles.histOverlay}>
            <HistogramSvg
              luma={liveHistogram.luma}
              red={liveHistogram.red}
              green={liveHistogram.green}
              blue={liveHistogram.blue}
              width={112}
              height={34}
              compact
            />
          </View>
        </View>

        {compareBefore && (
          <View style={styles.splitBarRow}>
            <Text style={styles.splitLabel}>Split {splitPct}%</Text>
            <View style={styles.splitPresets}>
              {[25, 50, 75].map((pct) => (
                <Pressable
                  key={pct}
                  onPress={() => setSplitPct(pct)}
                  style={[styles.miniChip, splitPct === pct && styles.miniChipActive]}
                >
                  <Text
                    style={[styles.miniChipText, splitPct === pct && styles.miniChipTextActive]}
                  >
                    {pct}%
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Primary Photo Save / Copy / Revert Action Bar */}
        {selectedPhoto && (
          <View style={styles.photoSaveBar}>
            <Pressable
              onPress={handleSaveEdits}
              disabled={savingEdits}
              style={[styles.savePrimaryBtn, savingEdits && styles.btnDisabled]}
            >
              {savingEdits ? (
                <ActivityIndicator size="small" color={COLORS.obsidian} />
              ) : (
                <Text style={styles.savePrimaryBtnText}>
                  {diffFromSavedPhoto.changedCount > 0 ? 'Salvar edição' : 'Salvar na Galeria'}
                </Text>
              )}
            </Pressable>
            <Pressable
              onPress={handleSaveCopy}
              disabled={savingEdits}
              style={[styles.saveSecondaryBtn, savingEdits && styles.btnDisabled]}
            >
              <Text style={styles.saveSecondaryBtnText}>Salvar cópia</Text>
            </Pressable>
            {(selectedPhoto.editedAtIso || diffFromNeutral.changedCount > 0) && (
              <Pressable
                onPress={handleRevertPhoto}
                disabled={savingEdits}
                style={[styles.saveGhostBtn, savingEdits && styles.btnDisabled]}
              >
                <Text style={styles.saveGhostBtnText}>Original</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Recipes */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Receitas</Text>
        <RecipeFilters value={recipeFilter} onChange={setRecipeFilter} />
        {visibleRecipes.length === 0 && (
          <Text style={styles.recipeInfoLine}>Suas receitas salvas aparecem aqui.</Text>
        )}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.recipeCardsRow}
        >
          {visibleRecipes.map((rec) => {
            const active = rec.id === activeRecipe.id;
            return (
              <Pressable
                key={rec.id}
                onPress={() => selectRecipe(rec.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.recipeCard, active && styles.recipeCardActive]}
              >
                <View style={styles.recipeCardInner}>
                  <View style={styles.swatchBar}>
                    {rec.swatches.map((hex, i) => (
                      <View key={i} style={[styles.swatchBlock, { backgroundColor: hex }]} />
                    ))}
                  </View>
                  <Text
                    style={[styles.recipeCardName, active && styles.recipeCardNameActive]}
                    numberOfLines={2}
                  >
                    {rec.name}
                  </Text>
                  <View style={styles.recipeFooterRow}>
                    <Text style={[styles.recipeSlot, active && styles.recipeSlotActive]}>
                      {rec.slot ?? rec.shortCode}
                    </Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.recipeInfo}>
          <Text style={styles.recipeInfoTitle}>{activeRecipe.name}</Text>
          <Text style={styles.recipeInfoLine}>Referência: {activeRecipe.inspiredBy}</Text>
          <Text style={styles.recipeInfoLine}>{activeRecipe.description}</Text>
          <Text style={styles.recipeInfoLine}>Ideal para: {activeRecipe.bestFor}</Text>
          {!activeRecipe.isBuiltIn && (
            <Pressable
              onPress={() => deleteCustomRecipe(activeRecipe.id)}
              style={styles.textDangerBtn}
            >
              <Text style={styles.textDanger}>Remover receita personalizada</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Adjustments */}
      <View style={styles.section}>
        <View style={styles.groupTabs}>
          {ADJUSTMENT_GROUPS.map((g) => {
            const active = g.id === activeGroup;
            return (
              <Pressable
                key={g.id}
                onPress={() => {
                  triggerMechanicalHaptic('dial_tick');
                  setActiveGroup(g.id);
                  if (g.sliders[0]) setSelectedSliderKey(g.sliders[0].key);
                }}
                style={[styles.groupTab, active && styles.groupTabActive]}
              >
                <Text style={[styles.groupTabText, active && styles.groupTabTextActive]}>
                  {GROUP_LABELS[g.id]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {activeGroup === 'color' && (
          <View style={styles.subControlBox}>
            <View style={styles.subRowBetween}>
              <Text style={styles.subControlLabel}>Monocromático (P&B)</Text>
              <Pressable
                onPress={() => updateRawAdjustment('monochrome', !rawStudioAdjustments.monochrome)}
                style={[
                  styles.togglePill,
                  rawStudioAdjustments.monochrome && styles.togglePillActive,
                ]}
              >
                <Text
                  style={[
                    styles.togglePillText,
                    rawStudioAdjustments.monochrome && styles.togglePillTextActive,
                  ]}
                >
                  {rawStudioAdjustments.monochrome ? 'P&B' : 'Cor'}
                </Text>
              </Pressable>
            </View>
            {rawStudioAdjustments.monochrome && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.optionRow}
              >
                {BW_FILTER_OPTIONS.map((opt) => {
                  const active = rawStudioAdjustments.bwFilter === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => updateRawAdjustment('bwFilter', opt.value)}
                      style={[styles.miniChip, active && styles.miniChipActive]}
                    >
                      <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>
        )}

        {activeGroup === 'texture' && (
          <View style={styles.subControlBox}>
            <Text style={styles.subControlLabel}>Tamanho do grão</Text>
            <View style={styles.optionRow}>
              {GRAIN_SIZE_OPTIONS.map((opt) => {
                const active = rawStudioAdjustments.grainSize === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => updateRawAdjustment('grainSize', opt.value)}
                    style={[styles.miniChip, active && styles.miniChipActive]}
                  >
                    <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <View style={styles.slidersCard}>
          {currentGroup.sliders.map((slider) => {
            const val = rawStudioAdjustments[slider.key];
            const isSelected = activeSliderMeta?.key === slider.key;
            const formatted =
              slider.key === 'exposureEv'
                ? `${val > 0 ? '+' : ''}${val.toFixed(1)} EV`
                : `${val > 0 && slider.min < 0 ? '+' : ''}${val}${slider.unit}`;

            return (
              <Pressable
                key={slider.key}
                onPress={() => setSelectedSliderKey(slider.key)}
                style={[styles.sliderRow, isSelected && styles.sliderRowSelected]}
              >
                <View style={styles.sliderTop}>
                  <Text style={styles.sliderLabel}>{slider.label}</Text>
                  <Pressable
                    onPress={() => updateRawAdjustment(slider.key, 0)}
                    hitSlop={8}
                    accessibilityLabel={`Zerar ${slider.label}`}
                  >
                    <Text style={styles.sliderVal}>{formatted}</Text>
                  </Pressable>
                </View>

                <View style={styles.sliderControls}>
                  <Pressable
                    onPress={() =>
                      updateRawAdjustment(
                        slider.key,
                        Number(
                          Math.max(
                            slider.min,
                            val - slider.step * (slider.step < 1 ? 1 : 5),
                          ).toFixed(2),
                        ),
                      )
                    }
                    style={styles.stepBtn}
                    accessibilityLabel={`Diminuir ${slider.label}`}
                  >
                    <Text style={styles.stepBtnText}>−</Text>
                  </Pressable>

                  <View style={styles.rangeWrap}>
                    <TouchSlider
                      value={val}
                      min={slider.min}
                      max={slider.max}
                      step={slider.step}
                      accessibilityLabel={slider.label}
                      accessibilityValueText={formatted}
                      onStart={() => setSelectedSliderKey(slider.key)}
                      onChange={(nextVal) => updateRawAdjustment(slider.key, nextVal)}
                    />
                  </View>

                  <Pressable
                    onPress={() =>
                      updateRawAdjustment(
                        slider.key,
                        Number(
                          Math.min(
                            slider.max,
                            val + slider.step * (slider.step < 1 ? 1 : 5),
                          ).toFixed(2),
                        ),
                      )
                    }
                    style={styles.stepBtn}
                    accessibilityLabel={`Aumentar ${slider.label}`}
                  >
                    <Text style={styles.stepBtnText}>+</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          })}

          {activeSliderMeta && (
            <Text style={styles.hintText}>
              {activeSliderMeta.label}: {activeSliderMeta.hint}
            </Text>
          )}
        </View>
      </View>

      {selectedPhoto?.localFileUri && (
        <CollapsibleCard
          title="Retrato local"
          summary="Abre sombras da pessoa com IA no aparelho, sem rede"
          open={showLocalTools}
          onOpenChange={setShowLocalTools}
        >
          <LocalPortraitCard key={selectedPhoto.localFileUri} photoUri={selectedPhoto.localFileUri} />
        </CollapsibleCard>
      )}

      <CollapsibleCard
        title="Salvar receita personalizada"
        summary="Slots C1–C3 e U1–U3 · exportar JSON"
      >
        <View style={styles.slotRow}>
          {CUSTOM_SLOTS.map((slot) => {
            const occupied = customRecipes.some((r) => r.slot === slot);
            const active = selectedSlot === slot;
            return (
              <Pressable
                key={slot}
                onPress={() => setSelectedSlot(slot)}
                style={[
                  styles.slotBtn,
                  active && styles.slotBtnActive,
                  occupied && !active && styles.slotBtnOccupied,
                ]}
              >
                <Text style={[styles.slotBtnText, active && styles.slotBtnTextActive]}>
                  {slot}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.saveInputRow}>
          <TextInput
            value={recipeName}
            onChangeText={setRecipeName}
            placeholder="Nome da receita"
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
          />
          <Pressable onPress={handleSaveCustom} style={styles.amberBtn}>
            <Text style={styles.amberBtnText}>Salvar {selectedSlot}</Text>
          </Pressable>
        </View>

        <View style={styles.exportRow}>
          <Pressable onPress={handleExportJson} style={styles.ghostBtn}>
            <Text style={styles.ghostBtnText}>Copiar JSON</Text>
          </Pressable>
          {exportedJson && (
            <Pressable onPress={() => setExportedJson(null)} style={styles.ghostBtn}>
              <Text style={styles.ghostBtnText}>Ocultar JSON</Text>
            </Pressable>
          )}
        </View>

        {exportedJson && (
          <View style={styles.jsonBox}>
            <Text style={styles.jsonText} selectable>
              {exportedJson}
            </Text>
          </View>
        )}
      </CollapsibleCard>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.obsidian,
  },
  content: {
    padding: 14,
    paddingBottom: 32,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  engineBadge: {
    position: 'absolute',
    left: 10,
    top: 10,
    backgroundColor: 'rgba(9,10,12,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  engineBadgeText: {
    color: COLORS.textSecondary,
    fontSize: 9.5,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  photoSaveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderHairline,
    backgroundColor: COLORS.chassis,
  },
  savePrimaryBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.amber,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  savePrimaryBtnText: {
    color: COLORS.obsidian,
    fontSize: 12.5,
    fontWeight: '800',
  },
  saveSecondaryBtn: {
    minHeight: 38,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.elevated,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  saveSecondaryBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  saveGhostBtn: {
    minHeight: 38,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  saveGhostBtnText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  headerBtns: {
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
  },
  stageCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 10,
    gap: 9,
  },
  stageTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sceneChips: {
    gap: 6,
    paddingRight: 4,
  },
  miniChip: {
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  miniChipActive: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amber,
  },
  miniChipText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  miniChipTextActive: {
    color: COLORS.amber,
  },
  compareBtn: {
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  compareBtnActive: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
  },
  compareBtnText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  compareBtnTextActive: {
    color: COLORS.amber,
  },
  previewViewport: {
    height: 290,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: '#050608',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.14)',
    borderTopColor: 'rgba(0,0,0,0.92)',
    borderBottomColor: 'rgba(255,255,255,0.24)',
    position: 'relative',
  },
  previewImg: {
    width: '100%',
    height: '100%',
  },
  beforeCurtain: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    overflow: 'hidden',
    borderRightWidth: 1,
    borderRightColor: COLORS.amber,
  },
  curtainBadgeLeft: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    backgroundColor: COLORS.hudGlassStrong,
    borderRadius: RADIUS.xs,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  curtainBadgeText: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  histOverlay: {
    position: 'absolute',
    right: 8,
    top: 8,
    backgroundColor: COLORS.hudGlassStrong,
    borderRadius: RADIUS.sm,
    padding: 4,
  },
  splitBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  splitLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    ...TABULAR_NUMS,
  },
  splitPresets: {
    flexDirection: 'row',
    gap: 5,
  },
  section: {
    gap: 10,
  },
  sectionLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  recipeCardsRow: {
    gap: 8,
    paddingRight: 4,
  },
  recipeCard: {
    width: 124,
    minHeight: 106,
    backgroundColor: '#12151C',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 6,
    paddingVertical: 5,
    justifyContent: 'space-between',
    gap: 5,
  },
  recipeCardActive: {
    borderColor: COLORS.amber,
    backgroundColor: 'rgba(245, 166, 35, 0.12)',
  },
  recipeCardInner: {
    flex: 1,
    paddingHorizontal: 4,
    gap: 6,
    justifyContent: 'space-between',
  },
  recipeFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recipeSlotActive: {
    color: COLORS.amber,
  },
  stageCardMachined: {
    overflow: 'hidden',
    position: 'relative',
    borderColor: 'rgba(255,255,255,0.16)',
    borderTopColor: 'rgba(255,255,255,0.28)',
    borderBottomColor: 'rgba(0,0,0,0.88)',
  },
  swatchBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  swatchBlock: {
    flex: 1,
  },
  recipeCardName: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 14,
    flex: 1,
  },
  recipeCardNameActive: {
    color: COLORS.textPrimary,
  },
  recipeSlot: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  recipeInfo: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
    gap: 4,
  },
  recipeInfoTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  recipeInfoLine: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  textDangerBtn: {
    minHeight: 34,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  textDanger: {
    color: COLORS.crimson,
    fontSize: 11,
    fontWeight: '600',
  },
  groupTabs: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.md,
    padding: 3,
  },
  groupTab: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm,
  },
  groupTabActive: {
    backgroundColor: COLORS.elevated,
  },
  groupTabText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  groupTabTextActive: {
    color: COLORS.textPrimary,
  },
  subControlBox: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
    gap: 9,
  },
  subRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  subControlLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  togglePill: {
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  togglePillActive: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amber,
  },
  togglePillText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  togglePillTextActive: {
    color: COLORS.amber,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  slidersCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 11,
    gap: 4,
  },
  sliderRow: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: RADIUS.sm,
    gap: 7,
  },
  sliderRowSelected: {
    backgroundColor: COLORS.obsidian,
  },
  sliderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderLabel: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  sliderVal: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  sliderControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 18,
  },
  rangeWrap: {
    flex: 1,
    height: 26,
    justifyContent: 'center',
  },
  nativeTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.machined,
    overflow: 'hidden',
  },
  nativeFill: {
    height: '100%',
    backgroundColor: COLORS.amber,
  },
  hintText: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  embeddedCard: {
    paddingHorizontal: 0,
    paddingBottom: 0,
    paddingTop: 6,
  },
  slotRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  slotBtn: {
    minWidth: 44,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotBtnActive: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
  },
  slotBtnOccupied: {
    borderColor: COLORS.borderStrong,
  },
  slotBtnText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  slotBtnTextActive: {
    color: COLORS.amber,
  },
  saveInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 40,
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 11,
    color: COLORS.textPrimary,
    fontSize: 12,
  },
  exportRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ghostBtn: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    minHeight: 36,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBtnText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  amberBtn: {
    backgroundColor: COLORS.amber,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    minHeight: 36,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amberBtnText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '700',
  },
  jsonBox: {
    backgroundColor: '#07080A',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
  },
  jsonText: {
    color: COLORS.textSecondary,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
});
