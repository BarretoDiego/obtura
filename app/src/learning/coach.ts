/**
 * Obtura — Live Viewfinder Coach & Post-Shot Critique Engine.
 *
 * Motor determinístico em tempo real (até 2 dicas acionáveis por frame com patch 1-toque)
 * e avaliação pós-clique com pontuação 0–100, análise de harmonia de cor e próxima aula sugerida.
 */

import {
  S24_LENS_SPECS,
  computeHyperfocalRange,
  formatShutterSpeed,
  type CaptureResultItem,
  type LensId,
  type LiveTelemetry,
  type ManualCameraSettings,
} from '../camera/presets.ts';

export type CoachSeverity = 'ok' | 'tip' | 'warning';

export interface CoachTip {
  id: string;
  severity: CoachSeverity;
  title: string;
  message: string;
  actionLabel?: string;
  suggestedPatch?: Partial<ManualCameraSettings>;
  relatedLessonId?: string;
}

export interface LiveCoachInput {
  settings: ManualCameraSettings;
  telemetry: LiveTelemetry;
  activeMissionId?: string;
}

interface RankedCoachTip {
  priority: number;
  tip: CoachTip;
}

function clampEv(ev: number): number {
  const clamped = Math.max(-3, Math.min(3, ev));
  return Number(clamped.toFixed(1));
}

/**
 * Calcula a velocidade mais lenta segura na mão livre pela regra recíproca
 * ajustada para o OIS físico do Galaxy S24 (1.5x na 24mm e 69mm; 1.0x na 13mm/frontal).
 */
export function getSafeHandheldShutterSec(
  lensId: LensId,
  oisEnabled: boolean,
  equiv35mmOverride?: number,
): number {
  const spec = S24_LENS_SPECS[lensId];
  const equiv35mm = equiv35mmOverride ?? spec.equiv35mm;
  const oisGain = oisEnabled && spec.hasOis ? 1.5 : 1.0;
  return oisGain / equiv35mm;
}

function pickRecommendedSafeShutter(lensId: LensId, oisEnabled: boolean): number {
  const spec = S24_LENS_SPECS[lensId];
  const minDenom =
    oisEnabled && spec.hasOis
      ? Math.ceil(spec.equiv35mm / 1.5)
      : spec.equiv35mm;
  const standardDenoms = [15, 30, 60, 100, 125, 250, 500];
  const chosen =
    standardDenoms.find((denom) => denom >= minDenom) ??
    standardDenoms[standardDenoms.length - 1];
  return 1 / chosen;
}

/**
 * Avalia telemetria + configurações ao vivo no visor e devolve até 2 dicas
 * priorizadas e acionáveis (incluindo `suggestedPatch` para aplicar em 1 toque).
 */
export function evaluateLiveCoach(input: LiveCoachInput): CoachTip[] {
  const { settings, telemetry } = input;
  const candidates: RankedCoachTip[] = [];
  const lensSpec = S24_LENS_SPECS[settings.lensId];

  const effectiveShutter =
    typeof settings.shutterSpeedSec === 'number'
      ? settings.shutterSpeedSec
      : telemetry.effectiveShutterSpeedSec;
  const effectiveIso =
    typeof settings.iso === 'number' ? settings.iso : telemetry.effectiveIso;

  // 1. Altas luzes estouradas (clipping > 6%)
  if (telemetry.clippedHighlightsPct > 6) {
    const nextEv = clampEv(
      settings.evCompensation > 0 ? -0.7 : settings.evCompensation - 0.7,
    );
    const manualShutter = typeof settings.shutterSpeedSec === 'number';
    const fasterShutter = manualShutter
      ? Math.max(1 / 4000, effectiveShutter / 2)
      : undefined;

    const patch: Partial<ManualCameraSettings> = manualShutter
      ? { shutterSpeedSec: fasterShutter, evCompensation: nextEv }
      : { evCompensation: nextEv };

    candidates.push({
      priority: 100,
      tip: {
        id: 'highlight-clipping',
        severity: 'warning',
        title: `Altas luzes estourando (${Math.round(telemetry.clippedHighlightsPct)}%)`,
        message: manualShutter
          ? `Brancos sem detalhe no histograma. Acelere para ${formatShutterSpeed(fasterShutter!)} ou reduza o EV para ${nextEv.toFixed(1)}.`
          : `Céu ou letreiros passando do limite do sensor. Desça para ${nextEv.toFixed(1)} EV para recuperar cor e textura.`,
        actionLabel: manualShutter
          ? `Aplicar ${formatShutterSpeed(fasterShutter!)}`
          : `Aplicar ${nextEv.toFixed(1)} EV`,
        suggestedPatch: patch,
        relatedLessonId: 'l03-ev-histograma',
      },
    });
  }

  // 2. Risco de foto tremida na mão livre (regra recíproca ajustada para OIS)
  const safeMaxShutter = getSafeHandheldShutterSec(
    settings.lensId,
    settings.oisEnabled,
    telemetry.focalLengthEquiv35mm,
  );
  // Se o usuário escolheu exposição longa intencional (>= 0.4s), orienta apoio em vez de alterar para rápido
  if (effectiveShutter >= 0.4) {
    candidates.push({
      priority: 72,
      tip: {
        id: 'long-exposure-support',
        severity: 'tip',
        title: `Longa exposição armada (${formatShutterSpeed(effectiveShutter)})`,
        message:
          'Apoie o S24 em uma pedra, mureta ou mini-tripé — qualquer micro-tremor aparece nas áreas fixas da cena.',
        relatedLessonId: 'l14-longa-exposicao-sem-nd',
      },
    });
  } else if (effectiveShutter > safeMaxShutter * 1.02) {
    const recommendedShutter = pickRecommendedSafeShutter(
      settings.lensId,
      settings.oisEnabled,
    );
    const suggestedIso =
      typeof settings.iso === 'number' && settings.iso < 800
        ? Math.min(1600, Math.max(400, settings.iso * 2))
        : undefined;

    const patch: Partial<ManualCameraSettings> = {
      shutterSpeedSec: recommendedShutter,
      ...(suggestedIso ? { iso: suggestedIso } : {}),
    };

    candidates.push({
      priority: 95,
      tip: {
        id: 'handheld-shake',
        severity: 'warning',
        title: `Risco de tremor na ${lensSpec.equiv35mm}mm (${formatShutterSpeed(effectiveShutter)})`,
        message: `${formatShutterSpeed(effectiveShutter)} na mão livre pode borrar nesta lente. Suba para ${formatShutterSpeed(recommendedShutter)}${suggestedIso ? ` (ISO ${suggestedIso})` : ''} ou apoie o celular no guidão/mureta.`,
        actionLabel: `Ajustar ${formatShutterSpeed(recommendedShutter)}`,
        suggestedPatch: patch,
        relatedLessonId: 'l01-obturador-movimento',
      },
    });
  }

  // 3. Horizonte inclinado (> 2.5°)
  if (Math.abs(telemetry.rollDeg) > 2.5) {
    const absDeg = Math.abs(telemetry.rollDeg).toFixed(1);
    const direction = telemetry.rollDeg > 0 ? 'esquerda' : 'direita';
    candidates.push({
      priority: 85,
      tip: {
        id: 'horizon-tilt',
        severity: 'warning',
        title: `Horizonte inclinado (${absDeg}°)`,
        message: `Gire levemente para a ${direction} para alinhar o horizonte e evitar prédios ou o mar caídos.`,
        relatedLessonId: 'l05-linhas-guias-enquadramento',
      },
    });
  }

  // 4. Sombras esmagadas (> 28%)
  if (telemetry.crushedShadowsPct > 28) {
    const nextEv = clampEv(settings.evCompensation + 0.7);
    const suggestRaw = settings.captureFormat !== 'raw+jpeg';
    candidates.push({
      priority: 78,
      tip: {
        id: 'crushed-shadows',
        severity: 'tip',
        title: `Sombras muito densas (${Math.round(telemetry.crushedShadowsPct)}%)`,
        message: suggestRaw
          ? 'Ative RAW+JPEG ou suba +0.7 EV para preservar detalhes nas áreas escuras sem estourar as luzes.'
          : `Se não for uma silhueta intencional, suba para ${nextEv >= 0 ? '+' : ''}${nextEv.toFixed(1)} EV para abrir o primeiro plano.`,
        actionLabel: suggestRaw ? 'Ativar RAW+JPEG' : `Subir para ${nextEv >= 0 ? '+' : ''}${nextEv.toFixed(1)} EV`,
        suggestedPatch: suggestRaw
          ? { captureFormat: 'raw+jpeg' }
          : { evCompensation: nextEv },
        relatedLessonId: 'l03-ev-histograma',
      },
    });
  }

  // 5. Aviso de ISO alto no sensor do S24 (>= 1600)
  if (effectiveIso >= 1600) {
    const notRaw = settings.captureFormat !== 'raw+jpeg';
    candidates.push({
      priority: 70,
      tip: {
        id: 'high-iso-advisory',
        severity: 'tip',
        title: `ISO ${Math.round(effectiveIso)} — ruído visível no S24`,
        message: notRaw
          ? 'Em ISO alto o JPEG suaviza demais as texturas. Ative RAW+JPEG para manter grão orgânico e detalhes reais.'
          : 'Apoie o celular e reduza o obturador com OIS se puder baixar o ISO para 800 com mais limpeza nas sombras.',
        actionLabel: notRaw ? 'Usar RAW+JPEG' : 'Tentar ISO 800',
        suggestedPatch: notRaw ? { captureFormat: 'raw+jpeg' } : { iso: 800 },
        relatedLessonId: 'l02-iso-ruido-s24',
      },
    });
  }

  // 6. Confirmação Street Snap Focus (24mm com MF entre 1.8m e 3.5m)
  if (
    settings.lensId === 'wide' &&
    typeof settings.focusDistanceMeters === 'number' &&
    settings.focusDistanceMeters >= 1.8 &&
    settings.focusDistanceMeters <= 3.5
  ) {
    const range = computeHyperfocalRange(
      'wide',
      settings.focusDistanceMeters,
    );
    candidates.push({
      priority: 55,
      tip: {
        id: 'street-snap-armed',
        severity: 'ok',
        title: `Snap Focus armado (${settings.focusDistanceMeters.toFixed(1)}m)`,
        message: `Hiperfocal ativa na 24mm: faixa nítida estimada de ${range.label}. Clique sem esperar autofoco!`,
        relatedLessonId: 'l10-snap-focus-hiperfocal',
      },
    });
  }

  // 7. Dica narrativa de Câmeras Paralelas (Dual-Cam)
  if (settings.dualCamEnabled) {
    const primaryLabel = S24_LENS_SPECS[settings.lensId].equiv35mm;
    const secondaryLabel = S24_LENS_SPECS[settings.secondaryLensId].equiv35mm;
    const isSelfiePair =
      settings.lensId === 'front' || settings.secondaryLensId === 'front';

    candidates.push({
      priority: 50,
      tip: {
        id: 'dual-cam-narrative',
        severity: 'tip',
        title: `Dual-Cam ${primaryLabel}mm + ${secondaryLabel}mm ativa`,
        message: isSelfiePair
          ? 'Pense em cena + reação: garanta luz suave no rosto enquanto enquadra a paisagem principal.'
          : 'Monte um díptico com intenção: use a lente aberta para o contexto e a mais fechada para o gesto ou detalhe.',
        relatedLessonId: 'l17-cameras-paralelas-dual-cam',
      },
    });
  }

  // Fallback positivo quando tudo está equilibrado
  if (candidates.length === 0) {
    candidates.push({
      priority: 10,
      tip: {
        id: 'balanced-ready',
        severity: 'ok',
        title: 'Exposição equilibrada — pronto para o clique',
        message: `Histograma limpo, horizonte nivelado e ${formatShutterSpeed(effectiveShutter)} segura na ${lensSpec.equiv35mm}mm. Foque no instante decisivo.`,
      },
    });
  }

  return candidates
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 2)
    .map((entry) => entry.tip);
}

export type ColorHarmonyType =
  | 'Complementar'
  | 'Análoga'
  | 'Monocromática P&B'
  | 'Tríade Urbana'
  | 'Neutra Equilibrada';

export interface ColorHarmonyAnalysis {
  harmony: ColorHarmonyType;
  detail: string;
}

interface HslColor {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
  chroma: number; // 0..1 (max - min)
}

function hexToHsl(hex: string): HslColor | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return null;
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) {
    return { h: 0, s: 0, l, chroma: 0 };
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case r:
      h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      break;
    case g:
      h = ((b - r) / d + 2) * 60;
      break;
    default:
      h = ((r - g) / d + 4) * 60;
      break;
  }
  return { h, s, l, chroma: d };
}

function circularHueDelta(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Classifica a harmonia cromática da paleta dominante de uma captura.
 */
export function analyzeColorHarmony(
  palette?: readonly string[],
  lutId?: string,
): ColorHarmonyAnalysis {
  if (lutId === 'concreto-bw') {
    return {
      harmony: 'Monocromática P&B',
      detail:
        'Paleta acromática em preto e branco que destaca contraste, linhas e textura acima da cor.',
    };
  }

  const parsed = (palette ?? [])
    .map(hexToHsl)
    .filter((item): item is HslColor => item !== null);

  if (parsed.length === 0) {
    return {
      harmony: 'Neutra Equilibrada',
      detail:
        'Paleta discreta sem dominância cromática extrema — ótima para leitura limpa do assunto.',
    };
  }

  const chromatic = parsed.filter(
    (c) => c.chroma >= 0.095 && c.s >= 0.16 && c.l >= 0.08 && c.l <= 0.94,
  );

  if (chromatic.length === 0) {
    return {
      harmony: 'Monocromática P&B',
      detail:
        'Baixíssima saturação dominante: a leitura da imagem se apoia em luminância, sombras e geometria.',
    };
  }

  if (chromatic.length === 1) {
    return {
      harmony: 'Análoga',
      detail:
        'Uma única família cromática sustenta o clima da cena com coesão visual.',
    };
  }

  // Agrupa matizes próximos (< 38°) em clusters distintos para detectar tríades vs. pares
  const clusters: number[] = [];
  for (const color of chromatic) {
    const existing = clusters.find((h) => circularHueDelta(h, color.h) < 38);
    if (existing === undefined) {
      clusters.push(color.h);
    }
  }

  let maxPairDelta = 0;
  for (let i = 0; i < clusters.length; i += 1) {
    for (let j = i + 1; j < clusters.length; j += 1) {
      const d = circularHueDelta(clusters[i], clusters[j]);
      if (d > maxPairDelta) {
        maxPairDelta = d;
      }
    }
  }

  // 3 ou mais famílias cromáticas bem distribuídas no círculo (ex.: ciano + magenta + âmbar)
  if (clusters.length >= 3 && maxPairDelta >= 120) {
    const sorted = [...clusters].sort((a, b) => a - b);
    const gaps: number[] = [];
    for (let i = 0; i < sorted.length; i += 1) {
      const next = sorted[(i + 1) % sorted.length];
      const gap = (next - sorted[i] + 360) % 360;
      gaps.push(gap);
    }
    const maxGap = Math.max(...gaps);
    if (maxGap <= 215) {
      return {
        harmony: 'Tríade Urbana',
        detail:
          'Três polos de cor distintos em equilíbrio elétrico — típico de cenários noturnos urbanos com neons e reflexos.',
      };
    }
  }

  // Duas famílias opostas no círculo cromático (~135°–180°)
  if (maxPairDelta >= 135) {
    return {
      harmony: 'Complementar',
      detail:
        'Contraste forte entre tons opostos no círculo cromático (ex.: azul/ciano × laranja/âmbar), criando alto impacto visual.',
    };
  }

  // Cores vizinhas (até ~85°)
  if (maxPairDelta <= 85) {
    return {
      harmony: 'Análoga',
      detail:
        'Tons vizinhos no círculo cromático criam atmosfera harmônica, orgânica e envolvente.',
    };
  }

  return {
    harmony: 'Tríade Urbana',
    detail:
      'Paleta vibrante com múltiplos acentos cromáticos distribuídos ao longo do quadro.',
  };
}

export interface ShotCritique {
  score: number;
  verdict: string;
  strengths: string[];
  improvements: string[];
  colorHarmony: ColorHarmonyType;
  colorHarmonyDetail: string;
  nextLessonId: string;
}

/**
 * Gera crítica técnica e criativa pós-clique para uma captura do Obtura.
 */
export function evaluateShotCritique(capture: CaptureResultItem): ShotCritique {
  let score = 82;
  const strengths: string[] = [];
  const improvements: string[] = [];
  let primaryWeaknessLessonId: string | null = null;

  const lensSpec = S24_LENS_SPECS[capture.lensId];
  const clipped = capture.clippedHighlightsPct ?? 0;
  const crushed = capture.crushedShadowsPct ?? 0;
  const roll = Math.abs(capture.rollDeg ?? 0);
  const oisEnabled = capture.oisEnabled ?? lensSpec.hasOis;
  const safeShutter = getSafeHandheldShutterSec(capture.lensId, oisEnabled);

  // 1. Exposição — Altas luzes
  if (clipped <= 2.5) {
    score += 5;
    strengths.push('Altas luzes protegidas sem estouro de branco no histograma.');
  } else if (clipped <= 6) {
    strengths.push('Picos de luz bem controlados com boa leitura tonal.');
  } else if (clipped <= 14) {
    score -= 10;
    improvements.push(
      `Altas luzes estouraram em ${Math.round(clipped)}% da área — tente reduzir -0.7 EV na próxima captura.`,
    );
    primaryWeaknessLessonId ??= 'l03-ev-histograma';
  } else {
    score -= 18;
    improvements.push(
      `Clipping forte (${Math.round(clipped)}%) nas altas luzes: meça a exposição no ponto mais claro da cena.`,
    );
    primaryWeaknessLessonId ??= 'l03-ev-histograma';
  }

  // 2. Exposição — Sombras
  if (crushed > 32 && capture.lutId !== 'concreto-bw') {
    score -= 8;
    improvements.push(
      `Sombras muito fechadas (${Math.round(crushed)}%) — considere +0.5 EV ou Bracketing AEB se o contraste estiver extremo.`,
    );
    primaryWeaknessLessonId ??= 'l15-bracketing-aeb-contraste';
  } else if (crushed >= 8 && crushed <= 24) {
    score += 3;
    strengths.push('Contraste encorpado com pretos presentes sem perder textura.');
  }

  // 3. Estabilidade / Obturador
  const isIntentionalLongExposure = capture.shutterSpeedSec >= 0.4;
  if (isIntentionalLongExposure) {
    strengths.push(
      `Longa exposição intencional (${formatShutterSpeed(capture.shutterSpeedSec)}) explorando movimento fluido.`,
    );
    score += 3;
  } else if (capture.shutterSpeedSec > safeShutter * 1.15) {
    score -= 14;
    improvements.push(
      `Obturador lento (${formatShutterSpeed(capture.shutterSpeedSec)}) para a ${lensSpec.equiv35mm}mm — risco de micro-tremor na mão livre.`,
    );
    primaryWeaknessLessonId ??= 'l01-obturador-movimento';
  } else {
    score += 4;
    strengths.push(
      `Velocidade ${formatShutterSpeed(capture.shutterSpeedSec)} bem casada com a lente ${lensSpec.equiv35mm}mm para nitidez firme.`,
    );
  }

  // 4. Gestão de ISO
  if (capture.iso <= 400) {
    score += 4;
    strengths.push(`ISO ${capture.iso} na zona mais limpa de faixa dinâmica do S24.`);
  } else if (capture.iso >= 2000) {
    score -= 8;
    improvements.push(
      `ISO ${capture.iso} eleva o ruído no sensor — apoie o aparelho ou priorize a lente principal 24mm f/1.8 à noite.`,
    );
    primaryWeaknessLessonId ??= 'l02-iso-ruido-s24';
  } else if (capture.iso >= 1200) {
    score -= 3;
    improvements.push(
      `ISO ${capture.iso} pede atenção nas sombras; prefira revelar o RAW DNG para controle fino de ruído.`,
    );
  }

  // 5. Horizonte
  if (roll <= 1.2) {
    score += 3;
    strengths.push('Horizonte bem nivelado, trazendo estabilidade à composição.');
  } else if (roll > 2.5) {
    score -= 9;
    improvements.push(
      `Horizonte inclinado em ${roll.toFixed(1)}° — observe o nível eletrônico antes do disparo.`,
    );
    primaryWeaknessLessonId ??= 'l05-linhas-guias-enquadramento';
  }

  // 6. Técnica avançada & intenção criativa
  if (capture.captureFormat === 'raw+jpeg') {
    score += 3;
    strengths.push('Negativo RAW DNG salvo com margem completa para revelação.');
  } else {
    improvements.push(
      'Considere fotografar em RAW+JPEG para preservar cor 12/16-bit e evitar nitidez artificial.',
    );
    primaryWeaknessLessonId ??= 'l16-raw-dng-12-16bit';
  }

  if (
    capture.lensId === 'wide' &&
    typeof capture.focusDistanceMeters === 'number' &&
    capture.focusDistanceMeters >= 1.8 &&
    capture.focusDistanceMeters <= 3.5
  ) {
    score += 2;
    strengths.push(
      `Snap Focus aplicado em ${capture.focusDistanceMeters.toFixed(1)}m — técnica ágil de fotografia de rua.`,
    );
  }

  if (capture.dualCamEnabled) {
    score += 2;
    strengths.push(
      'Captura paralela Dual-Cam enriquecendo a narrativa em díptico simultâneo.',
    );
  }

  const colorAnalysis = analyzeColorHarmony(
    capture.dominantPalette,
    capture.lutId,
  );
  if (
    colorAnalysis.harmony === 'Complementar' ||
    colorAnalysis.harmony === 'Tríade Urbana' ||
    colorAnalysis.harmony === 'Análoga'
  ) {
    score += 2;
    strengths.push(`Harmonia cromática ${colorAnalysis.harmony} coerente com o clima da cena.`);
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));

  let verdict: string;
  if (clampedScore >= 90) {
    verdict = 'Clique autoral impecável — técnica sólida e intenção visual clara.';
  } else if (clampedScore >= 78) {
    verdict = 'Ótima fotografia! Pequenos ajustes finos elevam ainda mais o impacto.';
  } else if (clampedScore >= 64) {
    verdict = 'Boa base de cena, mas vale refinar a execução técnica no próximo disparo.';
  } else {
    verdict = 'Excelente material de estudo — revise os alertas abaixo e repita o clique.';
  }

  // Define próxima aula recomendada sempre válida em curriculum.ts
  let nextLessonId = primaryWeaknessLessonId;
  if (!nextLessonId) {
    if (capture.dualCamEnabled) {
      nextLessonId = 'l18-fluxo-homelab-revela';
    } else if (capture.lensId === 'tele3x' || capture.lensId === 'ultrawide') {
      nextLessonId = 'l13-escolhendo-13mm-vs-69mm';
    } else if (capture.lutId === 'sp-neon-night' || capture.lutId === 'blue-hour-cinema') {
      nextLessonId = 'l12-noite-dramatica-sp';
    } else if (capture.lutId === 'concreto-bw') {
      nextLessonId = 'l11-pescar-a-luz';
    } else {
      nextLessonId = 'l10-snap-focus-hiperfocal';
    }
  }

  if (improvements.length === 0) {
    improvements.push(
      'Experimente testar um ângulo mais baixo ou uma segunda lente para criar uma série completa deste lugar.',
    );
  }

  return {
    score: clampedScore,
    verdict,
    strengths: strengths.slice(0, 4),
    improvements: improvements.slice(0, 3),
    colorHarmony: colorAnalysis.harmony,
    colorHarmonyDetail: colorAnalysis.detail,
    nextLessonId,
  };
}
