import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PHOTO_SPOTS } from './spotsAtlas.ts';
import {
  buildSpotVisualGuide,
  type SpotVisualGuide,
} from './spotGuides.ts';

const LENS_MM = {
  ultrawide: '13mm',
  wide: '24mm',
  tele3x: '69mm',
} as const;

const ALLOWED_ANGLE_LENSES = new Set(['13mm', '24mm', '69mm']);

const GUIDE_MARKERS = {
  thirds: /terços/i,
  'golden-spiral': /espiral dourada/i,
  'dynamic-symmetry': /simetria dinâmica/i,
  center: /eixo principal/i,
  none: /sem grade fixa/i,
} as const;

const ALL_GUIDES: SpotVisualGuide[] = PHOTO_SPOTS.map((spot) => buildSpotVisualGuide(spot));

describe('Guias visuais de campo do Atlas Fotográfico', () => {
  it('gera guia preenchido, com tamanhos mínimos e 3 ângulos/3 itens para todos os 530 locais', () => {
    assert.equal(PHOTO_SPOTS.length, 530);
    assert.equal(ALL_GUIDES.length, PHOTO_SPOTS.length);

    PHOTO_SPOTS.forEach((spot, index) => {
      const guide = ALL_GUIDES[index]!;

      assert.ok(guide.focusCue.trim().length >= 60, `${spot.id}: focusCue muito curto`);
      assert.ok(guide.lightCue.trim().length >= 60, `${spot.id}: lightCue muito curto`);
      assert.ok(
        guide.visualReferenceNote.trim().length >= 40,
        `${spot.id}: visualReferenceNote muito curta`,
      );
      assert.ok(
        guide.visualReferenceNote.startsWith(`Cena de referência: ${spot.sceneId}`),
        `${spot.id}: nota de referência deve citar a cena`,
      );

      assert.ok(
        guide.attentionPoints.length >= 3 && guide.attentionPoints.length <= 4,
        `${spot.id}: attentionPoints deve ter 3-4 itens`,
      );
      for (const point of guide.attentionPoints) {
        assert.ok(point.trim().length >= 30, `${spot.id}: attentionPoint curto`);
      }

      assert.equal(guide.angles.length, 3, `${spot.id}: devem existir 3 ângulos`);
      for (const angle of guide.angles) {
        assert.ok(angle.label.trim().length >= 5, `${spot.id}: rótulo de ângulo curto`);
        assert.ok(
          angle.instruction.trim().length >= 60,
          `${spot.id}: instrução de ângulo curta`,
        );
        assert.ok(
          ALLOWED_ANGLE_LENSES.has(angle.lens),
          `${spot.id}: lente de ângulo inválida ${angle.lens}`,
        );
      }

      assert.equal(
        guide.compositionChecklist.length,
        3,
        `${spot.id}: checklist deve ter 3 itens`,
      );
      for (const item of guide.compositionChecklist) {
        assert.ok(item.trim().length >= 20, `${spot.id}: item de checklist curto`);
      }
    });
  });

  it('mantém coerência de lente nos ângulos e perfis diferentes para cada lente recomendada', () => {
    const lensProfiles = new Set<string>();
    const samplesByLens = new Map<string, SpotVisualGuide[]>();

    for (const spot of PHOTO_SPOTS) {
      const guide = buildSpotVisualGuide(spot);
      const expected = LENS_MM[spot.recommendedLens];

      assert.equal(
        guide.angles[0]!.lens,
        expected,
        `${spot.id}: primeiro ângulo deve usar ${expected}`,
      );
      assert.ok(
        guide.angles.some((angle) => angle.lens === expected),
        `${spot.id}: algum ângulo deve usar ${expected}`,
      );
      assert.ok(
        guide.angles[0]!.instruction.includes(expected),
        `${spot.id}: instrução principal deve citar ${expected}`,
      );

      lensProfiles.add(guide.angles.map((angle) => angle.lens).join('>'));
      const sample = samplesByLens.get(spot.recommendedLens) ?? [];
      if (sample.length < 3) {
        sample.push(guide);
        samplesByLens.set(spot.recommendedLens, sample);
      }
    }

    assert.equal(lensProfiles.size, 3, 'Cada lente deve gerar um perfil de ângulos próprio');

    const ultrawide = samplesByLens.get('ultrawide')!;
    const wide = samplesByLens.get('wide')!;
    const tele = samplesByLens.get('tele3x')!;
    assert.notDeepEqual(ultrawide, wide);
    assert.notDeepEqual(wide, tele);
    assert.notDeepEqual(ultrawide, tele);
    assert.ok(ultrawide.every((guide) => guide.angles[0]!.lens === '13mm'));
    assert.ok(wide.every((guide) => guide.angles[0]!.lens === '24mm'));
    assert.ok(tele.every((guide) => guide.angles[0]!.lens === '69mm'));
  });

  it('varia de forma real entre locais, sem repetição robótica e com saída determinística', () => {
    const serialized = ALL_GUIDES.map((guide) => JSON.stringify(guide));
    const uniqueGuides = new Set(serialized);
    assert.ok(
      uniqueGuides.size / PHOTO_SPOTS.length > 0.95,
      `Apenas ${uniqueGuides.size}/${PHOTO_SPOTS.length} guias distintos`,
    );

    const angleInstructions = ALL_GUIDES.flatMap((guide) =>
      guide.angles.map((angle) => angle.instruction),
    );
    const uniqueInstructions = new Set(angleInstructions);
    assert.ok(
      uniqueInstructions.size / angleInstructions.length > 0.9,
      `Apenas ${uniqueInstructions.size}/${angleInstructions.length} instruções de ângulo distintas`,
    );

    const labels = new Set(
      ALL_GUIDES.flatMap((guide) => guide.angles.map((angle) => angle.label)),
    );
    assert.ok(labels.size >= 20, `Pouca variedade de rótulos de ângulo: ${labels.size}`);

    const focusCues = new Set(ALL_GUIDES.map((guide) => guide.focusCue));
    assert.ok(focusCues.size / PHOTO_SPOTS.length > 0.95);

    PHOTO_SPOTS.forEach((spot, index) => {
      assert.deepEqual(
        buildSpotVisualGuide(spot),
        ALL_GUIDES[index],
        `${spot.id}: geração não determinística`,
      );
    });
  });

  it('deriva foco, luz, guia, estilos, cena, bike e exposição dos dados reais do local', () => {
    PHOTO_SPOTS.forEach((spot, index) => {
      const guide = ALL_GUIDES[index]!;

      assert.ok(
        guide.focusCue.includes(spot.compositionFocus),
        `${spot.id}: focusCue sem compositionFocus`,
      );
      assert.ok(guide.focusCue.includes(spot.shotIdea), `${spot.id}: focusCue sem shotIdea`);
      for (const style of spot.photoStyles) {
        assert.ok(guide.focusCue.includes(style), `${spot.id}: focusCue sem estilo ${style}`);
      }
      assert.ok(
        guide.attentionPoints.some((point) => point.includes(spot.compositionFocus)),
        `${spot.id}: attentionPoints sem compositionFocus`,
      );

      for (const time of spot.bestTimes) {
        assert.ok(
          guide.lightCue.includes(time),
          `${spot.id}: lightCue não menciona ${time}`,
        );
      }

      assert.match(
        guide.angles[0]!.instruction,
        GUIDE_MARKERS[spot.recommendedGuide],
        `${spot.id}: ângulo principal não reflete o guia ${spot.recommendedGuide}`,
      );
      assert.ok(
        guide.angles[0]!.instruction.includes(spot.bestTimes[0]!),
        `${spot.id}: ângulo principal não menciona o horário principal`,
      );

      assert.ok(
        guide.visualReferenceNote.includes(spot.sceneId) &&
          guide.visualReferenceNote.includes('não como cópia do local'),
        `${spot.id}: legenda de referência fora do padrão`,
      );

      const bikeMarkers = {
        ciclovia: /ciclovia/i,
        pedalavel: /pedalável/i,
        viagem: /viagem/i,
      } as const;
      assert.match(
        guide.attentionPoints.join(' '),
        bikeMarkers[spot.bikeAccess],
        `${spot.id}: attentionPoints sem indicação de bike`,
      );

      assert.ok(
        guide.compositionChecklist.some((item) =>
          item.includes(LENS_MM[spot.recommendedLens]),
        ),
        `${spot.id}: checklist sem conferência da lente`,
      );

      const shutter = spot.cameraPatch.shutterSpeedSec;
      if (typeof shutter === 'number' && shutter >= 1) {
        assert.match(
          guide.attentionPoints.join(' '),
          /Exposição longa/,
          `${spot.id}: exposição longa ${shutter}s não sinalizada`,
        );
      }
    });
  });
});
