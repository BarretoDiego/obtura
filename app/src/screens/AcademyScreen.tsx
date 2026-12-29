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
import { CollapsibleCard } from '../components/CollapsibleCard';
import { SpotGuidePanel } from '../components/SpotGuidePanel';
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
  computePortfolioSpotProgress,
  filterPhotoSpots,
  getPhotoSpotById,
  type SpotRegion,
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

type AcademyTab = 'learn' | 'explore' | 'study';
type LearnMode = 'micro' | 'missions' | 'lessons';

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
  em_casa: 'Em casa',
  rua_sp: 'Rua SP',
  bike: 'De bike',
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

const ACADEMY_TABS: { id: AcademyTab; label: string }[] = [
  { id: 'learn', label: 'Aprender' },
  { id: 'explore', label: 'Explorar' },
  { id: 'study', label: 'Estudar' },
];

const LEARN_MODES: { id: LearnMode; label: string }[] = [
  { id: 'micro', label: 'Micro aulas' },
  { id: 'missions', label: 'Missões' },
  { id: 'lessons', label: 'Módulos' },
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

  const [tab, setTab] = useState<AcademyTab>('learn');
  const [learnMode, setLearnMode] = useState<LearnMode>('micro');
  const scrollRef = useRef<ScrollView>(null);

  // Progress dashboard
  const [showProgressDetail, setShowProgressDetail] = useState(false);

  // Micro lessons
  const [selectedTrack, setSelectedTrack] = useState<number>(1);
  const [expandedMicroId, setExpandedMicroId] = useState<string | null>(null);

  // Quick missions
  const [missionContext, setMissionContext] = useState<QuickMissionContext | 'all'>('all');
  const [missionDuration, setMissionDuration] = useState<5 | 10 | 15 | 'all'>('all');
  const [expandedMissionId, setExpandedMissionId] = useState<string | null>(null);

  // Deep lessons
  const [selectedModuleId, setSelectedModuleId] = useState<string>(CURRICULUM_MODULES[0].id);
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  // Atlas
  const [spotRegion, setSpotRegion] = useState<SpotRegion | 'all'>('all');
  const [bikeOnly, setBikeOnly] = useState(false);
  const [spotQuery, setSpotQuery] = useState('');
  const [visibleSpotLimit, setVisibleSpotLimit] = useState(24);
  const [expandedSpotId, setExpandedSpotId] = useState<string | null>(null);

  // References & optical lab
  const [selectedStudyId, setSelectedStudyId] = useState<ReferenceStudyId>('cartier-bresson');
  const [showStudyExercise, setShowStudyExercise] = useState(false);
  const [failedLink, setFailedLink] = useState<string | null>(null);
  const [showOpticalLab, setShowOpticalLab] = useState(false);
  const [calcLens, setCalcLens] = useState<LensId>('wide');
  const [calcFocusM, setCalcFocusM] = useState<number>(2.5);

  const selectedStudy = REFERENCE_STUDIES[selectedStudyId];
  const studySpot = getPhotoSpotById(selectedStudy.atlasSpotId);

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
        bikeOnly,
        query: spotQuery,
      }),
    [spotRegion, bikeOnly, spotQuery],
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

  const selectTab = (next: AcademyTab) => {
    setTab(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const showStudy = (study: ReferenceStudy) => {
    setFailedLink(null);
    setSelectedStudyId(study.id);
    setShowStudyExercise(false);
    selectTab('study');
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
      style={styles.textBtn}
    >
      <Text style={styles.textBtnLabel}>Estudo visual · {study.author}</Text>
    </Pressable>
  );

  return (
    <ScrollView ref={scrollRef} style={styles.root} contentContainerStyle={styles.content}>
      {/* Compact progress summary, only on the learning home */}
      {tab === 'learn' && (
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.rankBadge}>
              <Text style={styles.rankBadgeText}>{progress.currentRank.badge}</Text>
            </View>
            <View style={styles.heroText}>
              <Text style={styles.heroTitle}>{progress.currentRank.title}</Text>
              <Text style={styles.heroSub} numberOfLines={2}>
                {progress.currentRank.subtitle}
              </Text>
            </View>
            <View style={styles.xpPill}>
              <Text style={styles.xpValue}>{progress.totalXp + spotProgress.totalSpotXp} XP</Text>
              <Text style={styles.xpMastery}>{progress.overallMasteryPct}%</Text>
            </View>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress.rankProgressPct}%` }]} />
          </View>

          {nextMicro && (
            <View style={styles.nextCard}>
              <View style={styles.nextTop}>
                <Text style={styles.nextEyebrow}>
                  PRÓXIMA AULA · {nextMicro.durationMin} min · +{nextMicro.xp} XP
                </Text>
                <Text style={styles.nextTitle} numberOfLines={2}>
                  {nextMicro.title}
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

          <Pressable
            onPress={() => setShowProgressDetail((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showProgressDetail }}
            style={styles.disclosureRow}
          >
            <Text style={styles.disclosureText}>
              {showProgressDetail ? 'Ocultar progresso' : 'Ver progresso e habilidades'}
            </Text>
            <Text style={styles.disclosureChevron}>{showProgressDetail ? '−' : '+'}</Text>
          </Pressable>

          {showProgressDetail && (
            <View style={styles.progressDetail}>
              <Text style={styles.metaText}>
                {progress.completedMicroCount}/{progress.totalMicroCount} micro-aulas ·{' '}
                {progress.completedQuickCount}/{progress.totalQuickCount} missões ·{' '}
                {spotProgress.totalCompleted}/{spotProgress.totalSpots} locais
              </Text>
              {progress.nextRank && (
                <Text style={styles.metaAmber}>
                  Faltam {progress.xpToNextRank} XP para {progress.nextRank.badge}
                </Text>
              )}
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
            </View>
          )}
        </View>
      )}

      <View style={styles.primaryTabs} accessibilityRole="tablist">
        {ACADEMY_TABS.map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => selectTab(item.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.primaryTab, active && styles.primaryTabActive]}
            >
              <Text style={[styles.primaryTabText, active && styles.primaryTabTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* APRENDER: micro aulas, missões e módulos */}
      {tab === 'learn' && (
        <View style={styles.section}>
          <View style={styles.segmentRow}>
            {LEARN_MODES.map((mode) => {
              const active = learnMode === mode.id;
              return (
                <Pressable
                  key={mode.id}
                  onPress={() => setLearnMode(mode.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.segment, active && styles.segmentActive]}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {mode.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {learnMode === 'micro' && (
            <>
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

              <Text style={styles.listHint}>
                {trackMicroLessons.filter((ml) => academy.completedMicroLessonIds.includes(ml.id)).length}
                /{trackMicroLessons.length} concluídas nesta trilha
              </Text>

              <View style={styles.listStack}>
                {trackMicroLessons.map((ml) => {
                  const done = academy.completedMicroLessonIds.includes(ml.id);
                  const expanded = expandedMicroId === ml.id;
                  return (
                    <View key={ml.id} style={[styles.card, done && styles.cardDone]}>
                      <Pressable
                        onPress={() => setExpandedMicroId(expanded ? null : ml.id)}
                        style={styles.cardHeaderRow}
                        accessibilityRole="button"
                        accessibilityState={{ expanded }}
                      >
                        <Pressable
                          onPress={() => toggleMicroLessonComplete(ml.id)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: done }}
                          accessibilityLabel={done ? 'Marcar como não concluída' : 'Concluir aula'}
                          hitSlop={10}
                          style={[styles.checkCircle, done && styles.checkCircleDone]}
                        >
                          <Text style={styles.checkMark}>{done ? '✓' : ''}</Text>
                        </Pressable>
                        <View style={styles.cardHeaderText}>
                          <Text style={styles.cardTitle}>
                            {ml.order}. {ml.title}
                          </Text>
                          <Text style={styles.cardMeta}>
                            {ml.durationMin} min · +{ml.xp} XP
                          </Text>
                        </View>
                        <Text style={styles.chevron}>{expanded ? '−' : '+'}</Text>
                      </Pressable>

                      {expanded && (
                        <View style={styles.cardBody}>
                          <Text style={styles.bodyText}>{ml.concept}</Text>
                          <View style={styles.actionBox}>
                            <Text style={styles.actionBoxLabel}>NO GALAXY S24</Text>
                            <Text style={styles.bodyText}>{ml.actionTask}</Text>
                          </View>
                          <Text style={styles.tipLine}>Dica: {ml.quickTip}</Text>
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
                                {done ? 'Concluída ✓' : 'Concluir'}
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
            </>
          )}

          {learnMode === 'missions' && (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {(['all', 'em_casa', 'rua_sp', 'bike', 'noite_sp', 'trilha', 'praia'] as const).map(
                  (ctx) => (
                    <Pressable
                      key={ctx}
                      onPress={() => {
                        setMissionContext(ctx);
                        setExpandedMissionId(null);
                      }}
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

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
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
              </ScrollView>

              <View style={styles.listStack}>
                {filteredMissions.map((qm) => {
                  const done = academy.completedQuickMissionIds.includes(qm.id);
                  const expanded = expandedMissionId === qm.id;
                  return (
                    <View key={qm.id} style={[styles.card, done && styles.cardDone]}>
                      <Pressable
                        onPress={() => setExpandedMissionId(expanded ? null : qm.id)}
                        style={styles.cardHeaderRow}
                        accessibilityRole="button"
                        accessibilityState={{ expanded }}
                      >
                        <View style={styles.cardHeaderText}>
                          <Text style={styles.cardTitle}>
                            {done ? '✓ ' : ''}
                            {qm.title}
                          </Text>
                          <Text style={styles.cardMeta}>
                            {CONTEXT_LABELS[qm.context]} · {qm.durationMin} min · +{qm.xp} XP
                          </Text>
                        </View>
                        <Text style={styles.chevron}>{expanded ? '−' : '+'}</Text>
                      </Pressable>
                      {expanded && (
                        <View style={styles.cardBody}>
                          <Text style={styles.bodyText}>{qm.objective}</Text>
                          <Text style={styles.tipLine}>Critério: {qm.successCriteria}</Text>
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
                                {done ? 'Concluída ✓' : 'Concluir'}
                              </Text>
                            </Pressable>
                            {studyButton(referenceForMission(qm))}
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </>
          )}

          {learnMode === 'lessons' && (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {CURRICULUM_MODULES.map((m) => (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      setSelectedModuleId(m.id);
                      setExpandedLessonId(null);
                    }}
                    style={[styles.chip, selectedModuleId === m.id && styles.chipActive]}
                  >
                    <Text
                      style={[styles.chipText, selectedModuleId === m.id && styles.chipTextActive]}
                    >
                      M{m.order} · {m.title.split('&')[0].trim()}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={styles.listHint}>{LESSONS.length} aulas aprofundadas com quiz</Text>

              <View style={styles.listStack}>
                {moduleLessons.map((lesson) => {
                  const done = academy.completedDeepLessonIds.includes(lesson.id);
                  const picked = quizAnswers[lesson.id];
                  const answered = picked !== undefined;
                  const isCorrect = picked === lesson.quiz.correctIndex;
                  const study = referenceForLesson(lesson);
                  const expanded = expandedLessonId === lesson.id;

                  return (
                    <View key={lesson.id} style={[styles.card, done && styles.cardDone]}>
                      <Pressable
                        onPress={() => setExpandedLessonId(expanded ? null : lesson.id)}
                        style={styles.cardHeaderRow}
                        accessibilityRole="button"
                        accessibilityState={{ expanded }}
                      >
                        <View style={styles.cardHeaderText}>
                          <Text style={styles.cardTitle}>
                            {done ? '✓ ' : ''}
                            {lesson.title}
                          </Text>
                          <Text style={styles.cardMeta}>
                            {lesson.level} · {lesson.durationMin} min
                          </Text>
                        </View>
                        <Text style={styles.chevron}>{expanded ? '−' : '+'}</Text>
                      </Pressable>

                      {expanded && (
                        <View style={styles.cardBody}>
                          <Text style={styles.bodyText}>{lesson.summary}</Text>
                          <View style={styles.actionBox}>
                            <Text style={styles.actionBoxLabel}>DICA S24</Text>
                            <Text style={styles.bodyText}>{lesson.s24Tip}</Text>
                          </View>
                          <View style={styles.actionBox}>
                            <Text style={styles.actionBoxLabel}>EXERCÍCIO EM CAMPO</Text>
                            <Text style={styles.bodyText}>{lesson.practiceExercise}</Text>
                          </View>

                          <View style={styles.cardBtns}>
                            <Pressable
                              onPress={() => toggleDeepLessonComplete(lesson.id)}
                              style={[styles.ghostBtn, done && styles.emeraldOutlineBtn]}
                            >
                              <Text style={[styles.ghostBtnText, done && styles.emeraldText]}>
                                {done ? 'Lida ✓' : 'Marcar como lida'}
                              </Text>
                            </Pressable>
                            {study && studyButton(study)}
                          </View>

                          <View style={styles.quizBox}>
                            <Text style={styles.quizLabel}>QUIZ</Text>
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
                                {isCorrect ? 'Correto. ' : 'Quase. '}
                                {lesson.quiz.explanation}
                              </Text>
                            )}
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </>
          )}
        </View>
      )}

      {/* EXPLORAR: atlas fotográfico */}
      {tab === 'explore' && (
        <View style={styles.section}>
          <View style={styles.portfolioCard}>
            <View style={styles.portfolioTop}>
              <Text style={styles.cardTitle}>Atlas fotográfico</Text>
              <Text style={styles.xpValue}>
                {spotProgress.totalCompleted}/{spotProgress.totalSpots} no portfólio
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[styles.progressFill, { width: `${spotProgress.overallPct}%` }]}
              />
            </View>
          </View>

          <View style={styles.searchRow}>
            <TextInput
              value={spotQuery}
              onChangeText={(txt) => {
                setSpotQuery(txt);
                setVisibleSpotLimit(24);
              }}
              placeholder="Buscar local, bairro ou destino"
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
            />
            <Pressable
              onPress={() => {
                setBikeOnly((v) => !v);
                setVisibleSpotLimit(24);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: bikeOnly }}
              style={[styles.bikeBtn, bikeOnly && styles.bikeBtnActive]}
            >
              <Text style={[styles.bikeBtnText, bikeOnly && styles.bikeBtnTextActive]}>
                Bike
              </Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {REGION_OPTIONS.map((reg) => (
              <Pressable
                key={reg.id}
                onPress={() => {
                  setSpotRegion(reg.id);
                  setVisibleSpotLimit(24);
                  setExpandedSpotId(null);
                }}
                style={[styles.chip, spotRegion === reg.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, spotRegion === reg.id && styles.chipTextActive]}>
                  {reg.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <Text style={styles.listHint}>
            {filteredSpots.length} {filteredSpots.length === 1 ? 'local' : 'locais'}
            {spotQuery.trim() ? ` para “${spotQuery.trim()}”` : ''}
          </Text>

          <View style={styles.listStack}>
            {filteredSpots.slice(0, visibleSpotLimit).map((spot) => {
              const visited = academy.visitedSpotIds.includes(spot.id);
              const expanded = expandedSpotId === spot.id;
              const lensLabel =
                spot.recommendedLens === 'wide'
                  ? '24mm'
                  : spot.recommendedLens === 'tele3x'
                    ? '69mm'
                    : '13mm';
              return (
                <View key={spot.id} style={[styles.card, visited && styles.cardDone]}>
                  <Pressable
                    onPress={() => setExpandedSpotId(expanded ? null : spot.id)}
                    style={styles.cardHeaderRow}
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                  >
                    <View style={styles.cardHeaderText}>
                      <Text style={styles.cardTitle}>
                        {visited ? '✓ ' : ''}
                        {spot.name}
                      </Text>
                      <Text style={styles.cardMeta} numberOfLines={1}>
                        {spot.neighborhood} · {spot.bestTimes.slice(0, 2).join(' · ')}
                      </Text>
                    </View>
                    <Text style={styles.chevron}>{expanded ? '−' : '+'}</Text>
                  </Pressable>

                  {expanded && (
                    <View style={styles.cardBody}>
                      <SpotGuidePanel spot={spot} />
                      <Text style={styles.cardMeta}>
                        {lensLabel} · {spot.recommendedRecipeId}
                        {spot.bikeAccess !== 'viagem'
                          ? ` · ${spot.bikeAccess === 'ciclovia' ? 'Ciclovia' : 'Pedalável'}`
                          : ''}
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
                            {visited ? 'No Portfólio ✓' : 'Marcar Visitado'}
                          </Text>
                        </Pressable>
                        {studyButton(referenceForScene(spot.sceneId))}
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>

          {filteredSpots.length > visibleSpotLimit && (
            <Pressable
              onPress={() => setVisibleSpotLimit((n) => n + 24)}
              style={styles.loadMoreBtn}
            >
              <Text style={styles.loadMoreText}>Mostrar mais 24</Text>
            </Pressable>
          )}
        </View>
      )}

      {/* ESTUDAR: mestres, bibliografia e calculadora ótica */}
      {tab === 'study' && (
        <View style={styles.section}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {Object.values(REFERENCE_STUDIES).map((study) => (
              <Pressable
                key={study.id}
                onPress={() => {
                  setFailedLink(null);
                  setSelectedStudyId(study.id);
                  setShowStudyExercise(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedStudyId === study.id }}
                style={[styles.chip, selectedStudyId === study.id && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, selectedStudyId === study.id && styles.chipTextActive]}
                >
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
              <Text style={styles.studyAuthor}>{selectedStudy.author}</Text>
              <Text accessibilityRole="header" style={styles.studyTitle}>
                {selectedStudy.title}
              </Text>
              <Text style={styles.studyTechnique}>{selectedStudy.technique}</Text>
              <Text style={styles.bodyText}>{selectedStudy.observation}</Text>

              <Pressable
                accessibilityRole="link"
                onPress={() => void openStudySource(selectedStudy.work)}
                style={styles.sourceLink}
              >
                <Text style={styles.sourceTitle}>{selectedStudy.work.title}</Text>
                <Text style={styles.cardMeta}>{selectedStudy.work.institution}</Text>
              </Pressable>

              <Pressable
                onPress={() => setShowStudyExercise((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showStudyExercise }}
                style={styles.disclosureRow}
              >
                <Text style={styles.disclosureText}>
                  {showStudyExercise ? 'Ocultar exercício' : 'Exercício prático'}
                </Text>
                <Text style={styles.disclosureChevron}>{showStudyExercise ? '−' : '+'}</Text>
              </Pressable>

              {showStudyExercise && (
                <View style={styles.exerciseBox}>
                  <Text style={styles.bodyText}>{selectedStudy.exercise}</Text>
                  <Text style={styles.tipLine}>{selectedStudy.review}</Text>
                  {studySpot && (
                    <Pressable
                      accessibilityRole="button"
                      style={styles.sourceLink}
                      onPress={() => {
                        setSpotRegion(studySpot.region);
                        setBikeOnly(false);
                        setSpotQuery(studySpot.name);
                        setVisibleSpotLimit(24);
                        setExpandedSpotId(studySpot.id);
                        selectTab('explore');
                      }}
                    >
                      <Text style={styles.sourceTitle}>{studySpot.name}</Text>
                      <Text style={styles.cardMeta}>Abrir local no Atlas</Text>
                    </Pressable>
                  )}
                </View>
              )}

              <View style={styles.biblioBlock}>
                <Text style={styles.biblioLabel}>BIBLIOGRAFIA</Text>
                <Text style={styles.bodyText}>{selectedStudy.reading.note}</Text>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => void openStudySource(selectedStudy.reading)}
                  style={styles.sourceLink}
                >
                  <Text style={styles.sourceTitle}>{selectedStudy.reading.title}</Text>
                  <Text style={styles.cardMeta}>{selectedStudy.reading.institution}</Text>
                </Pressable>
              </View>
              {failedLink && (
                <Text accessibilityRole="alert" style={styles.tipLine}>
                  Não foi possível abrir o link de {failedLink}. Tente novamente.
                </Text>
              )}
            </View>
          </View>

          <CollapsibleCard
            title="Calculadora de foco (S24)"
            summary={`${S24_LENS_SPECS[calcLens].equiv35mm}mm · ${calcFocusM.toFixed(1)} m · faixa nítida ${calcDof.label}`}
            open={showOpticalLab}
            onOpenChange={setShowOpticalLab}
          >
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

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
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

            <View style={styles.dofVisualBox}>
              <View style={styles.dofReadoutRow}>
                <View>
                  <Text style={styles.dofKey}>FAIXA NÍTIDA</Text>
                  <Text style={styles.dofBigVal}>{calcDof.label}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.dofKey}>HIPERFOCAL</Text>
                  <Text style={styles.dofBigValCyan}>
                    {calcDof.hyperfocalMeters.toFixed(2)} m
                  </Text>
                </View>
              </View>

              <View style={styles.dofBarTrack}>
                <View
                  style={[
                    styles.dofBarSharp,
                    {
                      left: `${Math.min(75, Math.round((calcDof.nearMeters / 12) * 100))}%`,
                      right:
                        calcDof.farMeters === null
                          ? 0
                          : `${Math.max(5, 100 - Math.round((calcDof.farMeters / 12) * 100))}%`,
                    },
                  ]}
                />
              </View>
              <View style={styles.dofAxisRow}>
                <Text style={styles.dofAxisText}>0m</Text>
                <Text style={styles.dofAxisText}>2,5m</Text>
                <Text style={styles.dofAxisText}>6m</Text>
                <Text style={styles.dofAxisText}>∞</Text>
              </View>

              <Pressable
                onPress={() =>
                  launchPracticeInViewfinder({
                    patch: { lensId: calcLens, focusDistanceMeters: calcFocusM },
                    label: `Snap ${S24_LENS_SPECS[calcLens].equiv35mm}mm em ${calcFocusM}m`,
                  })
                }
                style={[styles.amberBtn, { alignSelf: 'flex-start' }]}
              >
                <Text style={styles.amberBtnText}>Aplicar no Visor</Text>
              </Pressable>
            </View>
          </CollapsibleCard>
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
    borderColor: COLORS.borderHairline,
    padding: 14,
    gap: 12,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  rankBadge: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1,
    borderColor: COLORS.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    color: COLORS.amber,
    fontSize: 14,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  heroText: {
    flex: 1,
    gap: 2,
  },
  heroTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  heroSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
  xpPill: {
    alignItems: 'flex-end',
  },
  xpValue: {
    color: COLORS.amber,
    fontSize: 13,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  xpMastery: {
    color: COLORS.textSecondary,
    fontSize: 11,
    ...TABULAR_NUMS,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.machined,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.amber,
    borderRadius: 3,
  },
  nextCard: {
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 12,
    gap: 10,
  },
  nextTop: {
    gap: 4,
  },
  nextEyebrow: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    ...TABULAR_NUMS,
  },
  nextTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  nextActions: {
    flexDirection: 'row',
    gap: 8,
  },
  disclosureRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  disclosureText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  disclosureChevron: {
    color: COLORS.textSecondary,
    fontSize: 17,
    fontWeight: '300',
  },
  progressDetail: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 10,
  },
  metaText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    ...TABULAR_NUMS,
  },
  metaAmber: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  skillsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  skillItem: {
    width: '47%',
    gap: 4,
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
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  skillTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.machined,
    overflow: 'hidden',
  },
  skillFill: {
    height: '100%',
    backgroundColor: COLORS.textSecondary,
  },
  primaryTabs: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.md,
    padding: 3,
  },
  primaryTab: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryTabActive: {
    backgroundColor: COLORS.elevated,
  },
  primaryTabText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  primaryTabTextActive: {
    color: COLORS.textPrimary,
  },
  section: {
    gap: 12,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 6,
  },
  segment: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.chassis,
    paddingHorizontal: 4,
  },
  segmentActive: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
  },
  segmentText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  segmentTextActive: {
    color: COLORS.amber,
  },
  chipRow: {
    gap: 6,
  },
  chip: {
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 36,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: COLORS.amber,
    borderColor: COLORS.amber,
  },
  chipText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  chipTextActive: {
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  miniPill: {
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  miniPillActive: {
    backgroundColor: COLORS.elevated,
    borderColor: COLORS.borderStrong,
  },
  miniPillText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    ...TABULAR_NUMS,
  },
  miniPillTextActive: {
    color: COLORS.textPrimary,
  },
  listHint: {
    color: COLORS.textMuted,
    fontSize: 11,
    ...TABULAR_NUMS,
  },
  listStack: {
    gap: 8,
  },
  card: {
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 8,
  },
  cardDone: {
    borderColor: 'rgba(34, 197, 94, 0.3)',
  },
  cardHeaderRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardHeaderText: {
    flex: 1,
    gap: 2,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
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
    ...TABULAR_NUMS,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  cardMeta: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 15,
    ...TABULAR_NUMS,
  },
  chevron: {
    color: COLORS.textMuted,
    fontSize: 20,
    fontWeight: '300',
    width: 22,
    textAlign: 'center',
  },
  cardBody: {
    gap: 9,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  bodyText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  actionBox: {
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 4,
  },
  actionBoxLabel: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    ...TABULAR_NUMS,
  },
  tipLine: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  cardBtns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  amberBtn: {
    backgroundColor: COLORS.amber,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    minHeight: 36,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amberBtnText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '700',
  },
  ghostBtn: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    minHeight: 36,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBtnText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  textBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  textBtnLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  emeraldOutlineBtn: {
    borderColor: 'rgba(34, 197, 94, 0.4)',
    backgroundColor: COLORS.emeraldSoft,
  },
  emeraldText: {
    color: COLORS.emerald,
  },
  portfolioCard: {
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.md,
    padding: 12,
    gap: 9,
  },
  portfolioTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    color: COLORS.textPrimary,
    fontSize: 12,
  },
  bikeBtn: {
    minHeight: 42,
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  bikeBtnActive: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amber,
  },
  bikeBtnText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  bikeBtnTextActive: {
    color: COLORS.amber,
  },
  loadMoreBtn: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    paddingVertical: 11,
    alignItems: 'center',
  },
  loadMoreText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  referenceCard: {
    backgroundColor: COLORS.chassis,
    borderColor: COLORS.borderHairline,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  studyImage: {
    width: '100%',
    height: 230,
    backgroundColor: COLORS.obsidian,
  },
  referenceContent: {
    padding: 14,
    gap: 10,
  },
  studyAuthor: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '700',
  },
  studyTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 26,
  },
  studyTechnique: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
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
  sourceTitle: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  exerciseBox: {
    gap: 9,
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
  },
  biblioBlock: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 11,
  },
  biblioLabel: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    ...TABULAR_NUMS,
  },
  calcLensRow: {
    flexDirection: 'row',
    gap: 8,
  },
  calcLensBtn: {
    flex: 1,
    backgroundColor: COLORS.obsidian,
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
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  calcLensTitleActive: {
    color: COLORS.amber,
  },
  calcLensSub: {
    color: COLORS.textMuted,
    fontSize: 10,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  dofVisualBox: {
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
    gap: 9,
  },
  dofReadoutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dofKey: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
    ...TABULAR_NUMS,
  },
  dofBigVal: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  dofBigValCyan: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  dofBarTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.machined,
    position: 'relative',
    overflow: 'hidden',
  },
  dofBarSharp: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: COLORS.emerald,
    borderRadius: 4,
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
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
    gap: 7,
  },
  quizLabel: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    ...TABULAR_NUMS,
  },
  quizQ: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  quizOpt: {
    backgroundColor: COLORS.chassis,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.xs,
    paddingHorizontal: 10,
    paddingVertical: 9,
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
    fontSize: 12,
  },
  quizExplain: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
});
