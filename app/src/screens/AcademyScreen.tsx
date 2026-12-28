import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
} from 'react-native';

import {
  S24_LENS_SPECS,
  computeHyperfocalRange,
  type LensId,
} from '../camera/presets';
import {
  ALL_SKILLS,
  CURRICULUM_MODULES,
  LESSONS,
  PROGRESSION_RANKS,
  computeAcademyProgress,
  filterQuickMissions,
  getLessonsForModule,
  getMicroLessonsByTrack,
  type QuickMissionContext,
} from '../learning/index';
import {
  PHOTO_SPOTS,
  SPOT_ZONES,
  computePortfolioSpotProgress,
  filterPhotoSpots,
  getPhotoSpotById,
  type SpotRegion,
  type SpotZone,
} from '../learning/spotsAtlas';
import {
  REFERENCE_STUDIES,
  referenceForLesson,
  referenceForMission,
  referenceForScene,
  referenceForSkill,
  type ReferenceStudy,
  type ReferenceStudyId,
} from '../learning/referenceStudies';
import { useObtura } from '../state/store';
import { getSceneImage } from '../theme/assets';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';

type AcademySubTab = 'tracks' | 'missions' | 'atlas' | 'lab' | 'references';

const STUDY_IMAGES: Record<ReferenceStudyId, ImageSourcePropType> = {
  'cartier-bresson': require('../../assets/studies/study-decisive-moment.jpg'),
  'fan-ho': require('../../assets/studies/study-fan-ho-chiaroscuro.jpg'),
  'saul-leiter': require('../../assets/studies/study-saul-leiter-color.jpg'),
  moriyama: require('../../assets/studies/study-moriyama-night.jpg'),
  salgado: require('../../assets/studies/study-salgado-landscape.jpg'),
  'ansel-adams': require('../../assets/studies/study-raw-color-science.jpg'),
  'thomaz-farkas': getSceneImage('minhocao-sunset'),
};

const CONTEXT_LABELS: Record<QuickMissionContext | 'all', string> = {
  all: 'Todos',
  em_casa: 'Em Casa',
  rua_sp: 'Rua SP',
  bike: 'De Bike',
  noite_sp: 'Noite SP',
  trilha: 'Trilha',
  praia: 'Praia',
};

const REGION_OPTIONS: { id: SpotRegion | 'all'; label: string }[] = [
  { id: 'all', label: `Todas (${PHOTO_SPOTS.length})` },
  { id: 'sp-capital', label: 'SP Capital' },
  { id: 'litoral-sp', label: 'Litoral SP' },
  { id: 'interior-sp', label: 'Interior SP' },
  { id: 'sp-entorno', label: 'Entorno SP' },
  { id: 'brasil', label: 'Brasil' },
];

export const AcademyScreen: React.FC = () => {
  const {
    academy,
    toggleMicroLessonComplete,
    toggleQuickMissionComplete,
    toggleDeepLessonComplete,
    toggleSpotVisited,
    launchPracticeInViewfinder,
  } = useObtura();

  const [subTab, setSubTab] = useState<AcademySubTab>('tracks');
  const scrollRef = useRef<ScrollView>(null);
  const [selectedStudyId, setSelectedStudyId] = useState<ReferenceStudyId>('cartier-bresson');
  const [failedLink, setFailedLink] = useState<string | null>(null);
  const selectedStudy = REFERENCE_STUDIES[selectedStudyId];
  const studySpot = getPhotoSpotById(selectedStudy.atlasSpotId);

  // Track & micro-lessons state
  const [selectedTrack, setSelectedTrack] = useState<number>(1);
  const [expandedMicroId, setExpandedMicroId] = useState<string | null>('ml-01-04');

  // Quick missions filters
  const [missionContext, setMissionContext] = useState<QuickMissionContext | 'all'>('all');
  const [missionDuration, setMissionDuration] = useState<5 | 10 | 15 | 'all'>('all');

  // Atlas SP & Brasil filters
  const [spotRegion, setSpotRegion] = useState<SpotRegion | 'all'>('all');
  const [spotZone, setSpotZone] = useState<SpotZone | 'all'>('all');
  const [bikeOnly, setBikeOnly] = useState(false);
  const [spotQuery, setSpotQuery] = useState('');
  const [visibleSpotLimit, setVisibleSpotLimit] = useState(24);

  // Optical Lab & Deep Curriculum state
  const [calcLens, setCalcLens] = useState<LensId>('wide');
  const [calcFocusM, setCalcFocusM] = useState<number>(2.5);
  const [selectedModuleId, setSelectedModuleId] = useState<string>(CURRICULUM_MODULES[0].id);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  const progress = useMemo(
    () =>
      computeAcademyProgress({
        completedMicroIds: academy.completedMicroLessonIds,
        completedQuickMissionIds: academy.completedQuickMissionIds,
        completedLessonIds: academy.completedDeepLessonIds,
        completedFieldMissionIds: academy.completedFieldMissionIds,
      }),
    [academy],
  );

  const spotProgress = useMemo(
    () => computePortfolioSpotProgress(academy.visitedSpotIds),
    [academy.visitedSpotIds],
  );

  const trackMicroLessons = useMemo(
    () => getMicroLessonsByTrack(selectedTrack),
    [selectedTrack],
  );

  const filteredMissions = useMemo(
    () =>
      filterQuickMissions({
        context: missionContext,
        durationMin: missionDuration,
      }),
    [missionContext, missionDuration],
  );

  const filteredSpots = useMemo(
    () =>
      filterPhotoSpots({
        region: spotRegion,
        zone: spotZone,
        bikeOnly,
        query: spotQuery,
      }),
    [spotRegion, spotZone, bikeOnly, spotQuery],
  );

  const calcDof = useMemo(
    () => computeHyperfocalRange(calcLens, calcFocusM),
    [calcLens, calcFocusM],
  );

  const moduleLessons = useMemo(
    () => getLessonsForModule(selectedModuleId),
    [selectedModuleId],
  );

  const nextMicro = progress.nextRecommendedMicro;

  const showStudy = (study: ReferenceStudy) => {
    setFailedLink(null);
    setSelectedStudyId(study.id);
    setSubTab('references');
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const openStudySource = async ({ url, institution }: ReferenceStudy['work']) => {
    setFailedLink(null);
    try {
      await Linking.openURL(url);
    } catch {
      setFailedLink(institution);
    }
  };

  const studyButton = (study: ReferenceStudy) => (
    <Pressable
      onPress={() => showStudy(study)}
      accessibilityRole="button"
      accessibilityLabel={`Estudo visual com ${study.author}: ${study.title}`}
      style={styles.ghostBtn}
    >
      <Text style={styles.ghostBtnText}>Estudo visual · {study.author}</Text>
    </Pressable>
  );

  return (
    <ScrollView ref={scrollRef} style={styles.root} contentContainerStyle={styles.content}>
      {/* Hero Progression Dashboard */}
      {subTab !== 'references' && (
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.rankBadge}>
              <Text style={styles.rankBadgeText}>{progress.currentRank.badge}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>ACADEMIA OBTURA · ZERO → PROFISSIONAL</Text>
              <Text style={styles.heroTitle}>{progress.currentRank.title}</Text>
              <Text style={styles.heroSub}>{progress.currentRank.subtitle}</Text>
            </View>
            <View style={styles.xpPill}>
              <Text style={styles.xpValue}>{progress.totalXp + spotProgress.totalSpotXp} XP</Text>
              <Text style={styles.xpMastery}>{progress.overallMasteryPct}% maestria</Text>
            </View>
          </View>

          {/* Rank Progress Bar */}
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress.rankProgressPct}%` }]} />
          </View>
          <View style={styles.progressMetaRow}>
            <Text style={styles.metaText}>
              {progress.completedMicroCount}/{progress.totalMicroCount} micro-aulas ·{' '}
              {progress.completedQuickCount}/{progress.totalQuickCount} missões ·{' '}
              {spotProgress.totalCompleted}/{spotProgress.totalSpots} locais SP/BR
            </Text>
            {progress.nextRank && (
              <Text style={styles.metaAmber}>
                Faltam {progress.xpToNextRank} XP → {progress.nextRank.badge}
              </Text>
            )}
          </View>

          {/* 6 Skill Mastery Bars */}
          <View style={styles.skillsGrid}>
            {ALL_SKILLS.map((sk) => {
              const st = progress.skills[sk];
              return (
                <View key={sk} style={styles.skillItem}>
                  <View style={styles.skillTop}>
                    <Text style={styles.skillLabel} numberOfLines={1}>
                      {st.label}
                    </Text>
                    <Text style={styles.skillPct}>{st.pct}%</Text>
                  </View>
                  <View style={styles.skillTrack}>
                    <View style={[styles.skillFill, { width: `${st.pct}%` }]} />
                  </View>
                </View>
              );
            })}
          </View>

          {/* Next Recommended Micro-Lesson CTA */}
          {nextMicro && (
            <View style={styles.nextCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.nextEyebrow}>
                  CONTINUAR · PRÓXIMA MICRO-AULA ({nextMicro.durationMin} MIN · +{nextMicro.xp} XP)
                </Text>
                <Text style={styles.nextTitle}>{nextMicro.title}</Text>
                <Text style={styles.nextConcept} numberOfLines={2}>
                  {nextMicro.concept}
                </Text>
              </View>
              <View style={styles.nextActions}>
                <Pressable
                  onPress={() =>
                    launchPracticeInViewfinder({
                      patch: nextMicro.cameraPatch,
                      presetId: nextMicro.presetId,
                      guide: nextMicro.guide,
                      label: nextMicro.title,
                    })
                  }
                  style={styles.amberBtn}
                >
                  <Text style={styles.amberBtnText}>Praticar</Text>
                </Pressable>
                <Pressable
                  onPress={() => toggleMicroLessonComplete(nextMicro.id)}
                  style={styles.ghostBtn}
                >
                  <Text style={styles.ghostBtnText}>Concluir</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      )}

      <View style={styles.subTabsRow} accessibilityRole="tablist">
        {[
          { id: 'tracks' as const, label: 'Trilha' },
          { id: 'missions' as const, label: 'Missões' },
          { id: 'atlas' as const, label: 'Atlas' },
          { id: 'lab' as const, label: 'Lab Ótico' },
          { id: 'references' as const, label: 'Referências' },
        ].map((tab) => {
          const active = subTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => {
                setSubTab(tab.id);
                scrollRef.current?.scrollTo({ y: 0, animated: false });
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.subTab, active && styles.subTabActive]}
            >
              <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* SUB-TAB 1: 120 MICRO-LESSONS BY 10 TRACKS */}
      {subTab === 'tracks' && (
        <View style={styles.section}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {PROGRESSION_RANKS.map((r) => {
              const active = selectedTrack === r.trackIndex;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => setSelectedTrack(r.trackIndex)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {r.badge} · {r.title.replace(/^Nível \d+ — /, '')}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.listStack}>
            {trackMicroLessons.map((ml) => {
              const done = academy.completedMicroLessonIds.includes(ml.id);
              const expanded = expandedMicroId === ml.id;
              return (
                <View key={ml.id} style={[styles.card, done && styles.cardDone]}>
                  <Pressable
                    onPress={() => setExpandedMicroId(expanded ? null : ml.id)}
                    style={styles.cardHeaderRow}
                  >
                    <Pressable
                      onPress={() => toggleMicroLessonComplete(ml.id)}
                      style={[styles.checkCircle, done && styles.checkCircleDone]}
                    >
                      <Text style={styles.checkMark}>{done ? '✓' : ''}</Text>
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>
                        {ml.order}. {ml.title}
                      </Text>
                      <Text style={styles.cardMeta}>
                        {ml.durationMin} min · +{ml.xp} XP · {ml.trackTitle}
                      </Text>
                    </View>
                    <Text style={styles.chevron}>{expanded ? '▲' : '▼'}</Text>
                  </Pressable>

                  {expanded && (
                    <View style={styles.cardBody}>
                      <Text style={styles.bodyText}>{ml.concept}</Text>
                      <View style={styles.actionBox}>
                        <Text style={styles.actionBoxLabel}>AÇÃO NO GALAXY S24</Text>
                        <Text style={styles.bodyText}>{ml.actionTask}</Text>
                      </View>
                      <Text style={styles.tipLine}>Dica rápida: {ml.quickTip}</Text>
                      <View style={styles.cardBtns}>
                        <Pressable
                          onPress={() =>
                            launchPracticeInViewfinder({
                              patch: ml.cameraPatch,
                              presetId: ml.presetId,
                              guide: ml.guide,
                              label: ml.title,
                            })
                          }
                          style={styles.amberBtn}
                        >
                          <Text style={styles.amberBtnText}>Praticar no Visor</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => toggleMicroLessonComplete(ml.id)}
                          style={[styles.ghostBtn, done && styles.emeraldOutlineBtn]}
                        >
                          <Text style={[styles.ghostBtnText, done && styles.emeraldText]}>
                            {done ? 'Concluída ✓' : `Concluir (+${ml.xp} XP)`}
                          </Text>
                        </Pressable>
                        {studyButton(referenceForSkill(ml.skill))}
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* SUB-TAB 2: 24 QUICK MISSIONS (5–15 MIN) */}
      {subTab === 'missions' && (
        <View style={styles.section}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {(['all', 'em_casa', 'rua_sp', 'bike', 'noite_sp', 'trilha', 'praia'] as const).map(
              (ctx) => (
                <Pressable
                  key={ctx}
                  onPress={() => setMissionContext(ctx)}
                  style={[styles.chip, missionContext === ctx && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, missionContext === ctx && styles.chipTextActive]}
                  >
                    {CONTEXT_LABELS[ctx]}
                  </Text>
                </Pressable>
              ),
            )}
          </ScrollView>

          <View style={styles.durationRow}>
            {(['all', 5, 10, 15] as const).map((dur) => (
              <Pressable
                key={String(dur)}
                onPress={() => setMissionDuration(dur)}
                style={[styles.miniPill, missionDuration === dur && styles.miniPillActive]}
              >
                <Text
                  style={[
                    styles.miniPillText,
                    missionDuration === dur && styles.miniPillTextActive,
                  ]}
                >
                  {dur === 'all' ? 'Qualquer tempo' : `${dur} min`}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.listStack}>
            {filteredMissions.map((qm) => {
              const done = academy.completedQuickMissionIds.includes(qm.id);
              return (
                <View key={qm.id} style={[styles.card, done && styles.cardDone]}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.badgeRow}>
                        <Text style={styles.amberBadge}>{CONTEXT_LABELS[qm.context]}</Text>
                        <Text style={styles.cyanBadge}>{qm.durationMin} min</Text>
                        <Text style={styles.mutedBadge}>{qm.targetShots} cliques</Text>
                        <Text style={styles.amberBadge}>+{qm.xp} XP</Text>
                      </View>
                      <Text style={styles.cardTitle}>{qm.title}</Text>
                    </View>
                  </View>
                  <Text style={styles.bodyText}>{qm.objective}</Text>
                  <Text style={styles.tipLine}>Critério de sucesso: {qm.successCriteria}</Text>
                  <View style={styles.cardBtns}>
                    <Pressable
                      onPress={() =>
                        launchPracticeInViewfinder({
                          patch: qm.cameraPatch,
                          recipeId: qm.recipeId,
                          guide: qm.guide,
                          sceneId: qm.sceneId,
                          missionId: qm.id,
                          label: qm.title,
                        })
                      }
                      style={styles.amberBtn}
                    >
                      <Text style={styles.amberBtnText}>Carregar no Visor</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => toggleQuickMissionComplete(qm.id)}
                      style={[styles.ghostBtn, done && styles.emeraldOutlineBtn]}
                    >
                      <Text style={[styles.ghostBtnText, done && styles.emeraldText]}>
                        {done ? 'Missão Concluída ✓' : `Concluir (+${qm.xp} XP)`}
                      </Text>
                    </Pressable>
                    {studyButton(referenceForMission(qm))}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* SUB-TAB 3: ATLAS SP & BRASIL (130 PHOTO SPOTS + PORTFOLIO) */}
      {subTab === 'atlas' && (
        <View style={styles.section}>
          {/* Portfolio Progress Overview */}
          <View style={styles.portfolioCard}>
            <View style={styles.portfolioTop}>
              <Text style={styles.cardTitle}>Portfólio Fotográfico SP & Brasil</Text>
              <Text style={styles.xpValue}>
                {spotProgress.totalCompleted}/{spotProgress.totalSpots} ({spotProgress.overallPct}%)
              </Text>
            </View>
            <Text style={styles.cardMeta}>
              SP Capital & Entorno: {spotProgress.spCompleted}/{spotProgress.spTotal} · Brasil
              Expansão: {spotProgress.brasilCompleted}/{spotProgress.brasilTotal}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.zoneProgressRow}>
              {spotProgress.zones
                .filter((z) => spotRegion === 'all' || z.region === spotRegion)
                .map((z) => {
                  const selected = spotZone === z.zone;
                  return (
                    <Pressable
                      key={z.zone}
                      onPress={() => {
                        setSpotZone(selected ? 'all' : z.zone);
                        setVisibleSpotLimit(24);
                      }}
                      style={[styles.zonePill, selected && styles.zonePillActive]}
                    >
                      <Text style={[styles.zoneName, selected && styles.zoneNameActive]} numberOfLines={1}>
                        {z.zone.split(',')[0]}
                      </Text>
                      <Text style={styles.zoneCount}>
                        {z.completed}/{z.total}
                      </Text>
                    </Pressable>
                  );
                })}
            </ScrollView>
          </View>

          {/* Search & Filters */}
          <View style={styles.searchRow}>
            <TextInput
              value={spotQuery}
              onChangeText={(txt) => {
                setSpotQuery(txt);
                setVisibleSpotLimit(24);
              }}
              placeholder="Buscar bairro, cidade, praia, trilha (ex: MASP, Ilhabela, Campos, Rio)..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
            />
            <Pressable
              onPress={() => {
                setBikeOnly((v) => !v);
                setVisibleSpotLimit(24);
              }}
              style={[styles.bikeBtn, bikeOnly && styles.bikeBtnActive]}
            >
              <Text style={[styles.bikeBtnText, bikeOnly && styles.bikeBtnTextActive]}>
                🚲 Bike
              </Text>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {REGION_OPTIONS.map((reg) => (
              <Pressable
                key={reg.id}
                onPress={() => {
                  setSpotRegion(reg.id);
                  setSpotZone('all');
                  setVisibleSpotLimit(24);
                }}
                style={[styles.chip, spotRegion === reg.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, spotRegion === reg.id && styles.chipTextActive]}>
                  {reg.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <Text style={styles.cardMeta}>
            Exibindo {Math.min(visibleSpotLimit, filteredSpots.length)} de {filteredSpots.length}{' '}
            localidades encontradas ({SPOT_ZONES.length} zonas)
          </Text>

          <View style={styles.listStack}>
            {filteredSpots.slice(0, visibleSpotLimit).map((spot) => {
              const visited = academy.visitedSpotIds.includes(spot.id);
              const lensLabel =
                spot.recommendedLens === 'wide'
                  ? '24mm'
                  : spot.recommendedLens === 'tele3x'
                    ? '69mm'
                    : '13mm';
              return (
                <View key={spot.id} style={[styles.card, visited && styles.cardDone]}>
                  <View style={styles.badgeRow}>
                    <Text style={styles.amberBadge}>{spot.neighborhood}</Text>
                    <Text style={styles.cyanBadge}>{spot.bestTimes.slice(0, 2).join(' · ')}</Text>
                    {spot.bikeAccess !== 'viagem' && (
                      <Text style={styles.emeraldBadge}>
                        🚲 {spot.bikeAccess === 'ciclovia' ? 'Ciclovia' : 'Pedalável'}
                      </Text>
                    )}
                    <Text style={styles.mutedBadge}>
                      {lensLabel} · {spot.recommendedRecipeId}
                    </Text>
                  </View>

                  <Text style={styles.cardTitle}>{spot.name}</Text>
                  <Text style={styles.bodyText}>{spot.shotIdea}</Text>
                  <Text style={styles.tipLine}>
                    Composição: {spot.compositionFocus} · Estilos: {spot.photoStyles.join(', ')}
                  </Text>

                  <View style={styles.cardBtns}>
                    <Pressable
                      onPress={() =>
                        launchPracticeInViewfinder({
                          patch: spot.cameraPatch,
                          recipeId: spot.recommendedRecipeId,
                          guide: spot.recommendedGuide,
                          sceneId: spot.sceneId,
                          spotId: spot.id,
                          label: spot.name,
                        })
                      }
                      style={styles.amberBtn}
                    >
                      <Text style={styles.amberBtnText}>Ir Fotografar Aqui</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => toggleSpotVisited(spot.id)}
                      style={[styles.ghostBtn, visited && styles.emeraldOutlineBtn]}
                    >
                      <Text style={[styles.ghostBtnText, visited && styles.emeraldText]}>
                        {visited ? 'No Portfólio ✓' : `Marcar Visitado (+${spot.xp} XP)`}
                      </Text>
                    </Pressable>
                    {studyButton(referenceForScene(spot.sceneId))}
                  </View>
                </View>
              );
            })}
          </View>

          {filteredSpots.length > visibleSpotLimit && (
            <Pressable
              onPress={() => setVisibleSpotLimit((n) => n + 24)}
              style={styles.loadMoreBtn}
            >
              <Text style={styles.loadMoreText}>
                Mostrar mais 24 localidades ({filteredSpots.length - visibleSpotLimit} restantes)
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {/* SUB-TAB 4: OPTICAL LAB (S24 HYPERFOCAL CALCULATOR + 6 DEEP MODULES WITH QUIZ) */}
      {subTab === 'lab' && (
        <View style={styles.section}>
          {/* Interactive S24 Hyperfocal Calculator */}
          <View style={styles.card}>
            <Text style={styles.eyebrow}>LABORATÓRIO ÓTICO GALAXY S24</Text>
            <Text style={styles.cardTitle}>Calculadora Hiperfocal & Profundidade de Campo</Text>

            <View style={styles.calcLensRow}>
              {(['ultrawide', 'wide', 'tele3x'] as const).map((lid) => {
                const spec = S24_LENS_SPECS[lid];
                const active = calcLens === lid;
                return (
                  <Pressable
                    key={lid}
                    onPress={() => setCalcLens(lid)}
                    style={[styles.calcLensBtn, active && styles.calcLensBtnActive]}
                  >
                    <Text style={[styles.calcLensTitle, active && styles.calcLensTitleActive]}>
                      {spec.zoomBadge} · {spec.equiv35mm}mm
                    </Text>
                    <Text style={styles.calcLensSub}>f/{spec.apertureF}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.cardMeta}>
              Distância de Foco Manual: <Text style={styles.metaAmber}>{calcFocusM.toFixed(1)} m</Text>
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {[0.5, 1.0, 1.5, 2.0, 2.5, 3.5, 5.0, 8.0, 15.0].map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setCalcFocusM(m)}
                  style={[styles.miniPill, Math.abs(calcFocusM - m) < 0.05 && styles.miniPillActive]}
                >
                  <Text
                    style={[
                      styles.miniPillText,
                      Math.abs(calcFocusM - m) < 0.05 && styles.miniPillTextActive,
                    ]}
                  >
                    {m}m
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Visual Sharpness Zone Bar */}
            <View style={styles.dofVisualBox}>
              <View style={styles.dofReadoutRow}>
                <View>
                  <Text style={styles.dofKey}>FAIXA NÍTIDA (NEAR → FAR)</Text>
                  <Text style={styles.dofBigVal}>{calcDof.label}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.dofKey}>DISTÂNCIA HIPERFOCAL</Text>
                  <Text style={styles.dofBigValCyan}>{calcDof.hyperfocalMeters.toFixed(2)} m</Text>
                </View>
              </View>

              <View style={styles.dofBarTrack}>
                <View
                  style={[
                    styles.dofBarSharp,
                    {
                      left: `${Math.min(75, Math.round((calcDof.nearMeters / 12) * 100))}%`,
                      right: calcDof.farMeters === null ? 0 : `${Math.max(5, 100 - Math.round((calcDof.farMeters / 12) * 100))}%`,
                    },
                  ]}
                />
              </View>
              <View style={styles.dofAxisRow}>
                <Text style={styles.dofAxisText}>0m</Text>
                <Text style={styles.dofAxisText}>2.5m (Snap)</Text>
                <Text style={styles.dofAxisText}>6m</Text>
                <Text style={styles.dofAxisText}>∞ Infinito</Text>
              </View>

              <Pressable
                onPress={() =>
                  launchPracticeInViewfinder({
                    patch: { lensId: calcLens, focusDistanceMeters: calcFocusM },
                    label: `Snap ${S24_LENS_SPECS[calcLens].equiv35mm}mm em ${calcFocusM}m`,
                  })
                }
                style={[styles.amberBtn, { alignSelf: 'flex-start', marginTop: 6 }]}
              >
                <Text style={styles.amberBtnText}>Aplicar Foco no Visor</Text>
              </Pressable>
            </View>
          </View>

          {/* 6 Deep Modules (18 Lessons + Interactive Quiz) */}
          <Text style={styles.sectionTitle}>
            6 Módulos Completos ({LESSONS.length} Aulas Aprofundadas com Quiz)
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {CURRICULUM_MODULES.map((m) => (
              <Pressable
                key={m.id}
                onPress={() => setSelectedModuleId(m.id)}
                style={[styles.chip, selectedModuleId === m.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedModuleId === m.id && styles.chipTextActive]}>
                  M{m.order} · {m.title.split('&')[0].trim()}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.listStack}>
            {moduleLessons.map((lesson) => {
              const done = academy.completedDeepLessonIds.includes(lesson.id);
              const picked = quizAnswers[lesson.id];
              const answered = picked !== undefined;
              const isCorrect = picked === lesson.quiz.correctIndex;
              const study = referenceForLesson(lesson);

              return (
                <View key={lesson.id} style={[styles.card, done && styles.cardDone]}>
                  <View style={styles.cardHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.eyebrow}>
                        {lesson.level.toUpperCase()} · {lesson.durationMin} MIN
                      </Text>
                      <Text style={styles.cardTitle}>{lesson.title}</Text>
                    </View>
                    <Pressable
                      onPress={() => toggleDeepLessonComplete(lesson.id)}
                      style={[styles.ghostBtn, done && styles.emeraldOutlineBtn]}
                    >
                      <Text style={[styles.ghostBtnText, done && styles.emeraldText]}>
                        {done ? 'Lida ✓' : 'Marcar'}
                      </Text>
                    </Pressable>
                  </View>
                  <Text style={styles.bodyText}>{lesson.summary}</Text>

                  <View style={styles.actionBox}>
                    <Text style={styles.actionBoxLabel}>DICA S24</Text>
                    <Text style={styles.bodyText}>{lesson.s24Tip}</Text>
                  </View>
                  <View style={styles.actionBox}>
                    <Text style={styles.actionBoxLabel}>EXERCÍCIO EM CAMPO</Text>
                    <Text style={styles.bodyText}>{lesson.practiceExercise}</Text>
                  </View>
                  {study && <View style={styles.cardBtns}>{studyButton(study)}</View>}

                  {/* Interactive Quiz */}
                  <View style={styles.quizBox}>
                    <Text style={styles.quizLabel}>QUIZ PRÁTICO</Text>
                    <Text style={styles.quizQ}>{lesson.quiz.question}</Text>
                    {lesson.quiz.options.map((opt, idx) => {
                      const isPicked = picked === idx;
                      const showRight = answered && idx === lesson.quiz.correctIndex;
                      const showWrong = isPicked && !isCorrect;
                      return (
                        <Pressable
                          key={idx}
                          onPress={() => {
                            setQuizAnswers((prev) => ({ ...prev, [lesson.id]: idx }));
                            if (idx === lesson.quiz.correctIndex && !done) {
                              toggleDeepLessonComplete(lesson.id);
                            }
                          }}
                          style={[
                            styles.quizOpt,
                            showRight && styles.quizOptRight,
                            showWrong && styles.quizOptWrong,
                          ]}
                        >
                          <Text style={styles.quizOptText}>{opt}</Text>
                        </Pressable>
                      );
                    })}
                    {answered && (
                      <Text
                        style={[
                          styles.quizExplain,
                          { color: isCorrect ? COLORS.emerald : COLORS.amber },
                        ]}
                      >
                        {isCorrect ? '✓ Correto! ' : 'Quase! '}
                        {lesson.quiz.explanation}
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}
      {subTab === 'references' && (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Fotógrafos e obras</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {Object.values(REFERENCE_STUDIES).map((study) => (
              <Pressable
                key={study.id}
                onPress={() => showStudy(study)}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedStudyId === study.id }}
                style={[styles.chip, selectedStudyId === study.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedStudyId === study.id && styles.chipTextActive]}>
                  {study.author}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={styles.referenceCard}>
            <Image
              source={STUDY_IMAGES[selectedStudy.id]}
              accessible
              accessibilityLabel={selectedStudy.illustrationAlt}
              resizeMode="contain"
              style={styles.studyImage}
            />
            <View style={styles.referenceContent}>
              <Text style={styles.cardMeta}>Ilustração didática gerada · Obtura</Text>
              <Text style={styles.eyebrow}>{selectedStudy.author}</Text>
              <Text accessibilityRole="header" style={styles.studyTitle}>{selectedStudy.title}</Text>
              <Text style={styles.tipLine}>{selectedStudy.technique}</Text>
              <Text style={styles.bodyText}>{selectedStudy.observation}</Text>
              <Pressable
                accessibilityRole="link"
                onPress={() => void openStudySource(selectedStudy.work)}
                style={styles.sourceLink}
              >
                <Text style={styles.ghostBtnText}>{selectedStudy.work.title}</Text>
                <Text style={styles.cardMeta}>Ver imagens no acervo · {selectedStudy.work.institution}</Text>
              </Pressable>

              <View style={styles.actionBox}>
                <Text style={styles.actionBoxLabel}>EXPERIMENTE</Text>
                <Text style={styles.bodyText}>{selectedStudy.exercise}</Text>
                <Text style={styles.bodyText}>{selectedStudy.review}</Text>
              </View>
              {studySpot && (
                <Pressable
                  accessibilityRole="button"
                  style={styles.sourceLink}
                  onPress={() => {
                    setSpotRegion(studySpot.region);
                    setSpotZone(studySpot.zone);
                    setBikeOnly(false);
                    setSpotQuery(studySpot.name);
                    setVisibleSpotLimit(24);
                    setSubTab('atlas');
                    scrollRef.current?.scrollTo({ y: 0, animated: false });
                  }}
                >
                  <Text style={styles.ghostBtnText}>{studySpot.name}</Text>
                  <Text style={styles.cardMeta}>Encontrar local para praticar no Atlas</Text>
                </Pressable>
              )}

              <Text accessibilityRole="header" style={styles.sectionTitle}>Bibliografia</Text>
              <Text style={styles.bodyText}>{selectedStudy.reading.note}</Text>
              <Pressable
                accessibilityRole="link"
                onPress={() => void openStudySource(selectedStudy.reading)}
                style={styles.sourceLink}
              >
                <Text style={styles.ghostBtnText}>{selectedStudy.reading.title}</Text>
                <Text style={styles.cardMeta}>{selectedStudy.reading.institution}</Text>
              </Pressable>
              {failedLink && (
                <Text accessibilityRole="alert" style={styles.tipLine}>
                  Não foi possível abrir o link de {failedLink}. Tente novamente.
                </Text>
              )}
            </View>
          </View>
        </View>
      )}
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
    paddingBottom: 36,
    gap: 14,
  },
  heroCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderBrass,
    padding: 14,
    gap: 10,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rankBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1.5,
    borderColor: COLORS.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    color: COLORS.amber,
    fontSize: 15,
    fontWeight: '900',
    ...TABULAR_NUMS,
  },
  eyebrow: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    ...TABULAR_NUMS,
  },
  heroTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  heroSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  xpPill: {
    alignItems: 'flex-end',
  },
  xpValue: {
    color: COLORS.amber,
    fontSize: 14,
    fontWeight: '900',
    ...TABULAR_NUMS,
  },
  xpMastery: {
    color: COLORS.textSecondary,
    fontSize: 10,
    ...TABULAR_NUMS,
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: '#0A0B0E',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.amber,
    borderRadius: 4,
  },
  progressMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 4,
  },
  metaText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    ...TABULAR_NUMS,
  },
  metaAmber: {
    color: COLORS.amber,
    fontSize: 10,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  skillsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  skillItem: {
    width: '47%',
    gap: 3,
  },
  skillTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  skillLabel: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    flex: 1,
  },
  skillPct: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  skillTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.machined,
    overflow: 'hidden',
  },
  skillFill: {
    height: '100%',
    backgroundColor: COLORS.cyan,
  },
  nextCard: {
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nextEyebrow: {
    color: COLORS.emerald,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    ...TABULAR_NUMS,
  },
  nextTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  nextConcept: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  nextActions: {
    gap: 6,
  },
  subTabsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  subTab: {
    flex: 1,
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    minHeight: 44,
    paddingHorizontal: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subTabActive: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amber,
  },
  subTabText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
  },
  subTabTextActive: {
    color: COLORS.amber,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
  },
  referenceCard: {
    backgroundColor: COLORS.chassis,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  studyImage: {
    width: '100%',
    height: 250,
    backgroundColor: COLORS.obsidian,
  },
  referenceContent: {
    padding: 14,
    gap: 10,
  },
  studyTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  sourceLink: {
    minHeight: 44,
    justifyContent: 'center',
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 3,
  },
  chipRow: {
    gap: 6,
  },
  chip: {
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: COLORS.amber,
    borderColor: COLORS.amber,
  },
  chipText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  chipTextActive: {
    color: COLORS.textInverse,
    fontWeight: '800',
  },
  durationRow: {
    flexDirection: 'row',
    gap: 6,
  },
  miniPill: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  miniPillActive: {
    backgroundColor: COLORS.cyanSoft,
    borderColor: COLORS.cyan,
  },
  miniPillText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  miniPillTextActive: {
    color: COLORS.cyan,
  },
  listStack: {
    gap: 9,
  },
  card: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 12,
    gap: 8,
  },
  cardDone: {
    borderColor: 'rgba(34, 197, 94, 0.36)',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleDone: {
    backgroundColor: COLORS.emerald,
    borderColor: COLORS.emerald,
  },
  checkMark: {
    color: COLORS.textInverse,
    fontSize: 12,
    fontWeight: '900',
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  cardMeta: {
    color: COLORS.textMuted,
    fontSize: 10,
    marginTop: 1,
    ...TABULAR_NUMS,
  },
  chevron: {
    color: COLORS.textMuted,
    fontSize: 10,
  },
  cardBody: {
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  bodyText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  actionBox: {
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 9,
    gap: 3,
  },
  actionBoxLabel: {
    color: COLORS.cyan,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  tipLine: {
    color: COLORS.amber,
    fontSize: 11,
    lineHeight: 15,
  },
  cardBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  amberBtn: {
    backgroundColor: COLORS.amber,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
    alignItems: 'center',
  },
  amberBtnText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '800',
  },
  ghostBtn: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: 'center',
  },
  ghostBtnText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  emeraldOutlineBtn: {
    borderColor: COLORS.emerald,
    backgroundColor: COLORS.emeraldSoft,
  },
  emeraldText: {
    color: COLORS.emerald,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: 2,
  },
  amberBadge: {
    color: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  cyanBadge: {
    color: COLORS.cyan,
    backgroundColor: COLORS.cyanSoft,
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  emeraldBadge: {
    color: COLORS.emerald,
    backgroundColor: COLORS.emeraldSoft,
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  mutedBadge: {
    color: COLORS.textSecondary,
    backgroundColor: COLORS.machined,
    fontSize: 9,
    fontWeight: '700',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    ...TABULAR_NUMS,
  },
  portfolioCard: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 12,
    gap: 8,
  },
  portfolioTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  zoneProgressRow: {
    gap: 6,
  },
  zonePill: {
    backgroundColor: '#0B0D11',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 112,
  },
  zonePillActive: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
  },
  zoneName: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
  zoneNameActive: {
    color: COLORS.amber,
  },
  zoneCount: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 11,
    paddingVertical: 8,
    color: COLORS.textPrimary,
    fontSize: 12,
  },
  bikeBtn: {
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  bikeBtnActive: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: COLORS.emerald,
  },
  bikeBtnText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  bikeBtnTextActive: {
    color: COLORS.emerald,
  },
  loadMoreBtn: {
    backgroundColor: COLORS.machined,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingVertical: 10,
    alignItems: 'center',
  },
  loadMoreText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  calcLensRow: {
    flexDirection: 'row',
    gap: 8,
  },
  calcLensBtn: {
    flex: 1,
    backgroundColor: '#0B0D11',
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    padding: 9,
    alignItems: 'center',
  },
  calcLensBtnActive: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
  },
  calcLensTitle: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  calcLensTitleActive: {
    color: COLORS.amber,
  },
  calcLensSub: {
    color: COLORS.textMuted,
    fontSize: 10,
    ...TABULAR_NUMS,
  },
  dofVisualBox: {
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
    gap: 8,
  },
  dofReadoutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dofKey: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
  },
  dofBigVal: {
    color: COLORS.amber,
    fontSize: 18,
    fontWeight: '900',
    ...TABULAR_NUMS,
  },
  dofBigValCyan: {
    color: COLORS.cyan,
    fontSize: 18,
    fontWeight: '900',
    ...TABULAR_NUMS,
  },
  dofBarTrack: {
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.machined,
    position: 'relative',
    overflow: 'hidden',
  },
  dofBarSharp: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: COLORS.emerald,
    borderRadius: 6,
  },
  dofAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dofAxisText: {
    color: COLORS.textMuted,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
  quizBox: {
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 6,
  },
  quizLabel: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  quizQ: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  quizOpt: {
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  quizOptRight: {
    borderColor: COLORS.emerald,
    backgroundColor: COLORS.emeraldSoft,
  },
  quizOptWrong: {
    borderColor: COLORS.crimson,
    backgroundColor: COLORS.crimsonSoft,
  },
  quizOptText: {
    color: COLORS.textPrimary,
    fontSize: 11,
  },
  quizExplain: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
});
