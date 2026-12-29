import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_CAMERA_SETTINGS } from './presets.ts';
import {
  AUTOMATIC_CAPTURE,
  canAdjustDial,
  hasCaptureOverrides,
  parseViewfinderLevel,
  usesLandscapeLayout,
} from './viewfinderExperience.ts';

describe('Experiência de captura', () => {
  it('abre com os ajustes essenciais e restaura os níveis escolhidos', () => {
    assert.equal(parseViewfinderLevel(null), 'essential');
    assert.equal(parseViewfinderLevel('desconhecido'), 'essential');
    assert.equal(parseViewfinderLevel('essential'), 'essential');
    assert.equal(parseViewfinderLevel('guided'), 'guided');
    assert.equal(parseViewfinderLevel('pro'), 'pro');
  });

  it('revela brilho e tom no Guiado e reserva ajustes finos para o Pro', () => {
    const dials = ['iso', 'shutter', 'ev', 'focus', 'wb'] as const;
    assert.deepEqual(dials.filter((dial) => canAdjustDial('essential', dial)), []);
    assert.deepEqual(dials.filter((dial) => canAdjustDial('guided', dial)), ['ev', 'wb']);
    assert.deepEqual(dials.filter((dial) => canAdjustDial('pro', dial)), dials);
  });

  it('volta ao automático sem trocar a lente, a proporção ou a receita', () => {
    const manual = {
      ...DEFAULT_CAMERA_SETTINGS,
      lensId: 'tele3x',
      iso: 400,
      shutterSpeedSec: 1 / 125,
      evCompensation: -0.3,
      whiteBalanceKelvin: 4800,
      dualCamEnabled: true,
      bracketingMode: 'aeb3_1ev',
      aspectRatio: '16:9',
      lutId: 'cinestill-800t',
    } as const;
    assert.ok(hasCaptureOverrides(manual));

    const automatic = { ...manual, ...AUTOMATIC_CAPTURE };
    assert.equal(hasCaptureOverrides(automatic), false);
    assert.equal(automatic.lensId, manual.lensId);
    assert.equal(automatic.aspectRatio, manual.aspectRatio);
    assert.equal(automatic.lutId, manual.lutId);
  });

  it('mantém o visor empilhado em retrato e separa os controles na horizontal', () => {
    assert.equal(usesLandscapeLayout(412, 850, false), false);
    assert.equal(usesLandscapeLayout(850, 412, false), true);
    assert.equal(usesLandscapeLayout(545, 300, false), false);
    assert.equal(usesLandscapeLayout(1365, 768, true), false);
    assert.equal(usesLandscapeLayout(1365, 768, false), true);
  });
});
