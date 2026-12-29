/**
 * Obtura — Guia visual de campo por local do Atlas Fotográfico.
 *
 * Módulo TypeScript puro: sem imports de runtime, sem estado global e sem
 * aleatoriedade. Cada guia é derivado de forma determinística dos campos reais
 * de `PhotoSpot` (composição, ideia de clique, estilos, luz, lente, guia,
 * cena, acesso de bike e ajustes de câmera) para alimentar o cartão expandido
 * da Academia.
 */

import type { PhotoSpot } from './spotsAtlas.ts';

export interface SpotAngleSuggestion {
  label: string;
  instruction: string;
  lens: string;
}

export interface SpotVisualGuide {
  focusCue: string;
  attentionPoints: string[];
  angles: SpotAngleSuggestion[];
  compositionChecklist: string[];
  lightCue: string;
  visualReferenceNote: string;
}

type SpotBestTime = PhotoSpot['bestTimes'][number];
type SpotBikeAccess = PhotoSpot['bikeAccess'];
type SpotGuideId = PhotoSpot['recommendedGuide'];
type SpotLens = PhotoSpot['recommendedLens'];
type SpotRecipeId = PhotoSpot['recommendedRecipeId'];
type SpotSceneId = PhotoSpot['sceneId'];

// ============================================================================
// Utilidades determinísticas
// ============================================================================

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pick<T>(values: readonly T[], seed: string): T {
  return values[hashString(seed) % values.length]!;
}

function sentence(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

function formatStyleList(styles: readonly string[]): string {
  const clean = styles.map((style) => style.trim()).filter(Boolean);
  if (clean.length === 0) return 'fotografia autoral';
  if (clean.length === 1) return clean[0]!;
  return `${clean.slice(0, -1).join(', ')} e ${clean[clean.length - 1]}`;
}

function shortenPhrase(value: string, maxLength: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) return trimmed;
  const cut = trimmed.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > 20 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[,;:.\s]+$/, '')}…`;
}

function formatShutter(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'auto';
  if (seconds >= 1) {
    return Number.isInteger(seconds) ? `${seconds}s` : `${seconds.toFixed(1)}s`;
  }
  const inverse = 1 / seconds;
  const rounded = Math.round(inverse);
  if (rounded >= 4 && Math.abs(inverse - rounded) / inverse < 0.03) {
    return `1/${rounded}s`;
  }
  return `${Number(seconds.toFixed(2))}s`;
}

function formatEv(ev: number): string {
  const text = Number.isInteger(ev) ? String(ev) : ev.toFixed(1);
  return ev > 0 ? `+${text}` : text;
}

function normalizeForSignals(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// ============================================================================
// Tabelas de domínio (derivadas dos tipos do Atlas e do Visor Pro)
// ============================================================================

const LENS_MM: Record<SpotLens, string> = {
  ultrawide: '13mm',
  wide: '24mm',
  tele3x: '69mm',
};

const COMPLEMENTARY_MM: Record<SpotLens, string> = {
  ultrawide: '69mm',
  wide: '69mm',
  tele3x: '24mm',
};

const PRIMARY_LABELS: Record<SpotLens, readonly string[]> = {
  ultrawide: [
    'Baixo ângulo em 13mm',
    'Perspectiva envolvente em 13mm',
    'Primeiro plano dramático em 13mm',
    'Diagonal ampla em 13mm',
  ],
  wide: [
    'Enquadramento em camadas com 24mm',
    'Olhar de rua em 24mm',
    'Perspectiva natural em 24mm',
    'Plano médio em 24mm',
  ],
  tele3x: [
    'Compressão em 3× (69mm)',
    'Recorte isolado em 69mm',
    'Planos empilhados em 69mm',
    'Detalhe comprimido em 69mm',
  ],
};

interface GuideCue {
  name: string;
  placement: string;
  check: string;
  checklist: string;
}

const GUIDE_CUES: Record<SpotGuideId, GuideCue> = {
  thirds: {
    name: 'terços',
    placement:
      'ative a grade de terços e leve o ponto de interesse para um dos cruzamentos, com respiro no lado oposto',
    check: 'assunto num cruzamento de terços e respiro no terço oposto',
    checklist: 'assunto num cruzamento de terços com respiro',
  },
  'golden-spiral': {
    name: 'espiral dourada',
    placement:
      'use a espiral dourada para conduzir o olho do canto externo até o miolo onde está o assunto',
    check: 'leitura em espiral até o assunto, sem elemento competindo no centro',
    checklist: 'assunto no miolo da espiral e olhar guiado de fora para dentro',
  },
  'dynamic-symmetry': {
    name: 'simetria dinâmica',
    placement:
      'equilibre massas em diagonais opostas com a simetria dinâmica, compensando os dois lados do quadro',
    check: 'massas e diagonais equilibradas, sem linhas travadas em ângulo reto',
    checklist: 'diagonais e massas equilibradas nos dois lados',
  },
  center: {
    name: 'centro',
    placement:
      'centralize o eixo principal no meio do quadro e nivele as verticais com a câmera de frente',
    check: 'eixo central sem desvio lateral e verticais niveladas',
    checklist: 'eixo centralizado e verticais niveladas',
  },
  none: {
    name: 'enquadramento livre',
    placement: 'enquadre sem grade fixa, conferindo bordas e horizonte antes de disparar',
    check: 'bordas limpas e horizonte conferido mesmo sem grade',
    checklist: 'bordas limpas e horizonte conferido',
  },
};

interface SceneCue {
  label: string;
  avoid: string;
  lines: string;
  alignment: string;
  edgeCheck: string;
}

const SCENE_CUES: Record<SpotSceneId, SceneCue> = {
  'paulista-neon': {
    label: 'urbano noturno / neon',
    avoid: 'letreiros estourados, reflexos sujos no vidro e fios cortando o assunto',
    lines: 'linhas de fuga e camadas de luz artificial',
    alignment: 'verticais dos prédios retas e horizonte nivelado',
    edgeCheck: 'reflexos limpos e neons sem estourar',
  },
  'minhocao-sunset': {
    label: 'fim de tarde urbano',
    avoid: 'céu estourado e silhuetas coladas no fundo',
    lines: 'silhuetas, sombras compridas e planos empilhados',
    alignment: 'horizonte nivelado e celular sem tombar',
    edgeCheck: 'céu preservado e sombras longas a favor',
  },
  'centro-shadows': {
    label: 'sombras e geometria urbana',
    avoid: 'sombras fechadas sem detalhe e verticais tortas',
    lines: 'diagonais, repetição e recortes entre luz e sombra',
    alignment: 'verticais e horizonte nivelados',
    edgeCheck: 'altas luzes sem estouro e sombras com textura',
  },
  'serra-trilha': {
    label: 'natureza e trilha',
    avoid: 'galhos cortados na borda, horizonte torto e altas luzes na neblina',
    lines: 'camadas de mata, neblina e primeiro plano natural',
    alignment: 'horizonte e camadas nivelados',
    edgeCheck: 'neblina/água sem estourar e lente limpa',
  },
  'praia-entardecer': {
    label: 'litoral e água',
    avoid: 'horizonte inclinado, areia/espuma estourada e respingos na lente',
    lines: 'linha do horizonte, faixas de água e recortes do costão',
    alignment: 'linha do horizonte paralela à borda',
    edgeCheck: 'água/areia sem estourar e lente sem respingos',
  },
};

const TIME_LIGHT_SHORT: Record<SpotBestTime, string> = {
  'Manhã Cedo': 'luz baixa e suave com sombras compridas',
  'Meio-Dia / Sombras': 'sol alto com sombras recortadas — use o contraste duro a favor',
  'Golden Hour': 'luz dourada rasante — assunto contra ou de lado para o sol',
  'Hora Azul': 'céu cobalto com luz artificial acendendo — equilibre o WB frio (~3600K)',
  Noite: 'luz artificial como fonte principal — firme a câmera e vigie o ISO',
  Chuva: 'piso molhado e cores saturadas — aproveite reflexos e proteja a lente',
};

const TIME_ANGLE_CUE: Record<SpotBestTime, string> = {
  'Manhã Cedo': 'aproveite a luz suave da manhã para modelar texturas sem sombras duras',
  'Meio-Dia / Sombras': 'use as sombras recortadas como grafismo e proteja as altas luzes',
  'Golden Hour': 'ponha o assunto contra ou de lado para o sol rasante para ganhar silhueta ou volume',
  'Hora Azul': 'equilibre o azul do céu com as luzes artificiais acendendo',
  Noite: 'use as luzes da cena como fonte principal e firme bem a câmera',
  Chuva: 'aproveite o piso molhado para dobrar reflexos e proteja a lente',
};

const TIME_CHECKLIST: Record<SpotBestTime, string> = {
  'Manhã Cedo': 'luz suave da manhã preservada',
  'Meio-Dia / Sombras': 'sombras recortadas e altas luzes protegidas',
  'Golden Hour': 'sol rasante sem estourar o céu',
  'Hora Azul': 'azul do céu preservado',
  Noite: 'pontos de luz nítidos e sem trepidação',
  Chuva: 'piso molhado sem respingos na lente',
};

const RECIPE_LIGHT_CUE: Record<SpotRecipeId, string> = {
  'raw-neutral': 'RAW neutro: preserve a faixa dinâmica e decida o contraste na edição.',
  'ricoh-gr-positive':
    'GR Positive: cor e contraste marcantes — atenção à saturação em cenas coloridas.',
  'ricoh-gr-hcbw':
    'GR Hi-Contrast B&W: contraste alto em P&B — decida o que vira preto e o que preserva textura.',
  'leica-m11-mono':
    'Leica M11 Mono: P&B de tons densos — proteja altas luzes e modele sombras.',
  'cinestill-800t':
    'CineStill 800T: look noturno de filme — proteja neons e altas luzes para não estourar.',
  'fuji-classic-chrome':
    'Classic Chrome: cor contida e contraste de filme — cuidado com vermelhos e saturação.',
  'fuji-classic-neg':
    'Classic Neg: verdes e sombras densos — acomode o ponto médio sem fechar o assunto.',
  'kodak-portra-400': 'Portra 400: tons suaves e cor natural — boa para pele e luz equilibrada.',
  'kodak-trix-400': 'Tri-X 400: P&B clássico com textura — pense em contraste e grão.',
  'fuji-velvia-50':
    'Velvia 50: cor densa e saturada — cuidado para não estourar verde, azul e areia.',
  'hasselblad-hncs':
    'HNCS: cor natural e transições limpas — boa para paisagem e arquitetura sob luz estável.',
};

const BIKE_FULL: Record<SpotBikeAccess, string> = {
  ciclovia:
    'Acesso de bike por ciclovia: deixe a bike fora do quadro e cuidado com ciclistas atravessando em exposições lentas.',
  pedalavel:
    'Acesso de bike pedalável: leve cadeado e evite o pico de fluxo se quiser o quadro limpo.',
  viagem:
    'Acesso de bike: destino de viagem — planeje ida e volta com folga e só pedale com trajeto garantido.',
};

const LENS_ATTENTION: Record<SpotLens, string> = {
  ultrawide: 'mantenha um passo de distância e o celular reto para não curvar o primeiro plano',
  wide: 'objetos colados na borda crescem rápido — limpe as margens antes de disparar',
  tele3x: 'o recorte comprime fundo e assunto: cuidado com sobreposição e trepidação',
};

const LENS_CHECKLIST: Record<SpotLens, string> = {
  ultrawide: 'lente 13mm sem dedos/objetos nas bordas e celular reto',
  wide: 'bordas do 24mm limpas e sem cortar o assunto',
  tele3x: 'celular firme no 69mm para não trepidar',
};

const BRACKETING_LABEL: Record<string, string> = {
  aeb3_1ev: 'AEB 3× ±1 EV',
  aeb3_2ev: 'AEB 3× ±2 EV',
  aeb5_1ev: 'AEB 5× ±1 EV',
};

const BW_RECIPES: readonly SpotRecipeId[] = [
  'ricoh-gr-hcbw',
  'leica-m11-mono',
  'kodak-trix-400',
];

interface StyleSignals {
  night: boolean;
  reflection: boolean;
  people: boolean;
  longExposure: boolean;
  architecture: boolean;
  nature: boolean;
  water: boolean;
  monochrome: boolean;
  astro: boolean;
  minimal: boolean;
  silhouette: boolean;
  lightAndShadow: boolean;
}

function analyzeSignals(spot: PhotoSpot): StyleSignals {
  const stylesText = normalizeForSignals(spot.photoStyles.join(' '));
  const allText = `${stylesText} ${normalizeForSignals(spot.compositionFocus)} ${normalizeForSignals(spot.shotIdea)}`;
  const recipeIsBw = BW_RECIPES.includes(spot.recommendedRecipeId);

  return {
    night:
      spot.bestTimes[0] === 'Noite' ||
      spot.bestTimes[0] === 'Hora Azul' ||
      spot.recommendedRecipeId === 'cinestill-800t' ||
      /noite|noturn|neon|hora azul|letreiro|luminos|farol|vida noturna/.test(allText),
    reflection: /reflex|espelh|poca|molhad|lamina d.?agua|espelho/.test(allText),
    people:
      /pessoa|pedestre|\bgente\b|multidao|passante|silhueta|retrato|\bfigura\b|\bmaos?\b|jogador|ciclista|corredor|skatista|surfista|pescador|bailarin|dancarin|vendedor|crianca|familia|street|\brua\b|movimento|\bacao\b|skate|\bsurf\b|corrida|\bdanca\b|feira|humano|fotojornalismo|documental|escala humana/.test(
        allText,
      ),
    longExposure: /longa exposi|rastro|panning|borr|fluxo|exposicao longa|rastros/.test(allText),
    architecture:
      /arquitet|fachada|predio|edificio|geometr|simetr|brutalis|\bponte\b|viaduto|torre|escada|coluna|moldura|patrimonio/.test(
        allText,
      ),
    nature:
      /natureza|\bmata\b|floresta|\bserra\b|trilha|neblina|nevoa|cachoeira|montanh|\bcampo\b|bosque|folha|parque|jardim|paisagem|seascape|costao/.test(
        allText,
      ),
    water: /seascape|praia|\bmar\b|onda|\bagua\b|\brio\b|lago|enseada|baia|costao|piscina/.test(
      allText,
    ),
    monochrome: recipeIsBw || /p&b|preto e branco|monocrom|alto contraste/.test(allText),
    astro: /astrofotografia|\bastro\b|via lactea|ceu estrelado/.test(allText),
    minimal: /minimalis|espaco negativo/.test(allText),
    silhouette: /silhueta|contraluz/.test(allText),
    lightAndShadow:
      /sombra|facho|feixe|luz filtrada|luz lateral|contraluz|claraboia|luz de|recorte de luz|trilhas de luz/.test(
        allText,
      ),
  };
}

function bracketingLabel(
  mode: PhotoSpot['cameraPatch']['bracketingMode'],
): string | undefined {
  return mode && mode !== 'off' ? BRACKETING_LABEL[mode] : undefined;
}

// ============================================================================
// Blocos do guia
// ============================================================================

function buildFocusCue(spot: PhotoSpot, seedBase: string): string {
  const focus = spot.compositionFocus.trim();
  const idea = sentence(spot.shotIdea);
  const styles = formatStyleList(spot.photoStyles);
  const templates = [
    `Assunto principal: ${sentence(focus)} Direção do clique: ${idea} Traduza a cena em ${styles}.`,
    `Coloque "${focus}" como centro da decisão. ${idea} Referência visual: ${styles}.`,
    `O clique pede ${sentence(focus)} Execute assim: ${idea} Linguagem visual: ${styles}.`,
    `Guie o olhar para ${sentence(focus)} ${idea} Estilo em jogo: ${styles}.`,
  ];
  return pick(templates, `${seedBase}:focus`);
}

function buildLightStyleCue(spot: PhotoSpot, signals: StyleSignals): string {
  if (signals.silhouette) {
    return 'Para silhueta, exponha para o fundo claro e deixe o assunto em contraluz.';
  }
  if (signals.night) {
    return 'Use as luzes da cena como fonte principal e não deixe o céu virar ruído.';
  }
  if (signals.reflection) {
    return 'Explore o reflexo como segunda fonte de luz para dobrar o brilho da cena.';
  }
  if (signals.monochrome) {
    return 'Pense em contraste tonal: luz e sombra pesam mais que a cor.';
  }
  if (signals.longExposure) {
    return 'Em exposição longa, apoio firme e timer mantêm as luzes estáveis.';
  }
  if (signals.water) {
    return 'Proteja as altas luzes da água e do céu para manter o degradê.';
  }
  if (signals.architecture) {
    return 'Use a direção da luz para revelar textura e volume das superfícies.';
  }
  if (signals.nature) {
    return 'Aproveite a luz filtrada para separar os planos da paisagem.';
  }
  return `Ajuste a luz para valorizar ${spot.photoStyles[0] ?? spot.compositionFocus}.`;
}

function buildLightCue(spot: PhotoSpot, signals: StyleSignals, seedBase: string): string {
  const timeList = spot.bestTimes
    .map((time) => `${time} (${TIME_LIGHT_SHORT[time]})`)
    .join('; ');
  const opening = pick(
    [
      `Luz recomendada — ${timeList}.`,
      `Melhores janelas — ${timeList}.`,
      `Horário-chave — ${timeList}.`,
    ],
    `${seedBase}:light`,
  );
  const styleCue = buildLightStyleCue(spot, signals);
  const recipeCue = RECIPE_LIGHT_CUE[spot.recommendedRecipeId];
  const extras: string[] = [];
  const bracket = bracketingLabel(spot.cameraPatch.bracketingMode);
  if (bracket) {
    extras.push(`${bracket} ativo ajuda a segurar as altas luzes.`);
  }
  if (typeof spot.cameraPatch.evCompensation === 'number') {
    extras.push(`Ponto de partida: EV ${formatEv(spot.cameraPatch.evCompensation)}.`);
  }
  const tail = extras.length > 0 ? ` ${extras.join(' ')}` : '';
  return `${opening} ${styleCue} ${recipeCue}${tail}`;
}

function buildStyleCaution(spot: PhotoSpot, signals: StyleSignals): string {
  const style = spot.photoStyles[0] ?? 'fotografia autoral';
  const second = spot.photoStyles[1] ?? style;
  if (signals.reflection) {
    return `em ${style}, limpe a superfície/reflexo para não duplicar distrações`;
  }
  if (signals.people) {
    return `em ${style}, evite cortar o sujeito na borda ou sobrepor pessoas no ponto de foco`;
  }
  if (signals.longExposure) {
    return `em ${style}, não deixe rastros e luzes roubarem o assunto principal`;
  }
  if (signals.minimal) {
    return `em ${style}, qualquer objeto intruso nas bordas quebra o espaço negativo`;
  }
  if (signals.architecture) {
    return `em ${style}, linhas tortas e cortes mal feitos chamam mais atenção que a textura`;
  }
  if (signals.nature) {
    return `em ${style}, folhas e galhos cortados na borda competem com a paisagem`;
  }
  return `em ${style}, mantenha ${second} legível sem poluir as bordas`;
}

function buildMovementCue(spot: PhotoSpot, signals: StyleSignals): string {
  const shutter = spot.cameraPatch.shutterSpeedSec;
  if (typeof shutter === 'number' && shutter >= 1) {
    return `Exposição longa de ${formatShutter(shutter)}: apoie o celular ou use timer e cuidado com pessoas/ciclistas virando rastro.`;
  }
  if (typeof shutter === 'number' && shutter >= 1 / 60) {
    return `Shutter lento (${formatShutter(shutter)}): procure apoio firme (mureta/corrimão) e dispare com timer para evitar trepidação.`;
  }
  if (typeof shutter === 'number' && shutter <= 1 / 1000) {
    return `Shutter rápido (${formatShutter(shutter)}) congela movimento: dispare no instante em que o assunto cruza a zona iluminada.`;
  }
  if (signals.astro) {
    return 'Céu escuro pede apoio firme/timer e ISO alto controlado; faça testes rápidos antes da longa.';
  }
  if (signals.people) {
    return 'Espere um sujeito isolado cruzar a zona de luz para dar escala e ponto focal antes de disparar.';
  }
  if (signals.reflection) {
    return 'Espere a água ou o piso acalmar para o reflexo ficar nítido e abaixe a câmera.';
  }
  if (signals.architecture) {
    return 'Cena mais estática: use o tempo para alinhar verticais e esperar o momento sem intrusos.';
  }
  return 'Cena mais estática: aproveite para ajustar o nível e repetir o enquadramento até as bordas ficarem limpas.';
}

function buildAttentionPoints(
  spot: PhotoSpot,
  guide: GuideCue,
  scene: SceneCue,
  signals: StyleSignals,
): string[] {
  const focus = sentence(spot.compositionFocus);
  const times = spot.bestTimes.join(' · ');
  const firstTime = spot.bestTimes[0]!;
  const mm = LENS_MM[spot.recommendedLens];
  const movement = buildMovementCue(spot, signals);
  const bike = BIKE_FULL[spot.bikeAccess];
  const styleCaution = buildStyleCaution(spot, signals);

  return [
    `Linhas e camadas: ${focus} Apoie-se em ${scene.lines}; ${guide.check}.`,
    `Luz e horário: priorize ${times}; ${TIME_ANGLE_CUE[firstTime]}.`,
    `Distrações e bordas: evite ${scene.avoid}; ${styleCaution}; no ${mm}, ${LENS_ATTENTION[spot.recommendedLens]}.`,
    `Movimento e acesso: ${movement} ${bike}`,
  ];
}

function buildPrimaryAngle(
  spot: PhotoSpot,
  guide: GuideCue,
  seedBase: string,
): SpotAngleSuggestion {
  const mm = LENS_MM[spot.recommendedLens];
  const focus = spot.compositionFocus.trim();
  const firstTime = spot.bestTimes[0]!;

  let opening: string;
  if (spot.recommendedLens === 'ultrawide') {
    opening = pick(
      [
        `Abaixe a câmera perto do chão e avance até quase tocar o primeiro plano, usando o 13mm para ampliar ${focus}.`,
        `Posicione-se a um passo do assunto e incline o 13mm de leve para cima, deixando ${focus} dominar o quadro.`,
      ],
      `${seedBase}:primary-open`,
    );
  } else if (spot.recommendedLens === 'wide') {
    const hasSnapFocus = spot.cameraPatch.focusDistanceMeters === 2.5;
    opening = hasSnapFocus
      ? pick(
          [
            `Fique a 2,5 m do assunto com o 24mm em Snap Focus e enquadre ${focus} na altura do peito.`,
            `Dê dois passos para trás, ative o Snap Focus em 2,5 m e enquadre ${focus} usando o 24mm na altura dos olhos.`,
          ],
          `${seedBase}:primary-open`,
        )
      : pick(
          [
            `Fique a cerca de 2,5 m do assunto e enquadre ${focus} usando o 24mm na altura do peito, sem inclinar o celular.`,
            `Dê dois passos para trás e enquadre ${focus} usando o 24mm na altura dos olhos, nivelando as verticais.`,
          ],
          `${seedBase}:primary-open`,
        );
  } else {
    opening = pick(
      [
        `Afaste-se e feche o quadro em 3× (69mm) para comprimir ${focus} contra o fundo, cortando o primeiro plano.`,
        `Mire o 69mm em ${focus} e aproxime o recorte até as bordas cortarem só o essencial.`,
      ],
      `${seedBase}:primary-open`,
    );
  }

  return {
    label: pick(PRIMARY_LABELS[spot.recommendedLens], `${seedBase}:primary-label`),
    lens: mm,
    instruction: `${opening} ${capitalizeFirst(sentence(guide.placement))} Em ${firstTime}, ${TIME_ANGLE_CUE[firstTime]}.`,
  };
}

function buildSecondaryAngle(
  spot: PhotoSpot,
  guide: GuideCue,
  scene: SceneCue,
  signals: StyleSignals,
  seedBase: string,
): SpotAngleSuggestion {
  const mm = LENS_MM[spot.recommendedLens];
  const focus = spot.compositionFocus.trim();
  const style0 = spot.photoStyles[0] ?? 'o tema do local';
  const labelSeed = `${seedBase}:secondary:${spot.recommendedGuide}:${spot.sceneId}`;

  const low: SpotAngleSuggestion = {
    label: pick(['Baixo ângulo', 'Câmera no chão', 'De baixo para cima'], `${labelSeed}:low`),
    lens: mm,
    instruction: `Agache ou apoie o celular perto do chão e dispare de baixo para cima com o ${mm}, colocando ${style0} em primeiro plano e deixando ${focus} recortar contra o fundo; não deixe o assunto encostar na borda superior.`,
  };
  const layers: SpotAngleSuggestion = {
    label: pick(
      ['Camadas em profundidade', 'Três planos empilhados', 'Frente, meio e fundo'],
      `${labelSeed}:layers`,
    ),
    lens: mm,
    instruction: `Recue dois passos para a lateral oposta à luz e empilhe três planos com o ${mm}: um elemento próximo na borda, ${focus} no meio e o fundo da cena; evite sobreposição que esconda o assunto.`,
  };
  const frame: SpotAngleSuggestion = {
    label: pick(
      ['Moldura em primeiro plano', 'Enquadramento em moldura', 'Olhar através da moldura'],
      `${labelSeed}:frame`,
    ),
    lens: mm,
    instruction: `Procure um elemento disponível no local (folhagem, pilar, grade ou vão) e fique logo atrás dele para emoldurar ${focus} usando o ${mm}; mantenha a moldura nas bordas, sem cobrir o assunto.`,
  };
  const diagonal: SpotAngleSuggestion = {
    label: pick(
      ['Diagonal e simetria', 'Eixo diagonal', 'Contrapeso em diagonal'],
      `${labelSeed}:diagonal`,
    ),
    lens: mm,
    instruction: `Desloque-se para a diagonal oposta e alinhe as linhas de ${focus} com a grade de ${guide.name} em ${mm}; dê um passo para o lado para cortar o excesso de fundo e equilibrar as massas.`,
  };
  const height: SpotAngleSuggestion = {
    label: pick(['Ângulo alto', 'De cima para baixo', 'Câmera elevada'], `${labelSeed}:height`),
    lens: mm,
    instruction: `Suba o celular acima da linha dos olhos e aponte levemente para baixo em ${mm} para separar ${focus} do entorno; corte o excesso de primeiro plano e não deixe o assunto tocar a borda inferior.`,
  };
  const reflection: SpotAngleSuggestion = {
    label: pick(
      ['Reflexo espelhado', 'Espelho d’água ou piso molhado', 'Simetria no reflexo'],
      `${labelSeed}:reflection`,
    ),
    lens: mm,
    instruction: `Abaixe a câmera até quase tocar o piso/água e use o ${mm} para dobrar ${focus} no reflexo; coloque a linha de espelho num terço e evite objetos ou sujeira cortando a simetria.`,
  };
  const wait: SpotAngleSuggestion = {
    label: pick(
      ['Espera na zona de luz', 'Silhueta passante', 'Gesto no enquadramento'],
      `${labelSeed}:wait`,
    ),
    lens: mm,
    instruction: `Escolha um ponto fixo com ${focus} ao fundo e espere um pedestre ou silhueta cruzar o facho de luz em ${mm}; dispare em sequência e deixe a figura respirar num dos terços, longe das bordas.`,
  };
  const lightShadow: SpotAngleSuggestion = {
    label: pick(
      ['Jogo de luz e sombra', 'Recorte de sombra', 'Luz lateral em camadas'],
      `${labelSeed}:light`,
    ),
    lens: mm,
    instruction: `Procure o ângulo em que a sombra ou a luz desenhe uma diagonal ao lado de ${focus} e use o ${mm} para preencher o quadro com os dois campos tonais; espere o assunto entrar na área iluminada.`,
  };

  const candidates: SpotAngleSuggestion[] = [];
  if (signals.reflection || (signals.water && spot.sceneId === 'praia-entardecer')) {
    candidates.push(reflection);
  }
  if (signals.people) candidates.push(wait);
  if (signals.lightAndShadow || signals.night || signals.silhouette) {
    candidates.push(lightShadow);
  }
  if (signals.architecture || spot.recommendedGuide === 'dynamic-symmetry') {
    candidates.push(diagonal);
  }
  if (signals.nature || signals.water || spot.sceneId === 'minhocao-sunset') {
    candidates.push(layers);
  }
  if (signals.minimal || spot.recommendedGuide === 'center' || spot.sceneId === 'serra-trilha') {
    candidates.push(height);
  }
  for (const fallback of [low, frame, layers]) {
    if (!candidates.includes(fallback)) candidates.push(fallback);
  }

  return pick(candidates, `${seedBase}:secondary-pick`);
}

function buildComplementaryAngle(
  spot: PhotoSpot,
  scene: SceneCue,
  seedBase: string,
): SpotAngleSuggestion {
  const mm = COMPLEMENTARY_MM[spot.recommendedLens];
  const focus = spot.compositionFocus.trim();
  const style1 = spot.photoStyles[1] ?? spot.photoStyles[0] ?? 'o tema do local';
  const seed = `${seedBase}:complementary:${spot.recommendedLens}:${spot.neighborhood}`;

  if (spot.recommendedLens === 'tele3x') {
    return {
      label: pick(
        ['Contexto em 24mm', 'Plano de ambiente em 24mm', 'Abertura de cena em 24mm'],
        `${seed}:label`,
      ),
      lens: mm,
      instruction: pick(
        [
          `Volte alguns passos e abra em 24mm para situar ${focus} no entorno de ${spot.neighborhood}; deixe o assunto menor no quadro e corte elementos que roubem o primeiro olhar.`,
          `Use o 24mm para abrir o entorno de ${spot.neighborhood} e mostrar ${focus} dentro da cena (${scene.label}); inclua uma faixa de contexto e mantenha o assunto num terço.`,
          `Recue e troque para o 24mm: mostre ${focus} junto ao contexto de ${spot.name}, com bordas limpas e sem repetir o recorte fechado do 69mm.`,
        ],
        `${seed}:instruction`,
      ),
    };
  }

  return {
    label: pick(
      [
        'Recorte de detalhe em 69mm',
        'Isolamento em 69mm (3×)',
        'Detalhe comprimido em 69mm',
        'Recorte gráfico em 69mm',
      ],
      `${seed}:label`,
    ),
    lens: mm,
    instruction: pick(
      [
        `Troque para o 69mm e feche o quadro num detalhe de ${focus} ou em ${style1}, preenchendo as bordas; deixe o entorno amplo de fora e firme o celular para evitar trepidação.`,
        `Saia do plano geral e use o 69mm para isolar ${style1} dentro de ${focus}: enquadre só o essencial, corte o entorno e apoie a câmera antes de disparar.`,
        `Com o 69mm (3×), comprima um detalhe de ${focus} e deixe ${style1} dominar o quadro; evite elementos soltos nas bordas e segure firme ou apoie a câmera.`,
      ],
      `${seed}:instruction`,
    ),
  };
}

function buildAngles(
  spot: PhotoSpot,
  guide: GuideCue,
  scene: SceneCue,
  signals: StyleSignals,
  seedBase: string,
): SpotAngleSuggestion[] {
  return [
    buildPrimaryAngle(spot, guide, seedBase),
    buildSecondaryAngle(spot, guide, scene, signals, seedBase),
    buildComplementaryAngle(spot, scene, seedBase),
  ];
}

function buildChecklist(
  spot: PhotoSpot,
  guide: GuideCue,
  scene: SceneCue,
  seedBase: string,
): string[] {
  const firstTime = spot.bestTimes[0]!;
  const style0 = spot.photoStyles[0] ?? 'assunto principal';
  const subject = shortenPhrase(spot.compositionFocus, 54);
  const alignmentLabel = pick(['Alinhamento', 'Horizonte e eixo', 'Nível'], `${seedBase}:align`);
  const focusLabel = pick(['Ponto de foco', 'Foco e assunto', 'Nitidez'], `${seedBase}:focus-check`);
  const edgeLabel = pick(['Bordas e luz', 'Margens e exposição', 'Corte e luz'], `${seedBase}:edge`);

  return [
    `${alignmentLabel}: ${scene.alignment}; ${guide.checklist}.`,
    `${focusLabel}: trave a nitidez em "${subject}" e confira ${style0} antes de disparar.`,
    `${edgeLabel}: ${scene.edgeCheck}; ${TIME_CHECKLIST[firstTime]}; ${LENS_CHECKLIST[spot.recommendedLens]}.`,
  ];
}

function buildVisualReferenceNote(
  spot: PhotoSpot,
  scene: SceneCue,
  seedBase: string,
): string {
  const style = spot.photoStyles[0] ?? 'o tema do local';
  const templates = [
    `Cena de referência: ${spot.sceneId} (${scene.label}) · use como base de luz e enquadramento, não como cópia do local; adapte para "${style}".`,
    `Cena de referência: ${spot.sceneId} (${scene.label}) · base de luz e enquadramento para "${style}", não como cópia do local.`,
  ];
  return pick(templates, `${seedBase}:reference`);
}

// ============================================================================
// API pública
// ============================================================================

export function buildSpotVisualGuide(spot: PhotoSpot): SpotVisualGuide {
  const guide = GUIDE_CUES[spot.recommendedGuide];
  const scene = SCENE_CUES[spot.sceneId];
  const signals = analyzeSignals(spot);
  const seedBase = [
    spot.id,
    spot.zone,
    spot.recommendedLens,
    spot.recommendedGuide,
    spot.sceneId,
    spot.bestTimes.join('+'),
  ].join('|');

  return {
    focusCue: buildFocusCue(spot, seedBase),
    attentionPoints: buildAttentionPoints(spot, guide, scene, signals),
    angles: buildAngles(spot, guide, scene, signals, seedBase),
    compositionChecklist: buildChecklist(spot, guide, scene, seedBase),
    lightCue: buildLightCue(spot, signals, seedBase),
    visualReferenceNote: buildVisualReferenceNote(spot, scene, seedBase),
  };
}
