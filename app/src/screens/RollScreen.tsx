import React, { useEffect, useMemo, useState } from 'react';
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

import { formatShutterSpeed } from '../camera/presets';
import { CollapsibleCard } from '../components/CollapsibleCard';
import { HistogramSvg } from '../components/HistogramSvg';
import { evaluateShotCritique, getLessonById } from '../learning/index';
import { buildCssFilterPreview, type RawAdjustments } from '../raw/index';
import { sanitizeSuggestedAdjustments } from '../sync/companionAnalysis';
import type { CompanionCaptureAnalysis } from '../sync/companionClient';
import { useObtura } from '../state/store';
import type { CapturedPhoto } from '../state/types';
import { getSceneImage } from '../theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';

type RollFilter = 'all' | 'raw' | 'dual' | 'synced';

const FILTER_CHIPS: { id: RollFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'raw', label: 'RAW' },
  { id: 'dual', label: 'Dual-Cam' },
  { id: 'synced', label: 'Na malha' },
];

const SUGGESTION_LABELS: Record<string, string> = {
  exposureEv: 'Exposição',
  highlights: 'Altas luzes',
  shadows: 'Sombras',
  contrast: 'Contraste',
  tempShift: 'Temperatura',
  tintShift: 'Matiz',
  vibrance: 'Vibrance',
  saturation: 'Saturação',
  clarity: 'Clareza',
  grainAmount: 'Grão',
  halation: 'Halation',
  bloom: 'Bloom',
  vignette: 'Vinheta',
  fadeBlacks: 'Fade',
};

function formatSuggestionValue(key: string, value: number): string {
  const signed = value > 0 ? `+${value}` : `${value}`;
  return `${SUGGESTION_LABELS[key] ?? key} ${key === 'exposureEv' ? `${signed} EV` : signed}`;
}

function formatBytes(bytes: number | null): string {
  if (!bytes) return '—';
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export const RollScreen: React.FC = () => {
  const {
    visibleCaptures,
    isSecureLockScreen,
    selectedPhotoId,
    setSelectedPhotoId,
    openPhotoInRawStudio,
    updatePhotoNotes,
    deletePhoto,
    exportPhotoXmp,
    applyRawAdjustmentsPatch,
    analyzePhotoOnCompanion,
    syncPrefs,
    setActiveTab,
    showToast,
  } = useObtura();

  const [filter, setFilter] = useState<RollFilter>('all');
  const [showSecondaryLens, setShowSecondaryLens] = useState(false);
  const [xmpPreview, setXmpPreview] = useState<string | null>(null);
  const [showCritiqueDetail, setShowCritiqueDetail] = useState(false);
  const [showFullMetadata, setShowFullMetadata] = useState(false);
  const [companionAnalysis, setCompanionAnalysis] = useState<CompanionCaptureAnalysis | null>(null);
  const [analyzingCompanion, setAnalyzingCompanion] = useState(false);
  const [companionError, setCompanionError] = useState<string | null>(null);

  useEffect(() => {
    setCompanionAnalysis(null);
    setCompanionError(null);
    setAnalyzingCompanion(false);
  }, [selectedPhotoId]);

  const filteredCaptures = useMemo(() => {
    return visibleCaptures.filter((c) => {
      if (filter === 'raw') return c.captureFormat === 'raw+jpeg';
      if (filter === 'dual') return c.dualCamEnabled;
      if (filter === 'synced') return c.syncStatus === 'synced';
      return true;
    });
  }, [visibleCaptures, filter]);

  const selectedPhoto: CapturedPhoto | undefined = useMemo(
    () => visibleCaptures.find((c) => c.id === selectedPhotoId),
    [visibleCaptures, selectedPhotoId],
  );

  const selectedCritique = useMemo(() => {
    if (!selectedPhoto) return null;
    return evaluateShotCritique({
      id: selectedPhoto.id,
      lensId: selectedPhoto.lensId,
      dualCamEnabled: selectedPhoto.dualCamEnabled,
      secondaryLensId: selectedPhoto.secondaryLensId,
      iso: selectedPhoto.iso,
      shutterSpeedSec: selectedPhoto.shutterSpeedSec,
      apertureF: selectedPhoto.apertureF,
      evCompensation: selectedPhoto.evCompensation,
      focusDistanceMeters: selectedPhoto.focusDistanceMeters ?? 'auto',
      whiteBalanceKelvin: selectedPhoto.whiteBalanceKelvin,
      captureFormat: selectedPhoto.captureFormat,
      clippedHighlightsPct: selectedPhoto.clippedHighlightsPct,
      crushedShadowsPct: selectedPhoto.crushedShadowsPct,
      rollDeg: selectedPhoto.rollDeg,
      dominantPalette: selectedPhoto.dominantPalette,
      lutId: selectedPhoto.recipeId,
    });
  }, [selectedPhoto]);

  const handleCopyXmp = (photo: CapturedPhoto) => {
    const xml = exportPhotoXmp(photo);
    setXmpPreview(xml);
    const nav =
      typeof globalThis !== 'undefined'
        ? (globalThis as { navigator?: Navigator }).navigator
        : undefined;
    if (nav?.clipboard?.writeText) {
      void nav.clipboard.writeText(xml).catch(() => {});
    }
    showToast('Sidecar .XMP gerado e copiado', 'cyan');
  };

  const handleAnalyzeCompanion = async () => {
    if (!selectedPhoto) return;
    setAnalyzingCompanion(true);
    setCompanionError(null);
    try {
      const result = await analyzePhotoOnCompanion(selectedPhoto.id);
      setCompanionAnalysis(result);
    } catch (err) {
      setCompanionError(
        err instanceof Error ? err.message : 'Não foi possível analisar a foto agora.',
      );
    } finally {
      setAnalyzingCompanion(false);
    }
  };

  if (selectedPhoto && selectedCritique) {
    const preview = buildCssFilterPreview(selectedPhoto.adjustmentsSnapshot);
    const nextLesson = getLessonById(selectedCritique.nextLessonId);
    const activeImgScene =
      showSecondaryLens && selectedPhoto.secondarySceneId
        ? selectedPhoto.secondarySceneId
        : selectedPhoto.sceneId;
    const companionPatch = companionAnalysis
      ? sanitizeSuggestedAdjustments(companionAnalysis.suggestedAdjustments)
      : {};
    const activeSuggestions = Object.entries(companionPatch).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === 'number' && Math.abs(entry[1]) > 0.01,
    );
    const companionPatchToApply = Object.fromEntries(activeSuggestions) as Partial<RawAdjustments>;

    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <View style={styles.inspectorTop}>
          <Pressable
            onPress={() => {
              setSelectedPhotoId(null);
              setShowSecondaryLens(false);
              setXmpPreview(null);
              setShowCritiqueDetail(false);
              setShowFullMetadata(false);
            }}
            style={styles.ghostBtn}
          >
            <Text style={styles.ghostBtnText}>← Rolo</Text>
          </Pressable>
          {!isSecureLockScreen && (
            <Pressable
              onPress={() => openPhotoInRawStudio(selectedPhoto.id)}
              style={styles.amberBtn}
            >
              <Text style={styles.amberBtnText}>Abrir no Lab RAW</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.heroPreviewCard}>
          <View style={styles.heroImgWrap}>
            <Image
              source={
                selectedPhoto.localFileUri
                  ? { uri: selectedPhoto.localFileUri }
                  : getSceneImage(activeImgScene)
              }
              resizeMode="cover"
              style={[
                styles.heroImg,
                Platform.OS === 'web'
                  ? ({ filter: preview.filterString } as unknown as Record<string, unknown>)
                  : undefined,
              ]}
            />
            <View style={styles.previewBadgesTop}>
              <Text style={styles.amberPill}>
                {selectedPhoto.captureFormat === 'raw+jpeg' ? 'RAW + JPEG' : 'JPEG'}
              </Text>
              <Text style={styles.darkPill}>{selectedPhoto.recipeShortCode}</Text>
              {selectedPhoto.editedAtIso && <Text style={styles.darkPill}>EDITADA</Text>}
            </View>
          </View>

          <View style={styles.heroMetaRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.photoTitle}>{selectedPhoto.title}</Text>
              <Text style={styles.photoSub} numberOfLines={1}>
                {selectedPhoto.lensLabel} · {selectedPhoto.spotName ?? selectedPhoto.locationLabel}
              </Text>
            </View>
            {selectedPhoto.dualCamEnabled && (
              <Pressable
                onPress={() => setShowSecondaryLens((v) => !v)}
                style={[styles.cyanBtn, showSecondaryLens && styles.cyanBtnActive]}
              >
                <Text
                  style={[styles.cyanBtnText, showSecondaryLens && styles.cyanBtnTextActive]}
                >
                  {showSecondaryLens ? 'Ver principal' : 'Ver secundária'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Compact critique summary */}
        <View style={styles.summaryCard}>
          <View style={styles.critiqueHeader}>
            <View style={styles.scoreRing}>
              <Text style={styles.scoreVal}>{selectedCritique.score}</Text>
              <Text style={styles.scoreDenom}>/100</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.critiqueVerdict}>{selectedCritique.verdict}</Text>
              <Text style={styles.metaMuted}>
                {selectedCritique.colorHarmony} · {selectedPhoto.recipeName}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => setShowCritiqueDetail((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showCritiqueDetail }}
            style={styles.disclosureRow}
          >
            <Text style={styles.disclosureText}>
              {showCritiqueDetail ? 'Ocultar análise' : 'Ver análise e telemetria'}
            </Text>
            <Text style={styles.disclosureChevron}>{showCritiqueDetail ? '−' : '+'}</Text>
          </Pressable>

          {showCritiqueDetail && (
            <View style={styles.critiqueDetail}>
              <View style={styles.telemetryStrip}>
                <HistogramSvg
                  luma={selectedPhoto.lumaHistogram}
                  red={selectedPhoto.redHistogram}
                  green={selectedPhoto.greenHistogram}
                  blue={selectedPhoto.blueHistogram}
                  width={150}
                  height={44}
                  clipHighlightsPct={selectedPhoto.clippedHighlightsPct}
                  crushShadowsPct={selectedPhoto.crushedShadowsPct}
                />
                <View style={styles.paletteRow}>
                  {selectedPhoto.dominantPalette.map((hex, i) => (
                    <View key={i} style={[styles.paletteDot, { backgroundColor: hex }]} />
                  ))}
                </View>
              </View>

              <View style={styles.critiqueCols}>
                <View style={styles.critiqueCol}>
                  <Text style={styles.colHead}>Pontos fortes</Text>
                  {selectedCritique.strengths.map((s, idx) => (
                    <Text key={idx} style={styles.critiqueBullet}>
                      ✓ {s}
                    </Text>
                  ))}
                </View>
                <View style={styles.critiqueCol}>
                  <Text style={styles.colHead}>O que melhorar</Text>
                  {selectedCritique.improvements.map((imp, idx) => (
                    <Text key={idx} style={styles.critiqueBullet}>
                      → {imp}
                    </Text>
                  ))}
                </View>
              </View>

              {nextLesson && (
                <Pressable onPress={() => setActiveTab('academy')} style={styles.lessonLinkBtn}>
                  <Text style={styles.lessonLinkText}>
                    Próxima aula: {nextLesson.title} →
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          <View style={styles.companionBox}>
            <View style={styles.companionHead}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.companionTitle}>Análise no Companion</Text>
                <Text style={styles.metaMuted}>
                  {analyzingCompanion
                    ? 'Analisando imagem…'
                    : companionAnalysis
                      ? `Resposta em ${Math.round(companionAnalysis.elapsedMs)} ms`
                      : syncPrefs.connected
                        ? 'Estatísticas reais e sugestões de melhoria'
                        : 'Conecte na aba Sistema para analisar'}
                </Text>
              </View>
              <Pressable
                onPress={() => void handleAnalyzeCompanion()}
                disabled={analyzingCompanion}
                style={[styles.ghostBtn, analyzingCompanion && { opacity: 0.55 }]}
              >
                <Text style={styles.ghostBtnText}>
                  {analyzingCompanion
                    ? 'Analisando…'
                    : companionAnalysis
                      ? 'Analisar de novo'
                      : 'Analisar'}
                </Text>
              </Pressable>
            </View>

            {companionError && (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {companionError}
              </Text>
            )}

            {companionAnalysis && (
              <View style={styles.companionResult}>
                <View style={styles.companionScoreRow}>
                  <Text style={styles.companionScore}>
                    {companionAnalysis.score}
                    <Text style={styles.companionScoreDenom}>/100</Text>
                  </Text>
                  <Text style={styles.companionVerdict}>{companionAnalysis.verdict}</Text>
                </View>
                <Text style={styles.metaMuted}>
                  Nitidez {Math.round(companionAnalysis.imageStats.sharpnessScore)}/100 · altas luzes{' '}
                  {companionAnalysis.imageStats.highlightClippingPct.toFixed(1)}% · dominante{' '}
                  {companionAnalysis.imageStats.colorCast}
                </Text>

                {companionAnalysis.quickTips.length > 0 && (
                  <View style={styles.companionList}>
                    {companionAnalysis.quickTips.map((tip, idx) => (
                      <Text key={idx} style={styles.critiqueBullet}>
                        • {tip}
                      </Text>
                    ))}
                  </View>
                )}

                <View style={styles.critiqueCols}>
                  <View style={styles.critiqueCol}>
                    <Text style={styles.colHead}>Pontos fortes</Text>
                    {companionAnalysis.strengths.map((item, idx) => (
                      <Text key={idx} style={styles.critiqueBullet}>
                        ✓ {item}
                      </Text>
                    ))}
                  </View>
                  <View style={styles.critiqueCol}>
                    <Text style={styles.colHead}>Melhorar</Text>
                    {companionAnalysis.improvements.map((item, idx) => (
                      <Text key={idx} style={styles.critiqueBullet}>
                        → {item}
                      </Text>
                    ))}
                  </View>
                </View>

                {activeSuggestions.length > 0 && (
                  <View style={styles.suggestionBox}>
                    <Text style={styles.colHead}>Ajustes sugeridos</Text>
                    <Text style={styles.suggestionList}>
                      {activeSuggestions
                        .map(([key, value]) => formatSuggestionValue(key, value))
                        .join(' · ')}
                    </Text>
                    <Pressable
                      onPress={() => {
                        openPhotoInRawStudio(selectedPhoto.id);
                        applyRawAdjustmentsPatch(companionPatchToApply);
                        showToast('Ajustes sugeridos carregados no Lab RAW', 'amber');
                      }}
                      style={[styles.amberBtn, { alignSelf: 'flex-start' }]}
                    >
                      <Text style={styles.amberBtnText}>Aplicar no Lab RAW</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>

        {/* Essential metadata always visible */}
        <View style={styles.metaBlock}>
          <MetaRow
            label="Câmera"
            value={`${selectedPhoto.cameraMake} ${selectedPhoto.cameraModel} · ${selectedPhoto.width}×${selectedPhoto.height}`}
          />
          <MetaRow
            label="Exposição"
            value={`${formatShutterSpeed(selectedPhoto.shutterSpeedSec)} · ISO ${selectedPhoto.iso} · f/${selectedPhoto.apertureF} · ${selectedPhoto.equiv35mm}mm`}
          />
          <MetaRow
            label="Local"
            value={
              selectedPhoto.neighborhood
                ? `${selectedPhoto.neighborhood}${selectedPhoto.city ? ` · ${selectedPhoto.city}` : ''}`
                : selectedPhoto.spotName ?? 'Sem localização'
            }
          />
          <MetaRow
            label="Sync"
            value={
              selectedPhoto.syncStatus === 'synced'
                ? 'Sincronizada via Tailscale ✓'
                : selectedPhoto.syncStatus === 'queued'
                  ? 'Na fila de sincronização'
                  : 'Somente local'
            }
          />
        </View>

        {/* Full metadata hidden by default */}
        <CollapsibleCard
          title="Metadados completos"
          summary="EXIF, óptica, GPS, IPTC, notas e sidecar .XMP"
          open={showFullMetadata}
          onOpenChange={setShowFullMetadata}
          contentStyle={styles.metaCollapseContent}
        >
          <MetadataBlock
            title="Câmera & Sensor"
            rows={[
              ['Aparelho', `${selectedPhoto.cameraMake} ${selectedPhoto.cameraModel}`],
              ['Lente Física', selectedPhoto.lensLabel],
              ['Sensor', selectedPhoto.sensorName],
              [
                'Resolução',
                `${selectedPhoto.megapixels} MP (${selectedPhoto.width} × ${selectedPhoto.height})`,
              ],
              [
                'Profundidade / Cor',
                `${selectedPhoto.bitDepth} · ${selectedPhoto.colorSpace}`,
              ],
              [
                'OIS / Camera2',
                `${selectedPhoto.oisEnabled ? 'OIS Ativo' : 'Desligado'} · ${selectedPhoto.hardwareLevel}`,
              ],
            ]}
          />

          <MetadataBlock
            title="Ótica & Exposição"
            rows={[
              [
                'Focal Física / 35mm',
                `${selectedPhoto.physicalFocalMm}mm (${selectedPhoto.equiv35mm}mm eq.) · f/${selectedPhoto.apertureF}`,
              ],
              [
                'Obturador / ISO',
                `${formatShutterSpeed(selectedPhoto.shutterSpeedSec)} · ISO ${selectedPhoto.iso}`,
              ],
              [
                'EV100 / EV Comp',
                `EV ${selectedPhoto.ev100.toFixed(1)} · ${selectedPhoto.evCompensation >= 0 ? '+' : ''}${selectedPhoto.evCompensation.toFixed(1)} EV`,
              ],
              [
                'Medição / Kelvin',
                `${selectedPhoto.meteringMode} · ${selectedPhoto.whiteBalanceKelvin}K (Tint ${selectedPhoto.whiteBalanceTint})`,
              ],
              [
                'Foco / Hiperfocal',
                `${selectedPhoto.focusDistanceMeters ? `${selectedPhoto.focusDistanceMeters.toFixed(1)}m` : 'AF-C'} · H = ${selectedPhoto.hyperfocalMeters.toFixed(2)}m`,
              ],
              ['Faixa DOF', selectedPhoto.dofRangeLabel],
              [
                'AEB / Dual-Cam',
                `${selectedPhoto.bracketingMode.toUpperCase()} · ${
                  selectedPhoto.dualCamEnabled
                    ? selectedPhoto.dualSyncDeltaMs !== undefined
                      ? `Sync Δ ${selectedPhoto.dualSyncDeltaMs}ms`
                      : 'Dupla'
                    : 'Única'
                }`,
              ],
            ]}
          />

          <MetadataBlock
            title="Localização & Luz"
            rows={[
              [
                'GPS',
                selectedPhoto.gpsLatitude != null && selectedPhoto.gpsLongitude != null
                  ? `${selectedPhoto.gpsLatitude.toFixed(5)}, ${selectedPhoto.gpsLongitude.toFixed(5)}${
                      selectedPhoto.gpsAltitudeM != null ? ` · ${selectedPhoto.gpsAltitudeM}m` : ''
                    }`
                  : 'Sem coordenadas',
              ],
              [
                'Bússola / Inclinação',
                `Azimute ${selectedPhoto.azimuthDeg}° · Pitch ${selectedPhoto.pitchDeg.toFixed(1)}° · Roll ${selectedPhoto.rollDeg.toFixed(1)}°`,
              ],
              ['Bairro / Cidade', `${selectedPhoto.neighborhood} · ${selectedPhoto.city}`],
              ['Local Atlas', selectedPhoto.spotName ?? selectedPhoto.locationLabel],
              ['Contexto', selectedPhoto.contextTag],
              [
                'Fase Solar & Clima',
                `${selectedPhoto.solarPhase} (${selectedPhoto.solarElevationDeg.toFixed(1)}°) · ${selectedPhoto.weatherNote}`,
              ],
            ]}
          />

          <MetadataBlock
            title="Receita & Cor"
            rows={[
              ['Receita Aplicada', `${selectedPhoto.recipeName} (${selectedPhoto.recipeShortCode})`],
              ['Harmonia Cromática', selectedCritique.colorHarmony],
              [
                'Faixa Dinâmica',
                selectedPhoto.dynamicRangeStops != null
                  ? `${selectedPhoto.dynamicRangeStops.toFixed(1)} stops`
                  : 'Sem medição',
              ],
              [
                'Clipping Altas / Sombras',
                `H ${selectedPhoto.clippedHighlightsPct.toFixed(1)}% · S ${selectedPhoto.crushedShadowsPct.toFixed(1)}%`,
              ],
              ['Nitidez de Foco', `${selectedPhoto.focusSharpnessScore}/100`],
            ]}
          />

          <View style={styles.metaBlock}>
            <Text style={styles.metaBlockTitle}>Integridade & Sync</Text>
            <MetaRow
              label="SHA-256"
              value={`${selectedPhoto.sha256.slice(0, 24)}…`}
              mono
            />
            <MetaRow
              label="Tamanhos"
              value={`JPG ${formatBytes(selectedPhoto.jpegSizeBytes)} · DNG ${formatBytes(selectedPhoto.rawDngSizeBytes)} · Dual ${formatBytes(selectedPhoto.dualSizeBytes)}`}
            />
            <MetaRow label="Keywords" value={selectedPhoto.keywords.join(', ')} />
            <MetaRow
              label="Ponte Revela / GPhotos"
              value={`Revela: ${selectedPhoto.revelaSynced ? 'OK ✓' : 'Pendente'} · Google Fotos: ${selectedPhoto.googlePhotosSynced ? 'OK ✓' : 'Opcional'}`}
            />
          </View>

          <Text style={styles.notesLabel}>Notas de campo (gravadas no .XMP)</Text>
          <TextInput
            value={selectedPhoto.fieldNotes}
            onChangeText={(txt) => updatePhotoNotes(selectedPhoto.id, txt)}
            multiline
            placeholder="Direção da luz, história do clique, detalhe do local…"
            placeholderTextColor={COLORS.textMuted}
            style={styles.notesInput}
          />

          <View style={styles.xmpActions}>
            <Pressable onPress={() => handleCopyXmp(selectedPhoto)} style={styles.amberBtn}>
              <Text style={styles.amberBtnText}>Exportar .XMP</Text>
            </Pressable>
            <Pressable onPress={() => deletePhoto(selectedPhoto.id)} style={styles.dangerBtn}>
              <Text style={styles.dangerBtnText}>Excluir foto</Text>
            </Pressable>
          </View>

          {xmpPreview && (
            <View style={styles.xmpBox}>
              <Text style={styles.xmpText} selectable>
                {xmpPreview}
              </Text>
            </View>
          )}
        </CollapsibleCard>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.screenTitle}>
          {isSecureLockScreen ? 'Sessão' : 'Rolo'}{' '}
          <Text style={styles.titleCount}>{visibleCaptures.length}</Text>
        </Text>
        <Pressable onPress={() => setActiveTab('camera')} style={styles.amberBtn}>
          <Text style={styles.amberBtnText}>+ Novo</Text>
        </Pressable>
      </View>

      {isSecureLockScreen && (
        <View style={styles.lockBanner}>
          <Text style={styles.photoSub}>
            Desbloqueie o aparelho para acessar o rolo completo e configurações.
          </Text>
        </View>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {FILTER_CHIPS.map((ch) => (
          <Pressable
            key={ch.id}
            onPress={() => setFilter(ch.id)}
            style={[styles.filterChip, filter === ch.id && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, filter === ch.id && styles.filterTextActive]}>
              {ch.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.grid}>
        {filteredCaptures.map((photo) => {
          const preview = buildCssFilterPreview(photo.adjustmentsSnapshot);
          return (
            <Pressable
              key={photo.id}
              onPress={() => setSelectedPhotoId(photo.id)}
              style={styles.gridCard}
            >
              <View style={styles.gridImgWrap}>
                <Image
                  source={
                    photo.localFileUri ? { uri: photo.localFileUri } : getSceneImage(photo.sceneId)
                  }
                  resizeMode="cover"
                  style={[
                    styles.gridImg,
                    Platform.OS === 'web'
                      ? ({ filter: preview.filterString } as unknown as Record<string, unknown>)
                      : undefined,
                  ]}
                />
                {(photo.captureFormat === 'raw+jpeg' || photo.dualCamEnabled) && (
                  <View style={styles.gridBadgesTop}>
                    {photo.captureFormat === 'raw+jpeg' && (
                      <Text style={styles.amberPill}>RAW</Text>
                    )}
                    {photo.dualCamEnabled && <Text style={styles.cyanPill}>DUAL</Text>}
                  </View>
                )}
              </View>
              <View style={styles.gridMeta}>
                <Text style={styles.gridTitle} numberOfLines={1}>
                  {photo.title}
                </Text>
                <Text style={styles.gridSub} numberOfLines={1}>
                  {photo.equiv35mm}mm · {photo.recipeShortCode} ·{' '}
                  {photo.syncStatus === 'synced' ? 'Sincronizada' : 'Local'}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {filteredCaptures.length === 0 && (
        <View style={styles.emptyCard}>
          <Text style={styles.photoSub}>Nenhuma foto com este filtro.</Text>
        </View>
      )}
    </ScrollView>
  );
};

const MetadataBlock: React.FC<{
  title: string;
  rows: [string, string][];
}> = ({ title, rows }) => (
  <View style={styles.metaBlock}>
    <Text style={styles.metaBlockTitle}>{title}</Text>
    <View style={styles.metaRows}>
      {rows.map(([label, value], i) => (
        <MetaRow key={i} label={label} value={value} />
      ))}
    </View>
  </View>
);

const MetaRow: React.FC<{ label: string; value: string; mono?: boolean }> = ({
  label,
  value,
  mono,
}) => (
  <View style={styles.metaRow}>
    <Text style={styles.metaKey}>{label}</Text>
    <Text style={[styles.metaVal, mono && TABULAR_NUMS]} numberOfLines={2}>
      {value}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.obsidian,
  },
  content: {
    padding: 14,
    paddingBottom: 36,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  titleCount: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: '600',
    ...TABULAR_NUMS,
  },
  filterRow: {
    gap: 6,
  },
  filterChip: {
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    minHeight: 36,
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: COLORS.amber,
    borderColor: COLORS.amber,
  },
  filterText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  filterTextActive: {
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridCard: {
    width: '48%',
    minWidth: 155,
    flexGrow: 1,
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    overflow: 'hidden',
  },
  gridImgWrap: {
    height: 190,
    position: 'relative',
    backgroundColor: '#050608',
  },
  gridImg: {
    width: '100%',
    height: '100%',
  },
  gridBadgesTop: {
    position: 'absolute',
    top: 7,
    left: 7,
    flexDirection: 'row',
    gap: 4,
  },
  amberPill: {
    backgroundColor: COLORS.amber,
    color: COLORS.textInverse,
    fontSize: 8,
    fontWeight: '900',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    ...TABULAR_NUMS,
  },
  cyanPill: {
    backgroundColor: 'rgba(9, 10, 12, 0.78)',
    color: COLORS.cyan,
    fontSize: 8,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    ...TABULAR_NUMS,
  },
  darkPill: {
    backgroundColor: 'rgba(9,10,12,0.78)',
    color: COLORS.textPrimary,
    fontSize: 8,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    ...TABULAR_NUMS,
  },
  gridMeta: {
    padding: 10,
    gap: 3,
  },
  gridTitle: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  gridSub: {
    color: COLORS.textSecondary,
    fontSize: 10,
    ...TABULAR_NUMS,
  },
  inspectorTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ghostBtn: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    minHeight: 36,
    paddingVertical: 7,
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
    paddingHorizontal: 14,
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
  dangerBtn: {
    backgroundColor: COLORS.crimsonSoft,
    borderWidth: 1,
    borderColor: COLORS.crimson,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    minHeight: 36,
    paddingVertical: 7,
  },
  dangerBtnText: {
    color: COLORS.crimson,
    fontSize: 11,
    fontWeight: '700',
  },
  heroPreviewCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 10,
    gap: 10,
  },
  heroImgWrap: {
    height: 280,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    position: 'relative',
  },
  heroImg: {
    width: '100%',
    height: '100%',
  },
  previewBadgesTop: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    gap: 5,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  photoTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  photoSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  cyanBtn: {
    backgroundColor: COLORS.cyanSoft,
    borderWidth: 1,
    borderColor: COLORS.cyan,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  cyanBtnActive: {
    backgroundColor: COLORS.cyan,
  },
  cyanBtnText: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '700',
  },
  cyanBtnTextActive: {
    color: COLORS.textInverse,
  },
  summaryCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 13,
    gap: 9,
  },
  critiqueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  scoreRing: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 2,
    borderColor: COLORS.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreVal: {
    color: COLORS.emerald,
    fontSize: 16,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  scoreDenom: {
    color: COLORS.textSecondary,
    fontSize: 8,
    ...TABULAR_NUMS,
  },
  critiqueVerdict: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  metaMuted: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  disclosureRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 7,
  },
  disclosureText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  disclosureChevron: {
    color: COLORS.textSecondary,
    fontSize: 18,
    fontWeight: '300',
  },
  critiqueDetail: {
    gap: 10,
  },
  telemetryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  paletteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    flex: 1,
  },
  paletteDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  critiqueCols: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  critiqueCol: {
    flex: 1,
    minWidth: 150,
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    padding: 10,
    gap: 5,
  },
  colHead: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  critiqueBullet: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  lessonLinkBtn: {
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 10,
  },
  lessonLinkText: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '700',
  },
  metaBlock: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 12,
    gap: 7,
  },
  metaBlockTitle: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 1,
  },
  metaCollapseContent: {
    paddingHorizontal: 10,
    paddingBottom: 12,
    gap: 10,
  },
  metaRows: {
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    paddingBottom: 5,
  },
  metaKey: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  metaVal: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'right',
    flex: 1,
  },
  notesLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  notesInput: {
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    padding: 10,
    minHeight: 64,
    color: COLORS.textPrimary,
    fontSize: 12,
    textAlignVertical: 'top',
  },
  xmpActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  xmpBox: {
    backgroundColor: '#07080A',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
  },
  xmpText: {
    color: COLORS.textSecondary,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
  lockBanner: {
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  emptyCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 18,
    alignItems: 'center',
  },
  companionBox: {
    gap: 9,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 10,
  },
  companionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  companionTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  errorText: {
    color: COLORS.crimson,
    fontSize: 12,
    lineHeight: 17,
  },
  companionResult: {
    gap: 9,
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
  },
  companionScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  companionScore: {
    color: COLORS.amber,
    fontSize: 24,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  companionScoreDenom: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  companionVerdict: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  companionList: {
    gap: 4,
  },
  suggestionBox: {
    gap: 7,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 9,
  },
  suggestionList: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
});
