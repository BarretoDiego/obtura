import React, { useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { VIEWFINDER_SCENES } from '../camera/presets';
import { HistogramSvg } from '../components/HistogramSvg';
import {
  ADJUSTMENT_GROUPS,
  BW_FILTER_OPTIONS,
  DEFAULT_RAW_ADJUSTMENTS,
  FAMOUS_FILM_RECIPES,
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
    setActiveTab,
    showToast,
  } = useObtura();

  const [activeGroup, setActiveGroup] = useState<AdjustmentGroupId>('tone');
  const [selectedSliderKey, setSelectedSliderKey] = useState<NumericAdjustmentKey>('exposureEv');
  const [compareBefore, setCompareBefore] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const [recipeName, setRecipeName] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<RecipeSlot>('C1');
  const [exportedJson, setExportedJson] = useState<string | null>(null);

  const selectedPhoto = useMemo(
    () => captures.find((c) => c.id === rawStudioPhotoId) ?? captures[0],
    [captures, rawStudioPhotoId],
  );
  const displaySceneId = selectedPhoto?.sceneId ?? activeSceneId;

  const preview = useMemo(
    () => buildCssFilterPreview(rawStudioAdjustments),
    [rawStudioAdjustments],
  );

  const diffFromNeutral = useMemo(
    () => diffAdjustments(DEFAULT_RAW_ADJUSTMENTS, rawStudioAdjustments),
    [rawStudioAdjustments],
  );

  const liveHistogram = useMemo(() => {
    const base = selectedPhoto?.lumaHistogram ?? Array.from({ length: 64 }, () => 0.4);
    const shift = Math.round(rawStudioAdjustments.exposureEv * 6 + rawStudioAdjustments.whites * 0.04);
    const shiftArr = (arr: number[], d: number) =>
      arr.map((_, i) => arr[Math.max(0, Math.min(63, i - d))] ?? 0.05);
    const luma = shiftArr(base, shift);
    return {
      luma,
      red: rawStudioAdjustments.monochrome ? luma : shiftArr(base, shift + Math.round(rawStudioAdjustments.tempShift * 0.05)),
      green: luma,
      blue: rawStudioAdjustments.monochrome ? luma : shiftArr(base, shift - Math.round(rawStudioAdjustments.tempShift * 0.05)),
    };
  }, [selectedPhoto, rawStudioAdjustments]);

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
    const nav = typeof globalThis !== 'undefined' ? (globalThis as { navigator?: Navigator }).navigator : undefined;
    if (nav?.clipboard?.writeText) {
      void nav.clipboard.writeText(json).catch(() => {});
    }
    showToast('JSON da receita gerado e copiado!', 'cyan');
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      {/* Studio Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>DARKROOM NÃO-DESTRUTIVO · 12/16-BIT DNG</Text>
          <Text style={styles.title}>Lab RAW & Receitas de Filme</Text>
        </View>
        <View style={styles.headerBtns}>
          <Pressable onPress={() => resetRawStudioToRecipe('raw-neutral')} style={styles.ghostBtn}>
            <Text style={styles.ghostBtnText}>Zerar</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              selectRecipe(activeRecipe.id);
              setActiveTab('camera');
            }}
            style={styles.amberBtn}
          >
            <Text style={styles.amberBtnText}>Usar no Visor</Text>
          </Pressable>
        </View>
      </View>

      {/* Interactive Before/After Darkroom Stage */}
      <View style={styles.stageCard}>
        <View style={styles.stageTopBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sceneChips}>
            {VIEWFINDER_SCENES.map((sc) => {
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
            onPress={() => setCompareBefore((v) => !v)}
            style={[styles.compareBtn, compareBefore && styles.compareBtnActive]}
          >
            <Text style={[styles.compareBtnText, compareBefore && styles.compareBtnTextActive]}>
              {compareBefore ? 'CORTINA ATIVA' : 'ANTES / DEPOIS'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.previewViewport}>
          {/* Developed Image (Full) */}
          <Image
            source={selectedPhoto?.localFileUri ? { uri: selectedPhoto.localFileUri } : getSceneImage(displaySceneId)}
            resizeMode="cover"
            style={[
              styles.previewImg,
              Platform.OS === 'web'
                ? ({ filter: preview.filterString } as unknown as Record<string, unknown>)
                : undefined,
            ]}
          />

          {/* Halation + Bloom + Vignette */}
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
                    'radial-gradient(circle at 50% 42%, rgba(255,244,225,0.4) 0%, transparent 65%)',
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

          {/* Before / Original RAW Curtain */}
          {compareBefore && (
            <View
              style={[styles.beforeCurtain, { width: `${splitPct}%` }]}
              pointerEvents="none"
            >
              <Image
                source={selectedPhoto?.localFileUri ? { uri: selectedPhoto.localFileUri } : getSceneImage(displaySceneId)}
                resizeMode="cover"
                style={styles.previewImg}
              />
              <View style={styles.curtainBadgeLeft}>
                <Text style={styles.curtainBadgeText}>RAW LINEAR</Text>
              </View>
            </View>
          )}

          <View style={styles.curtainBadgeRight}>
            <Text style={styles.curtainBadgeTextAmber}>
              {activeRecipe.shortCode} · {diffFromNeutral.changedCount} ajustes
            </Text>
          </View>

          <View style={styles.histOverlay}>
            <HistogramSvg
              luma={liveHistogram.luma}
              red={liveHistogram.red}
              green={liveHistogram.green}
              blue={liveHistogram.blue}
              width={116}
              height={36}
              compact
            />
          </View>
        </View>

        {compareBefore && (
          <View style={styles.splitBarRow}>
            <Text style={styles.splitLabel}>Cortina Antes/Depois: {splitPct}%</Text>
            <View style={styles.splitPresets}>
              {[25, 50, 75].map((pct) => (
                <Pressable
                  key={pct}
                  onPress={() => setSplitPct(pct)}
                  style={[styles.miniChip, splitPct === pct && styles.miniChipActive]}
                >
                  <Text style={[styles.miniChipText, splitPct === pct && styles.miniChipTextActive]}>
                    {pct}%
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <Text style={styles.diffLine} numberOfLines={2}>
          Pipeline ativo: {diffFromNeutral.summary}
        </Text>
      </View>

      {/* Library of 11 Famous Camera & Film Recipes */}
      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>
            Câmeras & Filmes Clássicos ({FAMOUS_FILM_RECIPES.length})
          </Text>
          <Text style={styles.sectionSub}>Toque para carregar no Lab e Visor</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.recipeCardsRow}
        >
          {allRecipes.map((rec) => {
            const active = rec.id === activeRecipe.id;
            return (
              <Pressable
                key={rec.id}
                onPress={() => selectRecipe(rec.id)}
                style={[styles.recipeCard, active && styles.recipeCardActive]}
              >
                <View style={styles.recipeCardTop}>
                  <Text style={[styles.recipeBadge, active && styles.recipeBadgeActive]}>
                    {rec.slot ? `${rec.slot} · ${rec.shortCode}` : rec.shortCode}
                  </Text>
                  <View style={styles.swatchBar}>
                    {rec.swatches.map((hex, i) => (
                      <View key={i} style={[styles.swatchBlock, { backgroundColor: hex }]} />
                    ))}
                  </View>
                </View>
                <Text style={styles.recipeCardName} numberOfLines={1}>
                  {rec.name}
                </Text>
                <Text style={styles.recipeInspired} numberOfLines={1}>
                  {rec.inspiredBy}
                </Text>
                <Text style={styles.recipeBestFor} numberOfLines={2}>
                  Ideal para: {rec.bestFor}
                </Text>
                {!rec.isBuiltIn && (
                  <Pressable
                    onPress={() => deleteCustomRecipe(rec.id)}
                    style={styles.deleteCustomBtn}
                  >
                    <Text style={styles.deleteCustomText}>Remover</Text>
                  </Pressable>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* 4 Non-Destructive RAW Slider Groups */}
      <View style={styles.section}>
        <View style={styles.groupTabs}>
          {ADJUSTMENT_GROUPS.map((g) => {
            const active = g.id === activeGroup;
            return (
              <Pressable
                key={g.id}
                onPress={() => {
                  setActiveGroup(g.id);
                  if (g.sliders[0]) setSelectedSliderKey(g.sliders[0].key);
                }}
                style={[styles.groupTab, active && styles.groupTabActive]}
              >
                <Text style={[styles.groupTabText, active && styles.groupTabTextActive]}>
                  {g.id === 'tone'
                    ? 'Tom & RAW'
                    : g.id === 'color'
                      ? 'Cor & P&B'
                      : g.id === 'split'
                        ? 'Split Toning'
                        : 'Ótica & Filme'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Monochrome + B&W Optical Filter when in Color group */}
        {activeGroup === 'color' && (
          <View style={styles.subControlBox}>
            <View style={styles.subRowBetween}>
              <Text style={styles.subControlLabel}>Modo Monocromático (P&B)</Text>
              <Pressable
                onPress={() =>
                  updateRawAdjustment('monochrome', !rawStudioAdjustments.monochrome)
                }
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
                  {rawStudioAdjustments.monochrome ? 'P&B ATIVO' : 'CORES'}
                </Text>
              </Pressable>
            </View>
            {rawStudioAdjustments.monochrome && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.optionRow}>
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

        {/* Grain Size when in Texture group */}
        {activeGroup === 'texture' && (
          <View style={styles.subControlBox}>
            <Text style={styles.subControlLabel}>Tamanho dos Cristais de Grão</Text>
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

        {/* Sliders List */}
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
                  <Text style={styles.sliderVal}>{formatted}</Text>
                </View>

                <View style={styles.sliderControls}>
                  <Pressable
                    onPress={() =>
                      updateRawAdjustment(
                        slider.key,
                        Number(Math.max(slider.min, val - slider.step * (slider.step < 1 ? 1 : 5)).toFixed(2)),
                      )
                    }
                    style={styles.stepBtn}
                  >
                    <Text style={styles.stepBtnText}>−</Text>
                  </Pressable>

                  <View style={styles.rangeWrap}>
                    {Platform.OS === 'web' ? (
                      React.createElement('input', {
                        type: 'range',
                        min: slider.min,
                        max: slider.max,
                        step: slider.step,
                        value: val,
                        onChange: (e: { target: { value: string } }) => {
                          setSelectedSliderKey(slider.key);
                          updateRawAdjustment(slider.key, Number(e.target.value));
                        },
                        style: {
                          width: '100%',
                          accentColor: COLORS.amber,
                          cursor: 'pointer',
                        },
                      })
                    ) : (
                      <View style={styles.nativeTrack}>
                        <View
                          style={[
                            styles.nativeFill,
                            {
                              width: `${Math.round(((val - slider.min) / (slider.max - slider.min)) * 100)}%`,
                            },
                          ]}
                        />
                      </View>
                    )}
                  </View>

                  <Pressable
                    onPress={() =>
                      updateRawAdjustment(
                        slider.key,
                        Number(Math.min(slider.max, val + slider.step * (slider.step < 1 ? 1 : 5)).toFixed(2)),
                      )
                    }
                    style={styles.stepBtn}
                  >
                    <Text style={styles.stepBtnText}>+</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          })}

          {activeSliderMeta && (
            <View style={styles.hintBox}>
              <Text style={styles.hintEyebrow}>DICA RAW · {activeSliderMeta.label.toUpperCase()}</Text>
              <Text style={styles.hintText}>{activeSliderMeta.hint}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Save Custom Recipe to C1–C3 / U1–U3 */}
      <View style={styles.saveCard}>
        <Text style={styles.sectionTitle}>Salvar Receita Autoral (Slots C1–C3 / U1–U3)</Text>
        <Text style={styles.sectionSub}>
          Persistida no aparelho e sincronizada automaticamente com o Companion (`POST /v1/recipes`).
        </Text>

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
            placeholder="Ex: Paulista Chuva 800T Autoral"
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
          />
          <Pressable onPress={handleSaveCustom} style={styles.amberBtn}>
            <Text style={styles.amberBtnText}>Salvar {selectedSlot}</Text>
          </Pressable>
        </View>

        <View style={styles.exportRow}>
          <Pressable onPress={handleExportJson} style={styles.ghostBtn}>
            <Text style={styles.ghostBtnText}>Exportar / Copiar JSON da Receita</Text>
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
      </View>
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
  eyebrow: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
    ...TABULAR_NUMS,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
  },
  headerBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  ghostBtn: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  ghostBtnText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  amberBtn: {
    backgroundColor: COLORS.amber,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amberBtnText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '800',
  },
  stageCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 10,
    gap: 8,
  },
  stageTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sceneChips: {
    gap: 6,
  },
  miniChip: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  miniChipActive: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amber,
  },
  miniChipText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  miniChipTextActive: {
    color: COLORS.amber,
  },
  compareBtn: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  compareBtnActive: {
    backgroundColor: COLORS.cyanSoft,
    borderColor: COLORS.cyan,
  },
  compareBtnText: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '800',
  },
  compareBtnTextActive: {
    color: COLORS.cyan,
  },
  previewViewport: {
    height: 220,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#050608',
  },
  previewImg: {
    width: '100%',
    height: '100%',
  },
  beforeCurtain: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
    borderRightWidth: 2,
    borderRightColor: COLORS.cyan,
  },
  curtainBadgeLeft: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(9,10,12,0.82)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  curtainBadgeRight: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(9,10,12,0.82)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  curtainBadgeText: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  curtainBadgeTextAmber: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  histOverlay: {
    position: 'absolute',
    right: 8,
    bottom: 8,
  },
  splitBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  splitLabel: {
    color: COLORS.cyan,
    fontSize: 11,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  splitPresets: {
    flexDirection: 'row',
    gap: 6,
  },
  diffLine: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  section: {
    gap: 8,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  sectionSub: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  recipeCardsRow: {
    gap: 9,
    paddingVertical: 2,
  },
  recipeCard: {
    width: 196,
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 11,
    gap: 4,
  },
  recipeCardActive: {
    borderColor: COLORS.amber,
    backgroundColor: '#16171C',
  },
  recipeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  recipeBadge: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '800',
    backgroundColor: COLORS.machined,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    ...TABULAR_NUMS,
  },
  recipeBadgeActive: {
    color: COLORS.textInverse,
    backgroundColor: COLORS.amber,
  },
  swatchBar: {
    flexDirection: 'row',
    gap: 2,
  },
  swatchBlock: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  recipeCardName: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  recipeInspired: {
    color: COLORS.amber,
    fontSize: 10,
    fontWeight: '600',
  },
  recipeBestFor: {
    color: COLORS.textSecondary,
    fontSize: 10,
    lineHeight: 14,
  },
  deleteCustomBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: COLORS.crimsonSoft,
  },
  deleteCustomText: {
    color: COLORS.crimson,
    fontSize: 9,
    fontWeight: '700',
  },
  groupTabs: {
    flexDirection: 'row',
    gap: 6,
  },
  groupTab: {
    flex: 1,
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  groupTabActive: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amber,
  },
  groupTabText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  groupTabTextActive: {
    color: COLORS.amber,
  },
  subControlBox: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 10,
    gap: 8,
  },
  subRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subControlLabel: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  togglePill: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  togglePillActive: {
    backgroundColor: COLORS.textPrimary,
    borderColor: COLORS.textPrimary,
  },
  togglePillText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  togglePillTextActive: {
    color: COLORS.textInverse,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 6,
  },
  slidersCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 10,
    gap: 8,
  },
  sliderRow: {
    padding: 6,
    borderRadius: RADIUS.sm,
    gap: 4,
  },
  sliderRowSelected: {
    backgroundColor: 'rgba(245, 166, 35, 0.06)',
  },
  sliderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sliderLabel: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  sliderVal: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  sliderControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  rangeWrap: {
    flex: 1,
  },
  nativeTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.machined,
    overflow: 'hidden',
  },
  nativeFill: {
    height: '100%',
    backgroundColor: COLORS.amber,
  },
  hintBox: {
    marginTop: 4,
    backgroundColor: '#0C0E13',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderBrass,
    padding: 10,
    gap: 3,
  },
  hintEyebrow: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  hintText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  saveCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 13,
    gap: 10,
  },
  slotRow: {
    flexDirection: 'row',
    gap: 6,
  },
  slotBtn: {
    flex: 1,
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingVertical: 7,
    alignItems: 'center',
  },
  slotBtnActive: {
    backgroundColor: COLORS.amber,
    borderColor: COLORS.amber,
  },
  slotBtnOccupied: {
    borderColor: COLORS.cyan,
  },
  slotBtnText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  slotBtnTextActive: {
    color: COLORS.textInverse,
  },
  saveInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#0B0D11',
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: COLORS.textPrimary,
    fontSize: 12,
  },
  exportRow: {
    flexDirection: 'row',
    gap: 8,
  },
  jsonBox: {
    backgroundColor: '#090A0C',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
  },
  jsonText: {
    color: COLORS.cyan,
    fontSize: 10,
    ...TABULAR_NUMS,
  },
});
