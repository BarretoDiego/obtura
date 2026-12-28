import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CAMERA_PRESETS,
  COLOR_LUTS,
  DEFAULT_CAMERA_SETTINGS,
  S24_LENS_SPECS,
  VIEWFINDER_SCENES,
  buildCssFilterString,
  computeHyperfocalRange,
  formatShutterSpeed,
  getLutById,
  getPresetById,
  getSceneById,
  type CaptureResultItem,
  type LiveTelemetry,
  type ManualCameraSettings,
} from '../camera/presets.ts';
import {
  CURRICULUM_MODULES,
  LESSONS,
  getCurriculumProgress,
  getLessonById,
  getLessonsForModule,
  getModuleById,
} from './curriculum.ts';
import { FIELD_MISSIONS, filterMissions, getMissionById } from './missions.ts';
import {
  analyzeColorHarmony,
  evaluateLiveCoach,
  evaluateShotCritique,
  getSafeHandheldShutterSec,
} from './coach.ts';
import {
  ALL_SKILLS,
  DEEP_LESSON_XP,
  FIELD_MISSION_XP,
  MICRO_LESSONS,
  PROGRESSION_RANKS,
  QUICK_MISSIONS,
  computeAcademyProgress,
  filterQuickMissions,
  getMicroLessonById,
  getMicroLessonsByTrack,
  getQuickMissionById,
} from './microLessons.ts';
import {
  PHOTO_SPOTS,
  SPOT_ZONES,
  VALID_SPOT_RECIPE_IDS,
  computePortfolioSpotProgress,
  filterPhotoSpots,
  getPhotoSpotById,
} from './spotsAtlas.ts';
import {
  REFERENCE_STUDIES,
  referenceForLesson,
  referenceForMission,
  referenceForScene,
  referenceForSkill,
} from './referenceStudies.ts';

describe('Acervo didático da Academia', () => {
  it('leva cada aula e missão a um estudo visual do acervo, inclusive rua noturna', () => {
    for (const lesson of LESSONS) {
      assert.ok(referenceForLesson(lesson), lesson.id);
    }
    for (const lesson of MICRO_LESSONS) {
      assert.ok(referenceForSkill(lesson.skill), lesson.id);
    }
    for (const mission of QUICK_MISSIONS) {
      const study = referenceForMission(mission);
      assert.ok(study, mission.id);
      if (mission.context === 'noite_sp') {
        assert.equal(study.id, 'moriyama', mission.id);
      }
    }
    assert.equal(referenceForLesson(getLessonById('l08-harmonias-de-cor')!)?.id, 'saul-leiter');
    assert.equal(referenceForLesson(getLessonById('l16-raw-dng-12-16bit')!)?.id, 'ansel-adams');
  });

  it('leva a paisagem, a arquitetura e a rua do Atlas aos estudos correspondentes', () => {
    for (const spot of PHOTO_SPOTS) {
      assert.ok(referenceForScene(spot.sceneId), spot.id);
    }
    assert.equal(referenceForScene('serra-trilha').id, 'salgado');
    assert.equal(referenceForScene('minhocao-sunset').id, 'thomaz-farkas');
    assert.equal(referenceForScene('paulista-neon').id, 'saul-leiter');
  });

  it('encontra o local de prática no filtro real do Atlas e mantém obra e leitura em fontes separadas', () => {
    for (const [id, study] of Object.entries(REFERENCE_STUDIES)) {
      const spot = getPhotoSpotById(study.atlasSpotId);
      assert.ok(spot, id);
      const results = filterPhotoSpots({
        region: spot.region,
        zone: spot.zone,
        bikeOnly: false,
        query: spot.name,
      });
      assert.equal(results[0]?.id, spot.id, id);
      assert.equal(new URL(study.work.url).protocol, 'https:');
      assert.equal(new URL(study.reading.url).protocol, 'https:');
      assert.notEqual(study.reading.url, study.work.url);
    }
  });
});

function makeSettings(
  overrides: Partial<ManualCameraSettings> = {},
): ManualCameraSettings {
  return {
    ...DEFAULT_CAMERA_SETTINGS,
    ...overrides,
  };
}

function makeTelemetry(overrides: Partial<LiveTelemetry> = {}): LiveTelemetry {
  return {
    effectiveIso: 200,
    effectiveShutterSpeedSec: 1 / 250,
    effectiveApertureF: 1.8,
    clippedHighlightsPct: 0.5,
    crushedShadowsPct: 12,
    rollDeg: 0.4,
    ...overrides,
  };
}

describe('Obtura Camera Presets, Color LUTs & Viewfinder Scenes', () => {
  it('defines all 7 required color LUTs with valid recipes and 4 hex swatches', () => {
    assert.equal(COLOR_LUTS.length, 7);
    const expectedIds = [
      'natural',
      'sp-neon-night',
      'concreto-bw',
      'portra-warm',
      'velvia-trilha',
      'blue-hour-cinema',
      'flat-raw',
    ];
    assert.deepEqual(
      COLOR_LUTS.map((l) => l.id),
      expectedIds,
    );

    const hexPattern = /^#[0-9A-Fa-f]{6}$/;
    for (const lut of COLOR_LUTS) {
      assert.equal(lut.swatches.length, 4, `${lut.id} must have 4 swatches`);
      for (const hex of lut.swatches) {
        assert.match(hex, hexPattern, `${lut.id} swatch ${hex} must be valid hex`);
      }
      assert.ok(lut.teachingNote.length > 20, `${lut.id} must have a teaching note`);
      const css = buildCssFilterString(lut);
      assert.ok(css.includes('contrast(') && css.includes('saturate('));
    }

    assert.equal(getLutById('sp-neon-night').name, 'SP Neon 800T');
    assert.equal(getLutById('inexistente').id, 'natural');
  });

  it('defines all 6 one-tap pro presets pointing to valid LUTs and S24 lenses', () => {
    assert.equal(CAMERA_PRESETS.length, 6);
    const lutIds = new Set(COLOR_LUTS.map((l) => l.id));

    for (const preset of CAMERA_PRESETS) {
      assert.ok(preset.explanation.length > 20);
      if (preset.settings.lutId) {
        assert.ok(
          lutIds.has(preset.settings.lutId),
          `Preset ${preset.id} references unknown LUT ${preset.settings.lutId}`,
        );
      }
      if (preset.settings.lensId) {
        assert.ok(
          preset.settings.lensId in S24_LENS_SPECS,
          `Preset ${preset.id} references unknown lens ${preset.settings.lensId}`,
        );
      }
    }

    assert.ok(getPresetById('street-snap-day'));
    assert.ok(getPresetById('beach-long-exposure'));
  });

  it('defines all 5 interactive optical viewfinder scenes with expected metadata', () => {
    assert.equal(VIEWFINDER_SCENES.length, 5);
    const paulista = getSceneById('paulista-neon');
    assert.equal(paulista.baseEv100, 5.5);
    assert.equal(paulista.ambientKelvin, 3600);
    assert.equal(paulista.style, 'night');
    assert.equal(paulista.subjectDistanceMeters, 3.2);

    const praia = getSceneById('praia-entardecer');
    assert.equal(praia.baseEv100, 9.2);
    assert.equal(praia.ambientKelvin, 4300);
    assert.equal(praia.style, 'beach');

    const presetIds = new Set(CAMERA_PRESETS.map((p) => p.id));
    for (const scene of VIEWFINDER_SCENES) {
      assert.equal(scene.palette.length, 4);
      assert.ok(presetIds.has(scene.recommendedPresetId));
    }
  });

  it('computes accurate S24 24mm Snap Focus hyperfocal range and formats shutter speed', () => {
    const snap = computeHyperfocalRange('wide', 2.5);
    assert.ok(snap.nearMeters >= 1.0 && snap.nearMeters <= 1.5);
    assert.equal(snap.farMeters, null, '2.5m on S24 24mm reaches infinity');
    assert.ok(snap.label.includes('∞'));

    assert.equal(formatShutterSpeed(1 / 500), '1/500s');
    assert.equal(formatShutterSpeed(0.5), '0.5s');
    assert.equal(formatShutterSpeed(2), '2.0s');
  });
});

describe('Obtura Photography Learning Curriculum', () => {
  it('contains 6 progressive modules and 18 lessons (3 per module) with valid integrity', () => {
    assert.equal(CURRICULUM_MODULES.length, 6);
    assert.equal(LESSONS.length, 18);

    const lessonIdSet = new Set(LESSONS.map((l) => l.id));
    assert.equal(lessonIdSet.size, 18, 'Lesson IDs must be unique');

    const presetIdSet = new Set(CAMERA_PRESETS.map((p) => p.id));

    for (const mod of CURRICULUM_MODULES) {
      const modLessons = getLessonsForModule(mod.id);
      assert.equal(modLessons.length, 3, `Module ${mod.id} should have 3 lessons`);
      assert.deepEqual(
        modLessons.map((l) => l.id),
        mod.lessonIds,
      );
      assert.ok(getModuleById(mod.id));
    }

    for (const lesson of LESSONS) {
      assert.ok(getModuleById(lesson.moduleId), `Invalid moduleId in ${lesson.id}`);
      assert.ok(lesson.keyConcepts.length >= 3, `${lesson.id} needs >= 3 concepts`);
      assert.ok(lesson.s24Tip.length > 20, `${lesson.id} needs an S24 tip`);
      assert.ok(lesson.practiceExercise.length > 20);
      assert.ok(lesson.quiz.options.length >= 3);
      assert.ok(
        lesson.quiz.correctIndex >= 0 &&
          lesson.quiz.correctIndex < lesson.quiz.options.length,
        `${lesson.id} has invalid quiz correctIndex`,
      );
      if (lesson.recommendedPresetId) {
        assert.ok(
          presetIdSet.has(lesson.recommendedPresetId),
          `${lesson.id} references unknown preset ${lesson.recommendedPresetId}`,
        );
      }
    }
  });

  it('tracks curriculum progress and skill level transitions cleanly', () => {
    const start = getCurriculumProgress([]);
    assert.equal(start.completedCount, 0);
    assert.equal(start.percent, 0);
    assert.equal(start.currentLevel, 'iniciante');
    assert.equal(start.nextLesson?.id, LESSONS[0].id);

    const halfway = getCurriculumProgress(LESSONS.slice(0, 10).map((l) => l.id));
    assert.equal(halfway.completedCount, 10);
    assert.equal(halfway.currentLevel, 'avancado');
    assert.equal(halfway.nextLesson?.id, LESSONS[10].id);

    const complete = getCurriculumProgress(LESSONS.map((l) => l.id));
    assert.equal(complete.percent, 100);
    assert.equal(complete.currentLevel, 'profissional');
    assert.equal(complete.nextLesson, null);
  });
});

describe('Obtura São Paulo & Outdoor Field Missions', () => {
  it('defines all 8 field missions with valid scenes, LUTs, checklists and 1-tap camera presets', () => {
    assert.equal(FIELD_MISSIONS.length, 8);
    const sceneIds = new Set(VIEWFINDER_SCENES.map((s) => s.id));
    const lutIds = new Set(COLOR_LUTS.map((l) => l.id));

    for (const mission of FIELD_MISSIONS) {
      assert.ok(
        sceneIds.has(mission.sceneId),
        `Mission ${mission.id} references unknown scene ${mission.sceneId}`,
      );
      assert.ok(mission.checklist.length >= 3);
      assert.ok(mission.proSecret.length > 20);
      if (mission.cameraPreset.lutId) {
        assert.ok(
          lutIds.has(mission.cameraPreset.lutId),
          `Mission ${mission.id} references unknown LUT ${mission.cameraPreset.lutId}`,
        );
      }
      if (mission.cameraPreset.lensId) {
        assert.ok(mission.cameraPreset.lensId in S24_LENS_SPECS);
      }
    }

    assert.equal(getMissionById('sp-paulista-neon')?.bikeFriendly, true);
    assert.equal(getMissionById('outdoor-trilha-tele')?.cameraPreset.lensId, 'tele3x');
    assert.equal(getMissionById('outdoor-dual-diario')?.cameraPreset.dualCamEnabled, true);
  });

  it('filters missions by category, difficulty and bikeFriendly flag', () => {
    const bikeMissions = filterMissions({ bikeFriendlyOnly: true });
    assert.ok(bikeMissions.length >= 5);
    assert.ok(bikeMissions.every((m) => m.bikeFriendly));

    const nightMissions = filterMissions({ category: 'night' });
    assert.equal(nightMissions.length, 2);

    const beachMissions = filterMissions({ category: 'beach' });
    assert.equal(beachMissions.length, 1);
    assert.equal(beachMissions[0].id, 'outdoor-praia-longa');
  });
});

describe('Obtura Live Viewfinder Coach Engine', () => {
  it('warns about handheld shake risk using reciprocal focal rule + OIS and suggests actionable patch', () => {
    // 24mm with OIS: safe threshold is 1.5/24 = 0.0625s (~1/16s), so 1/15s triggers warning
    const wideTips = evaluateLiveCoach({
      settings: makeSettings({
        lensId: 'wide',
        oisEnabled: true,
        shutterSpeedSec: 1 / 15,
        iso: 200,
      }),
      telemetry: makeTelemetry({
        effectiveShutterSpeedSec: 1 / 15,
        effectiveIso: 200,
      }),
    });

    const shakeTip = wideTips.find((t) => t.id === 'handheld-shake');
    assert.ok(shakeTip, 'Expected handheld shake warning at 1/15s on 24mm');
    assert.equal(shakeTip.severity, 'warning');
    assert.ok(shakeTip.suggestedPatch?.shutterSpeedSec);
    assert.ok(
      (shakeTip.suggestedPatch.shutterSpeedSec as number) <=
        getSafeHandheldShutterSec('wide', true),
    );

    // 69mm tele3x with OIS off: 1/60s is slower than 1/69s -> warns
    const teleTips = evaluateLiveCoach({
      settings: makeSettings({
        lensId: 'tele3x',
        oisEnabled: false,
        shutterSpeedSec: 1 / 50,
      }),
      telemetry: makeTelemetry({
        effectiveShutterSpeedSec: 1 / 50,
      }),
    });
    assert.ok(teleTips.some((t) => t.id === 'handheld-shake'));
  });

  it('warns on highlight clipping > 6% and suggests -0.7 EV patch', () => {
    const tips = evaluateLiveCoach({
      settings: makeSettings({
        shutterSpeedSec: 'auto',
        evCompensation: 0,
      }),
      telemetry: makeTelemetry({
        clippedHighlightsPct: 11.4,
      }),
    });

    const clipTip = tips.find((t) => t.id === 'highlight-clipping');
    assert.ok(clipTip);
    assert.equal(clipTip.severity, 'warning');
    assert.equal(clipTip.suggestedPatch?.evCompensation, -0.7);
  });

  it('warns on horizon tilt > 2.5 degrees', () => {
    const tips = evaluateLiveCoach({
      settings: makeSettings(),
      telemetry: makeTelemetry({ rollDeg: -3.8 }),
    });

    const horizonTip = tips.find((t) => t.id === 'horizon-tilt');
    assert.ok(horizonTip);
    assert.equal(horizonTip.severity, 'warning');
    assert.ok(horizonTip.message.includes('direita'));
  });

  it('confirms Street Snap hyperfocal mode when 24mm focus is between 1.8m and 3.5m', () => {
    const tips = evaluateLiveCoach({
      settings: makeSettings({
        lensId: 'wide',
        focusDistanceMeters: 2.5,
        shutterSpeedSec: 1 / 500,
      }),
      telemetry: makeTelemetry({
        effectiveShutterSpeedSec: 1 / 500,
      }),
    });

    const snapTip = tips.find((t) => t.id === 'street-snap-armed');
    assert.ok(snapTip);
    assert.equal(snapTip.severity, 'ok');
    assert.ok(snapTip.message.includes('∞'));
  });

  it('provides high-ISO advisory, crushed-shadows tip, dual-cam tip and enforces max 2 tips cap', () => {
    const dualTips = evaluateLiveCoach({
      settings: makeSettings({
        dualCamEnabled: true,
        secondaryLensId: 'ultrawide',
      }),
      telemetry: makeTelemetry(),
    });
    assert.ok(dualTips.some((t) => t.id === 'dual-cam-narrative'));

    const overloadedTips = evaluateLiveCoach({
      settings: makeSettings({
        lensId: 'tele3x',
        oisEnabled: false,
        shutterSpeedSec: 1 / 15,
        iso: 3200,
        captureFormat: 'jpeg',
        dualCamEnabled: true,
      }),
      telemetry: makeTelemetry({
        effectiveIso: 3200,
        effectiveShutterSpeedSec: 1 / 15,
        clippedHighlightsPct: 14,
        crushedShadowsPct: 35,
        rollDeg: 5.2,
      }),
    });

    assert.equal(overloadedTips.length, 2, 'Coach must return at most 2 tips');
    assert.equal(overloadedTips[0].id, 'highlight-clipping');
    assert.equal(overloadedTips[1].id, 'handheld-shake');
  });
});

describe('Obtura Post-Shot Critique & Color Harmony Engine', () => {
  it('classifies Complementary, Analogous, Monochrome B&W, and Urban Triad palettes accurately', () => {
    const beach = analyzeColorHarmony(getSceneById('praia-entardecer').palette);
    assert.equal(beach.harmony, 'Complementar');

    const trail = analyzeColorHarmony(getSceneById('serra-trilha').palette);
    assert.equal(trail.harmony, 'Análoga');

    const centro = analyzeColorHarmony(getSceneById('centro-shadows').palette);
    assert.equal(centro.harmony, 'Monocromática P&B');

    const bwOverride = analyzeColorHarmony(
      ['#FF0000', '#00FFFF'],
      'concreto-bw',
    );
    assert.equal(bwOverride.harmony, 'Monocromática P&B');

    const paulista = analyzeColorHarmony(getSceneById('paulista-neon').palette);
    assert.equal(paulista.harmony, 'Tríade Urbana');
  });

  it('scores a clean RAW Snap Focus capture high and penalizes clipped/tilted/shaky shots', () => {
    const cleanShot: CaptureResultItem = {
      id: 'cap-clean',
      lensId: 'wide',
      iso: 200,
      shutterSpeedSec: 1 / 500,
      focusDistanceMeters: 2.5,
      captureFormat: 'raw+jpeg',
      oisEnabled: true,
      lutId: 'sp-neon-night',
      clippedHighlightsPct: 1.0,
      crushedShadowsPct: 14,
      rollDeg: 0.3,
      dominantPalette: getSceneById('paulista-neon').palette,
    };

    const cleanCritique = evaluateShotCritique(cleanShot);
    assert.ok(cleanCritique.score >= 90, `Expected >= 90, got ${cleanCritique.score}`);
    assert.equal(cleanCritique.colorHarmony, 'Tríade Urbana');
    assert.ok(cleanCritique.strengths.length >= 2);
    assert.ok(getLessonById(cleanCritique.nextLessonId));

    const flawedShot: CaptureResultItem = {
      id: 'cap-flawed',
      lensId: 'tele3x',
      iso: 3200,
      shutterSpeedSec: 1 / 15,
      captureFormat: 'jpeg',
      oisEnabled: false,
      clippedHighlightsPct: 18,
      crushedShadowsPct: 38,
      rollDeg: 4.6,
      dominantPalette: getSceneById('centro-shadows').palette,
    };

    const flawedCritique = evaluateShotCritique(flawedShot);
    assert.ok(
      flawedCritique.score < 55,
      `Expected flawed shot score < 55, got ${flawedCritique.score}`,
    );
    assert.ok(flawedCritique.improvements.length >= 2);
    assert.equal(flawedCritique.colorHarmony, 'Monocromática P&B');
    assert.ok(
      getLessonById(flawedCritique.nextLessonId),
      `nextLessonId ${flawedCritique.nextLessonId} must exist in curriculum`,
    );
  });
});

describe('Obtura Micro-Learning (120 Lessons), 10 Ranks & 24 Quick Missions', () => {
  it('defines 10 strictly ascending progression ranks from 0 XP to 6000 XP', () => {
    assert.equal(PROGRESSION_RANKS.length, 10);
    assert.deepEqual(
      PROGRESSION_RANKS.map((r) => r.minXp),
      [0, 250, 600, 1050, 1600, 2250, 3000, 3850, 4800, 6000],
    );
    assert.equal(PROGRESSION_RANKS[0].title, 'Nível 0 — Primeiro Olhar');
    assert.equal(PROGRESSION_RANKS[9].title, 'Profissional Completo');

    for (let i = 1; i < PROGRESSION_RANKS.length; i += 1) {
      assert.ok(PROGRESSION_RANKS[i].minXp > PROGRESSION_RANKS[i - 1].minXp);
      assert.equal(PROGRESSION_RANKS[i].rank, i + 1);
    }
  });

  it('defines 120 unique, non-repetitive micro-lessons (12 per track across 10 tracks)', () => {
    assert.equal(MICRO_LESSONS.length, 120);

    const idSet = new Set(MICRO_LESSONS.map((m) => m.id));
    const titleSet = new Set(MICRO_LESSONS.map((m) => m.title));
    assert.equal(idSet.size, 120, 'All 120 micro-lesson IDs must be unique');
    assert.equal(titleSet.size, 120, 'All 120 micro-lesson titles must be distinct');

    const presetIds = new Set(CAMERA_PRESETS.map((p) => p.id));
    const lutIds = new Set(COLOR_LUTS.map((l) => l.id));
    const skillSet = new Set(ALL_SKILLS);

    for (let track = 1; track <= 10; track += 1) {
      const trackLessons = getMicroLessonsByTrack(track);
      assert.equal(trackLessons.length, 12, `Track ${track} must have 12 micro-lessons`);
    }

    MICRO_LESSONS.forEach((ml, idx) => {
      assert.equal(ml.order, idx + 1);
      assert.ok(skillSet.has(ml.skill), `Unknown skill ${ml.skill} in ${ml.id}`);
      assert.ok(ml.durationMin >= 1 && ml.durationMin <= 3);
      assert.ok(ml.xp >= 25 && ml.xp <= 80);
      assert.ok(ml.concept.length >= 40, `${ml.id} concept too short`);
      assert.ok(ml.actionTask.length >= 25, `${ml.id} actionTask too short`);
      assert.ok(ml.quickTip.length >= 15, `${ml.id} quickTip too short`);
      if (ml.presetId) {
        assert.ok(
          presetIds.has(ml.presetId),
          `${ml.id} references unknown preset ${ml.presetId}`,
        );
      }
      if (ml.cameraPatch?.lutId) {
        assert.ok(
          lutIds.has(ml.cameraPatch.lutId),
          `${ml.id} cameraPatch references unknown LUT ${ml.cameraPatch.lutId}`,
        );
      }
      if (ml.cameraPatch?.lensId) {
        assert.ok(ml.cameraPatch.lensId in S24_LENS_SPECS);
      }
    });

    assert.equal(getMicroLessonById('ml-01-01')?.order, 1);
    assert.equal(getMicroLessonById('ml-10-12')?.order, 120);
  });

  it('defines 24 unique quick objective missions across all 6 contexts with valid presets', () => {
    assert.equal(QUICK_MISSIONS.length, 24);
    const idSet = new Set(QUICK_MISSIONS.map((q) => q.id));
    assert.equal(idSet.size, 24);

    const sceneIds = new Set(VIEWFINDER_SCENES.map((s) => s.id));
    const lutIds = new Set(COLOR_LUTS.map((l) => l.id));
    const contextsFound = new Set<string>();

    for (const qm of QUICK_MISSIONS) {
      contextsFound.add(qm.context);
      assert.ok([5, 10, 15].includes(qm.durationMin));
      assert.ok(qm.targetShots >= 1 && qm.targetShots <= 3);
      assert.ok(sceneIds.has(qm.sceneId), `${qm.id} invalid sceneId ${qm.sceneId}`);
      if (qm.recipeId) {
        assert.ok(lutIds.has(qm.recipeId), `${qm.id} invalid recipeId ${qm.recipeId}`);
      }
      if (qm.cameraPatch.lutId) {
        assert.ok(lutIds.has(qm.cameraPatch.lutId));
      }
    }

    for (const ctx of ['em_casa', 'rua_sp', 'bike', 'noite_sp', 'trilha', 'praia']) {
      assert.ok(contextsFound.has(ctx), `Missing quick missions for context ${ctx}`);
    }

    assert.ok(getQuickMissionById('qm-10-pedal-snap-25m'));
    assert.ok(filterQuickMissions({ context: 'bike' }).length >= 3);
    assert.ok(filterQuickMissions({ durationMin: 5 }).length >= 5);
  });

  it('computes XP, ranks, skill mastery, and next recommendations accurately from zero to pro', () => {
    // 1. Fresh user at zero
    const zero = computeAcademyProgress();
    assert.equal(zero.totalXp, 0);
    assert.equal(zero.currentRank.rank, 1);
    assert.equal(zero.nextRank?.rank, 2);
    assert.equal(zero.rankProgressPct, 0);
    assert.equal(zero.xpToNextRank, 250);
    assert.equal(zero.completedMicroCount, 0);
    assert.equal(zero.totalMicroCount, 120);
    assert.equal(zero.totalQuickCount, 24);
    assert.equal(zero.overallMasteryPct, 0);
    assert.equal(zero.nextRecommendedMicro?.id, 'ml-01-01');
    assert.equal(zero.recommendedQuickMission?.difficulty, 'zero');

    // 2. Completing Track 1 (12 x 25 = 300 XP) + duplicate & bogus IDs ignored
    const track1Ids = getMicroLessonsByTrack(1).map((m) => m.id);
    const afterTrack1 = computeAcademyProgress({
      completedMicroIds: [...track1Ids, 'ml-01-01', 'ml-99-99'],
      completedQuickMissionIds: ['qm-01-janela-45'],
      completedLessonIds: [LESSONS[0].id],
      completedFieldMissionIds: [FIELD_MISSIONS[0].id],
    });

    const expectedXp = 12 * 25 + 60 + DEEP_LESSON_XP + FIELD_MISSION_XP;
    assert.equal(afterTrack1.totalXp, expectedXp); // 555 XP -> Rank 2 (250..600)
    assert.equal(afterTrack1.currentRank.rank, 2);
    assert.equal(afterTrack1.nextRank?.rank, 3);
    assert.equal(afterTrack1.xpToNextRank, 600 - expectedXp);
    assert.equal(afterTrack1.completedMicroCount, 12);
    assert.equal(afterTrack1.nextRecommendedMicro?.id, 'ml-02-01');
    assert.ok(afterTrack1.skills.exposicao.completed > 0);
    assert.ok(afterTrack1.skills.composicao.completed > 0);

    // 3. Full mastery -> Rank 10 Profissional Completo
    const full = computeAcademyProgress({
      completedMicroIds: MICRO_LESSONS.map((m) => m.id),
      completedQuickMissionIds: QUICK_MISSIONS.map((q) => q.id),
      completedLessonIds: LESSONS.map((l) => l.id),
      completedFieldMissionIds: FIELD_MISSIONS.map((f) => f.id),
    });

    assert.ok(full.totalXp >= 6000, `Expected full XP >= 6000, got ${full.totalXp}`);
    assert.equal(full.currentRank.rank, 10);
    assert.equal(full.currentRank.title, 'Profissional Completo');
    assert.equal(full.nextRank, null);
    assert.equal(full.rankProgressPct, 100);
    assert.equal(full.overallMasteryPct, 100);
    assert.equal(full.nextRecommendedMicro, null);
    assert.equal(full.recommendedQuickMission, null);

    for (const skill of ALL_SKILLS) {
      assert.equal(full.skills[skill].pct, 100, `Skill ${skill} should reach 100%`);
      assert.ok(full.skills[skill].total > 0);
    }
  });
});

describe('Obtura Atlas Fotográfico & Portfólio de Locais (SP + Brasil)', () => {
  it('defines >= 125 unique spots (>= 105 SP/Entorno + 20 Brasil) with valid recipes, lenses, guides & scenes', () => {
    assert.ok(
      PHOTO_SPOTS.length >= 125,
      `Expected >= 125 spots, got ${PHOTO_SPOTS.length}`,
    );

    const idSet = new Set(PHOTO_SPOTS.map((s) => s.id));
    const nameSet = new Set(PHOTO_SPOTS.map((s) => s.name));
    assert.equal(idSet.size, PHOTO_SPOTS.length, 'All spot IDs must be unique');
    assert.equal(nameSet.size, PHOTO_SPOTS.length, 'All spot names must be unique');

    const spSpots = PHOTO_SPOTS.filter(
      (s) => s.region === 'sp-capital' || s.region === 'sp-entorno',
    );
    const brasilSpots = PHOTO_SPOTS.filter((s) => s.region === 'brasil');
    assert.ok(spSpots.length >= 105, `Expected >= 105 SP spots, got ${spSpots.length}`);
    assert.ok(brasilSpots.length >= 20, `Expected >= 20 Brasil spots, got ${brasilSpots.length}`);

    const validRecipes = new Set<string>(VALID_SPOT_RECIPE_IDS);
    const validScenes = new Set(VIEWFINDER_SCENES.map((s) => s.id));
    const validLenses = new Set(['ultrawide', 'wide', 'tele3x']);
    const validGuides = new Set([
      'thirds',
      'golden-spiral',
      'dynamic-symmetry',
      'center',
      'none',
    ]);
    const validZones = new Set<string>(SPOT_ZONES);

    for (const spot of PHOTO_SPOTS) {
      assert.ok(validZones.has(spot.zone), `${spot.id} has invalid zone ${spot.zone}`);
      assert.ok(
        validLenses.has(spot.recommendedLens),
        `${spot.id} invalid lens ${spot.recommendedLens}`,
      );
      assert.ok(
        validRecipes.has(spot.recommendedRecipeId),
        `${spot.id} invalid recipe ${spot.recommendedRecipeId}`,
      );
      assert.ok(
        validGuides.has(spot.recommendedGuide),
        `${spot.id} invalid guide ${spot.recommendedGuide}`,
      );
      assert.ok(
        validScenes.has(spot.sceneId),
        `${spot.id} invalid sceneId ${spot.sceneId}`,
      );
      assert.ok(spot.bestTimes.length >= 1);
      assert.ok(
        spot.photoStyles.length >= 2 && spot.photoStyles.length <= 4,
        `${spot.id} must have 2-4 photoStyles`,
      );
      assert.ok(spot.compositionFocus.length >= 15);
      assert.ok(spot.shotIdea.length >= 25);
      assert.ok(spot.xp >= 50);
      assert.equal(spot.cameraPatch.lensId, spot.recommendedLens);
    }

    assert.equal(getPhotoSpotById('sp-copan')?.zone, 'Centro Histórico');
    assert.equal(getPhotoSpotById('br-rj-arpoador')?.region, 'brasil');
  });

  it('filters spots by region, zone, bike access, photo style and accent-insensitive search query', () => {
    const centro = filterPhotoSpots({ zone: 'Centro Histórico' });
    assert.equal(centro.length, 37);

    const litoralNorte = filterPhotoSpots({ zone: 'Litoral Norte SP' });
    assert.equal(litoralNorte.length, 55);

    const interiorSerras = filterPhotoSpots({ region: 'interior-sp' });
    assert.equal(interiorSerras.length, 100);

    const bikeAccessible = filterPhotoSpots({ region: 'sp-capital', bikeOnly: true });
    assert.ok(bikeAccessible.length >= 180);
    assert.ok(bikeAccessible.every((s) => s.bikeAccess !== 'viagem'));

    const brutalism = filterPhotoSpots({ style: 'Brutalismo' });
    assert.ok(brutalism.length >= 5);

    // Accent-insensitive query search ("minhocao" matches "Minhocão")
    const minhocao = filterPhotoSpots({ query: 'minhocao' });
    assert.ok(minhocao.some((s) => s.id === 'sp-elevado-minhocao'));

    const lencois = filterPhotoSpots({ region: 'brasil', query: 'lencois' });
    assert.ok(lencois.some((s) => s.id === 'br-ma-lencois-maranhenses'));
  });

  it('computes SP, Brasil and per-zone portfolio progress and XP accurately', () => {
    const empty = computePortfolioSpotProgress([]);
    assert.equal(empty.totalCompleted, 0);
    assert.equal(empty.totalSpots, 530);
    assert.equal(empty.totalSpots, PHOTO_SPOTS.length);
    assert.equal(empty.spTotal, 410);
    assert.equal(empty.spCapitalTotal, 200);
    assert.equal(empty.litoralSpTotal, 100);
    assert.equal(empty.interiorSpTotal, 100);
    assert.equal(empty.spEntornoTotal, 10);
    assert.equal(empty.brasilTotal, 120);
    assert.equal(empty.totalSpotXp, 0);
    assert.equal(empty.zones.length, SPOT_ZONES.length);

    const sampleIds = [
      'sp-viaduto-do-cha',
      'sp-masp-vao-livre',
      'sp-paranapiacaba',
      'br-rj-arpoador',
      'sp-copan',
      'sp-copan', // duplicate ignored
      'spot-inexistente', // unknown ignored
    ];
    const partial = computePortfolioSpotProgress(sampleIds);
    assert.equal(partial.totalCompleted, 5);
    assert.equal(partial.spCompleted, 4);
    assert.equal(partial.spCapitalCompleted, 3);
    assert.equal(partial.spEntornoCompleted, 1);
    assert.equal(partial.brasilCompleted, 1);
    assert.ok(partial.totalSpotXp > 0);

    const centroZone = partial.zones.find((z) => z.zone === 'Centro Histórico');
    assert.equal(centroZone?.completed, 2);
    assert.equal(centroZone?.total, 37);

    const allDone = computePortfolioSpotProgress(PHOTO_SPOTS.map((s) => s.id));
    assert.equal(allDone.overallPct, 100);
    assert.equal(allDone.spPct, 100);
    assert.equal(allDone.brasilPct, 100);
    assert.ok(allDone.zones.every((z) => z.pct === 100));
  });
});
