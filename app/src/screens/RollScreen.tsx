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

import { formatShutterSpeed } from '../camera/presets';
import { HistogramSvg } from '../components/HistogramSvg';
import { evaluateShotCritique, getLessonById } from '../learning/index';
import { buildCssFilterPreview } from '../raw/index';
import { useObtura } from '../state/store';
import type { CapturedPhoto } from '../state/types';
import { getSceneImage } from '../theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';

type RollFilter = 'all' | 'raw' | 'dual' | 'street' | 'night' | 'outdoor' | 'synced';

const FILTER_CHIPS: { id: RollFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'raw', label: 'RAW DNG' },
  { id: 'dual', label: 'Dual-Cam' },
  { id: 'street', label: 'Rua SP' },
  { id: 'night', label: 'Noturna' },
  { id: 'outdoor', label: 'Trilhas & Praia' },
  { id: 'synced', label: 'Sincronizadas' },
];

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
    setActiveTab,
    showToast,
  } = useObtura();

  const [filter, setFilter] = useState<RollFilter>('all');
  const [showSecondaryLens, setShowSecondaryLens] = useState(false);
  const [xmpPreview, setXmpPreview] = useState<string | null>(null);

  const filteredCaptures = useMemo(() => {
    return visibleCaptures.filter((c) => {
      if (filter === 'raw') return c.captureFormat === 'raw+jpeg';
      if (filter === 'dual') return c.dualCamEnabled;
      if (filter === 'street')
        return c.contextTag === 'Rua SP' || c.contextTag === 'De Bike' || c.contextTag === 'Arquitetura';
      if (filter === 'night') return c.contextTag === 'Noturna';
      if (filter === 'outdoor') return c.contextTag === 'Trilha' || c.contextTag === 'Praia';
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
    const nav = typeof globalThis !== 'undefined' ? (globalThis as { navigator?: Navigator }).navigator : undefined;
    if (nav?.clipboard?.writeText) {
      void nav.clipboard.writeText(xml).catch(() => {});
    }
    showToast('Sidecar .XMP (Lightroom/Darktable) gerado e copiado!', 'cyan');
  };

  if (selectedPhoto && selectedCritique) {
    const preview = buildCssFilterPreview(selectedPhoto.adjustmentsSnapshot);
    const nextLesson = getLessonById(selectedCritique.nextLessonId);
    const activeImgScene =
      showSecondaryLens && selectedPhoto.secondarySceneId
        ? selectedPhoto.secondarySceneId
        : selectedPhoto.sceneId;

    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        {/* Inspector Top Bar */}
        <View style={styles.inspectorTop}>
          <Pressable
            onPress={() => {
              setSelectedPhotoId(null);
              setShowSecondaryLens(false);
              setXmpPreview(null);
            }}
            style={styles.ghostBtn}
          >
            <Text style={styles.ghostBtnText}>← Voltar ao Rolo</Text>
          </Pressable>
          <View style={styles.inspectorTopActions}>
            {!isSecureLockScreen && (
              <Pressable
                onPress={() => openPhotoInRawStudio(selectedPhoto.id)}
                style={styles.amberBtn}
              >
                <Text style={styles.amberBtnText}>Abrir no Lab RAW</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* High-res Preview + Dual-Cam Toggle */}
        <View style={styles.heroPreviewCard}>
          <View style={styles.heroImgWrap}>
            <Image
              source={selectedPhoto.localFileUri ? { uri: selectedPhoto.localFileUri } : getSceneImage(activeImgScene)}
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
                {selectedPhoto.captureFormat === 'raw+jpeg' ? 'DNG+JPG 12b' : 'JPEG'}
              </Text>
              <Text style={styles.darkPill}>{selectedPhoto.recipeShortCode}</Text>
              {selectedPhoto.dualCamEnabled && (
                <Text style={styles.cyanPill}>DUAL-CAM</Text>
              )}
            </View>
          </View>

          <View style={styles.heroMetaRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.photoTitle}>{selectedPhoto.title}</Text>
              <Text style={styles.photoSub}>
                {selectedPhoto.fileName} · {selectedPhoto.locationLabel}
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
                  {showSecondaryLens
                    ? `Secundária (${selectedPhoto.secondaryLensId})`
                    : `Primária (${selectedPhoto.lensId})`}
                </Text>
              </Pressable>
            )}
          </View>

          {/* Histogram + 5-Color Dominant Palette */}
          <View style={styles.telemetryStrip}>
            <HistogramSvg
              luma={selectedPhoto.lumaHistogram}
              red={selectedPhoto.redHistogram}
              green={selectedPhoto.greenHistogram}
              blue={selectedPhoto.blueHistogram}
              width={160}
              height={46}
              clipHighlightsPct={selectedPhoto.clippedHighlightsPct}
              crushShadowsPct={selectedPhoto.crushedShadowsPct}
            />
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={styles.blockEyebrow}>
                PALETA & HARMONIA ({selectedCritique.colorHarmony.toUpperCase()})
              </Text>
              <View style={styles.paletteRow}>
                {selectedPhoto.dominantPalette.map((hex, i) => (
                  <View key={i} style={styles.paletteChip}>
                    <View style={[styles.paletteDot, { backgroundColor: hex }]} />
                    <Text style={styles.paletteHex}>{hex}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.harmonyDetail}>{selectedCritique.colorHarmonyDetail}</Text>
            </View>
          </View>
        </View>

        {/* Automatic Photographic Critique */}
        <View style={styles.critiqueCard}>
          <View style={styles.critiqueHeader}>
            <View style={styles.scoreRing}>
              <Text style={styles.scoreVal}>{selectedCritique.score}</Text>
              <Text style={styles.scoreDenom}>/100</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.blockEyebrow}>CRÍTICA AUTOMÁTICA DE FOTOGRAFIA</Text>
              <Text style={styles.critiqueVerdict}>{selectedCritique.verdict}</Text>
            </View>
          </View>

          <View style={styles.critiqueCols}>
            <View style={styles.critiqueCol}>
              <Text style={styles.emeraldHead}>PONTOS FORTES</Text>
              {selectedCritique.strengths.map((s, idx) => (
                <Text key={idx} style={styles.critiqueBullet}>
                  ✓ {s}
                </Text>
              ))}
            </View>
            <View style={styles.critiqueCol}>
              <Text style={styles.amberHead}>O QUE MELHORAR</Text>
              {selectedCritique.improvements.map((imp, idx) => (
                <Text key={idx} style={styles.critiqueBullet}>
                  → {imp}
                </Text>
              ))}
            </View>
          </View>

          {nextLesson && (
            <Pressable
              onPress={() => setActiveTab('academy')}
              style={styles.lessonLinkBtn}
            >
              <Text style={styles.lessonLinkText}>
                Próxima aula sugerida: {nextLesson.title} →
              </Text>
            </Pressable>
          )}
        </View>

        {/* 5 COMPLETE METADATA BLOCKS */}
        {/* Block 1: Camera & Sensor */}
        <MetadataBlock
          index="01"
          title="Câmera & Sensor"
          rows={[
            ['Aparelho', `${selectedPhoto.cameraMake} ${selectedPhoto.cameraModel}`],
            ['Lente Física', selectedPhoto.lensLabel],
            ['Sensor', selectedPhoto.sensorName],
            ['Resolução', `${selectedPhoto.megapixels} MP (${selectedPhoto.width} × ${selectedPhoto.height})`],
            ['Profundidade / Cor', `${selectedPhoto.bitDepth} · ${selectedPhoto.colorSpace}`],
            ['OIS / Camera2', `${selectedPhoto.oisEnabled ? 'OIS Ativo' : 'Desligado'} · ${selectedPhoto.hardwareLevel}`],
          ]}
        />

        {/* Block 2: Optics & Exposure */}
        <MetadataBlock
          index="02"
          title="Ótica & Exposição"
          rows={[
            ['Focal Física / 35mm', `${selectedPhoto.physicalFocalMm}mm (${selectedPhoto.equiv35mm}mm eq.) · f/${selectedPhoto.apertureF}`],
            ['Obturador / ISO', `${formatShutterSpeed(selectedPhoto.shutterSpeedSec)} · ISO ${selectedPhoto.iso}`],
            ['EV100 / EV Comp', `EV ${selectedPhoto.ev100.toFixed(1)} · ${selectedPhoto.evCompensation >= 0 ? '+' : ''}${selectedPhoto.evCompensation.toFixed(1)} EV`],
            ['Medição / Kelvin', `${selectedPhoto.meteringMode} · ${selectedPhoto.whiteBalanceKelvin}K (Tint ${selectedPhoto.whiteBalanceTint})`],
            ['Foco / Hiperfocal', `${selectedPhoto.focusDistanceMeters ? `${selectedPhoto.focusDistanceMeters.toFixed(1)}m` : 'AF-C'} · H = ${selectedPhoto.hyperfocalMeters.toFixed(2)}m`],
            ['Faixa DOF (Near→Far)', selectedPhoto.dofRangeLabel],
            ['AEB / Dual-Cam', `${selectedPhoto.bracketingMode.toUpperCase()} · ${selectedPhoto.dualCamEnabled ? selectedPhoto.dualSyncDeltaMs !== undefined ? `Sync Δ ${selectedPhoto.dualSyncDeltaMs}ms` : 'Dupla' : 'Única'}`],
          ]}
        />

        {/* Block 3: Location, Bike & Solar Light */}
        <MetadataBlock
          index="03"
          title="Localização, Bike & Luz Solar"
          rows={[
            ['GPS Lat / Lng / Alt', selectedPhoto.gpsLatitude != null && selectedPhoto.gpsLongitude != null ? `${selectedPhoto.gpsLatitude.toFixed(5)}, ${selectedPhoto.gpsLongitude.toFixed(5)}${selectedPhoto.gpsAltitudeM != null ? ` · ${selectedPhoto.gpsAltitudeM}m` : ''}` : 'Sem coordenadas'],
            ['Bússola / Inclinação', `Azimute ${selectedPhoto.azimuthDeg}° · Pitch ${selectedPhoto.pitchDeg.toFixed(1)}° · Roll ${selectedPhoto.rollDeg.toFixed(1)}°`],
            ['Bairro / Cidade', `${selectedPhoto.neighborhood} · ${selectedPhoto.city}`],
            ['Local Atlas SP', selectedPhoto.spotName ?? selectedPhoto.locationLabel],
            ['Contexto', selectedPhoto.contextTag],
            ['Fase Solar & Clima', `${selectedPhoto.solarPhase} (${selectedPhoto.solarElevationDeg.toFixed(1)}°) · ${selectedPhoto.weatherNote}`],
          ]}
        />

        {/* Block 4: Recipe & Color Telemetry */}
        <MetadataBlock
          index="04"
          title="Receita & Telemetria de Cor"
          rows={[
            ['Receita Aplicada', `${selectedPhoto.recipeName} (${selectedPhoto.recipeShortCode})`],
            ['Harmonia Cromática', selectedCritique.colorHarmony],
            ['Faixa Dinâmica', selectedPhoto.dynamicRangeStops != null ? `${selectedPhoto.dynamicRangeStops.toFixed(1)} stops` : 'Sem medição'],
            ['Clipping Altas / Sombras', `H ${selectedPhoto.clippedHighlightsPct.toFixed(1)}% · S ${selectedPhoto.crushedShadowsPct.toFixed(1)}%`],
            ['Focus Sharpness Score', `${selectedPhoto.focusSharpnessScore}/100`],
          ]}
        />

        {/* Block 5: Integrity, IPTC & Sync */}
        <View style={styles.metaBlock}>
          <Text style={styles.blockEyebrow}>05 · INTEGRIDADE, IPTC & SYNC HOMELAB</Text>
          <View style={styles.metaRows}>
            <MetaRow label="SHA-256" value={`${selectedPhoto.sha256.slice(0, 24)}…`} mono />
            <MetaRow
              label="Tamanhos"
              value={`JPG ${formatBytes(selectedPhoto.jpegSizeBytes)} · DNG ${formatBytes(selectedPhoto.rawDngSizeBytes)} · Dual ${formatBytes(selectedPhoto.dualSizeBytes)}`}
            />
            <MetaRow label="Keywords IPTC" value={selectedPhoto.keywords.join(', ')} />
            <MetaRow
              label="Sync Homelab"
              value={
                selectedPhoto.syncStatus === 'synced'
                  ? 'Sincronizado via Tailscale ✓'
                  : selectedPhoto.syncStatus === 'queued'
                    ? 'Na fila Tailscale'
                    : 'Somente Local'
              }
            />
            <MetaRow
              label="Ponte Revela / GPhotos"
              value={`Revela: ${selectedPhoto.revelaSynced ? 'OK ✓' : 'Pendente'} · Google Fotos: ${selectedPhoto.googlePhotosSynced ? 'OK ✓' : 'Opcional'}`}
            />
          </View>

          <Text style={styles.notesLabel}>Notas de Campo (editáveis · gravadas no .XMP)</Text>
          <TextInput
            value={selectedPhoto.fieldNotes}
            onChangeText={(txt) => updatePhotoNotes(selectedPhoto.id, txt)}
            multiline
            placeholder="Anote direção da luz, história do clique ou detalhe do local..."
            placeholderTextColor={COLORS.textMuted}
            style={styles.notesInput}
          />

          <View style={styles.xmpActions}>
            <Pressable
              onPress={() => handleCopyXmp(selectedPhoto)}
              style={styles.amberBtn}
            >
              <Text style={styles.amberBtnText}>Copiar / Exportar Sidecar .XMP</Text>
            </Pressable>
            <Pressable
              onPress={() => deletePhoto(selectedPhoto.id)}
              style={styles.dangerBtn}
            >
              <Text style={styles.dangerBtnText}>Excluir</Text>
            </Pressable>
          </View>

          {xmpPreview && (
            <View style={styles.xmpBox}>
              <Text style={styles.xmpText} selectable>
                {xmpPreview}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={styles.blockEyebrow}>
            {isSecureLockScreen
              ? 'SESSÃO DA TELA DE BLOQUEIO · ACESSO RESTRITO'
              : 'FOLHA DE CONTATO · RAW DNG & DUAL-CAM'}
          </Text>
          <Text style={styles.screenTitle}>
            {isSecureLockScreen
              ? `Capturas desta Sessão (${visibleCaptures.length})`
              : `Rolo & Inspetor (${visibleCaptures.length})`}
          </Text>
        </View>
        <Pressable onPress={() => setActiveTab('camera')} style={styles.amberBtn}>
          <Text style={styles.amberBtnText}>+ Novo Clique</Text>
        </Pressable>
      </View>

      {isSecureLockScreen && (
        <View style={styles.metaBlock}>
          <Text style={styles.critiqueVerdict}>
            Desbloqueie o aparelho para acessar o rolo completo e configurações.
          </Text>
          <Text style={styles.photoSub}>
            Por segurança, apenas fotos registradas nesta sessão bloqueada ficam visíveis aqui.
          </Text>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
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
          const critique = evaluateShotCritique({
            id: photo.id,
            lensId: photo.lensId,
            iso: photo.iso,
            shutterSpeedSec: photo.shutterSpeedSec,
            apertureF: photo.apertureF,
            evCompensation: photo.evCompensation,
            captureFormat: photo.captureFormat,
            clippedHighlightsPct: photo.clippedHighlightsPct,
            crushedShadowsPct: photo.crushedShadowsPct,
            rollDeg: photo.rollDeg,
            dominantPalette: photo.dominantPalette,
            lutId: photo.recipeId,
          });
          return (
            <Pressable
              key={photo.id}
              onPress={() => setSelectedPhotoId(photo.id)}
              style={styles.gridCard}
            >
              <View style={styles.gridImgWrap}>
                <Image
                  source={photo.localFileUri ? { uri: photo.localFileUri } : getSceneImage(photo.sceneId)}
                  resizeMode="cover"
                  style={[
                    styles.gridImg,
                    Platform.OS === 'web'
                      ? ({ filter: preview.filterString } as unknown as Record<string, unknown>)
                      : undefined,
                  ]}
                />
                <View style={styles.gridBadgesTop}>
                  {photo.captureFormat === 'raw+jpeg' && (
                    <Text style={styles.amberPill}>RAW</Text>
                  )}
                  {photo.dualCamEnabled && <Text style={styles.cyanPill}>DUAL</Text>}
                  <Text style={styles.scorePill}>{critique.score}</Text>
                </View>
                <View style={styles.gridBadgesBottom}>
                  <Text style={styles.darkPill}>{photo.recipeShortCode}</Text>
                  <Text style={styles.darkPill}>{photo.equiv35mm}mm</Text>
                </View>
              </View>
              <View style={styles.gridMeta}>
                <Text style={styles.gridTitle} numberOfLines={1}>
                  {photo.title}
                </Text>
                <Text style={styles.gridSub} numberOfLines={1}>
                  {formatShutterSpeed(photo.shutterSpeedSec)} · ISO {photo.iso} ·{' '}
                  {photo.syncStatus === 'synced' ? 'Tailscale ✓' : 'Local'}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
};

const MetadataBlock: React.FC<{
  index: string;
  title: string;
  rows: [string, string][];
}> = ({ index, title, rows }) => (
  <View style={styles.metaBlock}>
    <Text style={styles.blockEyebrow}>
      {index} · {title.toUpperCase()}
    </Text>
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
    fontWeight: '800',
    marginTop: 2,
  },
  blockEyebrow: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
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
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterChipActive: {
    backgroundColor: COLORS.amber,
    borderColor: COLORS.amber,
  },
  filterText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  filterTextActive: {
    color: COLORS.textInverse,
    fontWeight: '800',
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
    height: 184,
    position: 'relative',
    backgroundColor: '#050608',
  },
  gridImg: {
    width: '100%',
    height: '100%',
  },
  gridBadgesTop: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  gridBadgesBottom: {
    position: 'absolute',
    bottom: 6,
    left: 6,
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
    ...TABULAR_NUMS,
  },
  cyanPill: {
    backgroundColor: COLORS.cyan,
    color: COLORS.textInverse,
    fontSize: 8,
    fontWeight: '900',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    ...TABULAR_NUMS,
  },
  scorePill: {
    backgroundColor: 'rgba(9,10,12,0.86)',
    color: COLORS.emerald,
    fontSize: 9,
    fontWeight: '900',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 'auto',
    ...TABULAR_NUMS,
  },
  darkPill: {
    backgroundColor: 'rgba(9,10,12,0.82)',
    color: COLORS.textPrimary,
    fontSize: 8,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    ...TABULAR_NUMS,
  },
  gridMeta: {
    padding: 9,
    gap: 2,
  },
  gridTitle: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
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
  inspectorTopActions: {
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
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  amberBtnText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '800',
  },
  dangerBtn: {
    backgroundColor: COLORS.crimsonSoft,
    borderWidth: 1,
    borderColor: COLORS.crimson,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  dangerBtnText: {
    color: COLORS.crimson,
    fontSize: 11,
    fontWeight: '800',
  },
  heroPreviewCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 11,
    gap: 10,
  },
  heroImgWrap: {
    height: 230,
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
    fontWeight: '800',
  },
  photoSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  cyanBtn: {
    backgroundColor: COLORS.cyanSoft,
    borderWidth: 1,
    borderColor: COLORS.cyan,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  cyanBtnActive: {
    backgroundColor: COLORS.cyan,
  },
  cyanBtnText: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
  },
  cyanBtnTextActive: {
    color: COLORS.textInverse,
  },
  telemetryStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
  },
  paletteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  paletteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0B0D11',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
  },
  paletteDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  paletteHex: {
    color: COLORS.textSecondary,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
  harmonyDetail: {
    color: COLORS.textSecondary,
    fontSize: 10,
    lineHeight: 14,
  },
  critiqueCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderBrass,
    padding: 13,
    gap: 10,
  },
  critiqueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  scoreRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 2,
    borderColor: COLORS.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreVal: {
    color: COLORS.emerald,
    fontSize: 17,
    fontWeight: '900',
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
    fontWeight: '700',
    marginTop: 2,
  },
  critiqueCols: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  critiqueCol: {
    flex: 1,
    minWidth: 150,
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    padding: 9,
    gap: 4,
  },
  emeraldHead: {
    color: COLORS.emerald,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  amberHead: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  critiqueBullet: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
  lessonLinkBtn: {
    backgroundColor: COLORS.cyanSoft,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.35)',
    padding: 9,
  },
  lessonLinkText: {
    color: COLORS.cyan,
    fontSize: 11,
    fontWeight: '800',
  },
  metaBlock: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 12,
    gap: 8,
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
    fontWeight: '700',
    textAlign: 'right',
    flex: 1,
  },
  notesLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  notesInput: {
    backgroundColor: '#0B0D11',
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    padding: 9,
    minHeight: 62,
    color: COLORS.textPrimary,
    fontSize: 12,
    textAlignVertical: 'top',
  },
  xmpActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  xmpBox: {
    backgroundColor: '#07080A',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
  },
  xmpText: {
    color: COLORS.cyan,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
});
