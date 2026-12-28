/**
 * Obtura — Atlas Fotográfico & Portfólio de Locais (110 Locais de São Paulo + 20 Expansão Brasil).
 *
 * 130 localidades reais com melhores horários, acesso de bike, estilos fotográficos,
 * foco de composição, ideia de clique autoral e preset 1-toque pronto para o Visor Pro.
 */

import type { CompositionGuide, ManualCameraSettings } from '../camera/presets.ts';
import { SP_CAPITAL_EXTENDED_SPOTS } from './catalog/spCapitalExtended.ts';
import { LITORAL_SP_SPOTS } from './catalog/litoralSp.ts';
import { INTERIOR_SP_SPOTS } from './catalog/interiorSp.ts';
import { BRASIL_EXTENDED_SPOTS } from './catalog/brasilExtended.ts';

export type SpotRegion = 'sp-capital' | 'litoral-sp' | 'interior-sp' | 'sp-entorno' | 'brasil';

export type SpotZone =
  | 'Centro Histórico'
  | 'Av. Paulista & Jardins'
  | 'Minhocão, Santa Cecília & Barra Funda'
  | 'Liberdade, Bixiga & Aclimação'
  | 'Vila Madalena, Pinheiros & Faria Lima'
  | 'Ibirapuera, Vila Mariana & Zona Sul'
  | 'Zona Leste & Ipiranga'
  | 'Zona Norte & Cantareira'
  | 'Trilhas & Litoral SP (Entorno)'
  | 'Litoral Norte SP'
  | 'Baixada Santista & Litoral Sul SP'
  | 'Interior SP — Serras & Mantiqueira'
  | 'Interior SP — Trilhas, Rios & Histórico'
  | 'Brasil — Expansão'
  | 'Brasil — Sudeste & Rio'
  | 'Brasil — Nordeste & Praias'
  | 'Brasil — Sul, Centro-Oeste & Norte';

export const SPOT_ZONES: readonly SpotZone[] = [
  'Centro Histórico',
  'Av. Paulista & Jardins',
  'Minhocão, Santa Cecília & Barra Funda',
  'Liberdade, Bixiga & Aclimação',
  'Vila Madalena, Pinheiros & Faria Lima',
  'Ibirapuera, Vila Mariana & Zona Sul',
  'Zona Leste & Ipiranga',
  'Zona Norte & Cantareira',
  'Trilhas & Litoral SP (Entorno)',
  'Litoral Norte SP',
  'Baixada Santista & Litoral Sul SP',
  'Interior SP — Serras & Mantiqueira',
  'Interior SP — Trilhas, Rios & Histórico',
  'Brasil — Expansão',
  'Brasil — Sudeste & Rio',
  'Brasil — Nordeste & Praias',
  'Brasil — Sul, Centro-Oeste & Norte',
];

export type SpotBestTime =
  | 'Manhã Cedo'
  | 'Meio-Dia / Sombras'
  | 'Golden Hour'
  | 'Hora Azul'
  | 'Noite'
  | 'Chuva';

export type SpotBikeAccess = 'ciclovia' | 'pedalavel' | 'viagem';

export type SpotDifficulty =
  | 'zero'
  | 'iniciante'
  | 'intermediario'
  | 'avancado'
  | 'pro';

export type SpotRecommendedLens = 'ultrawide' | 'wide' | 'tele3x';

export type SpotRecipeId =
  | 'raw-neutral'
  | 'ricoh-gr-positive'
  | 'ricoh-gr-hcbw'
  | 'leica-m11-mono'
  | 'cinestill-800t'
  | 'fuji-classic-chrome'
  | 'fuji-classic-neg'
  | 'kodak-portra-400'
  | 'kodak-trix-400'
  | 'fuji-velvia-50'
  | 'hasselblad-hncs';

export const VALID_SPOT_RECIPE_IDS: readonly SpotRecipeId[] = [
  'raw-neutral',
  'ricoh-gr-positive',
  'ricoh-gr-hcbw',
  'leica-m11-mono',
  'cinestill-800t',
  'fuji-classic-chrome',
  'fuji-classic-neg',
  'kodak-portra-400',
  'kodak-trix-400',
  'fuji-velvia-50',
  'hasselblad-hncs',
];

export type SpotSceneId =
  | 'paulista-neon'
  | 'minhocao-sunset'
  | 'centro-shadows'
  | 'serra-trilha'
  | 'praia-entardecer';

export interface PhotoSpot {
  id: string;
  name: string;
  neighborhood: string;
  zone: SpotZone;
  region: SpotRegion;
  bestTimes: SpotBestTime[];
  bikeAccess: SpotBikeAccess;
  difficulty: SpotDifficulty;
  photoStyles: string[];
  compositionFocus: string;
  shotIdea: string;
  recommendedLens: SpotRecommendedLens;
  recommendedRecipeId: SpotRecipeId;
  recommendedGuide: CompositionGuide;
  sceneId: SpotSceneId;
  cameraPatch: Partial<ManualCameraSettings>;
  xp: number;
}

interface SpotSeed {
  id: string;
  name: string;
  neighborhood: string;
  bestTimes: SpotBestTime[];
  bikeAccess: SpotBikeAccess;
  difficulty: SpotDifficulty;
  photoStyles: string[];
  compositionFocus: string;
  shotIdea: string;
  recommendedLens: SpotRecommendedLens;
  recommendedRecipeId: SpotRecipeId;
  recommendedGuide: CompositionGuide;
  sceneId: SpotSceneId;
  xp?: number;
  patchOverride?: Partial<ManualCameraSettings>;
}

function buildSpotPatch(seed: SpotSeed): Partial<ManualCameraSettings> {
  const isNight =
    seed.bestTimes[0] === 'Noite' ||
    seed.bestTimes[0] === 'Hora Azul' ||
    seed.recommendedRecipeId === 'cinestill-800t';
  const isBw =
    seed.recommendedRecipeId === 'ricoh-gr-hcbw' ||
    seed.recommendedRecipeId === 'leica-m11-mono' ||
    seed.recommendedRecipeId === 'kodak-trix-400';
  const isNature =
    seed.sceneId === 'serra-trilha' || seed.sceneId === 'praia-entardecer';

  const base: Partial<ManualCameraSettings> = {
    lensId: seed.recommendedLens,
    dualCamEnabled: false,
    iso: isNight ? 800 : 100,
    shutterSpeedSec: isNight
      ? 1 / 60
      : seed.recommendedLens === 'tele3x'
        ? 1 / 250
        : 1 / 500,
    evCompensation: isNight ? -0.7 : isBw ? -0.7 : -0.3,
    focusDistanceMeters:
      seed.recommendedLens === 'wide' && !isNight && !isNature ? 2.5 : 'auto',
    whiteBalanceKelvin: isNight ? 3600 : isNature ? 5800 : 5400,
    whiteBalanceTint: isNight ? -3 : 0,
    captureFormat: 'raw+jpeg',
    resolutionMode:
      seed.recommendedLens === 'wide' && !isNight && isBw ? '50mp' : 'standard',
    bracketingMode: isNature && seed.difficulty !== 'zero' ? 'aeb3_1ev' : 'off',
    oisEnabled: seed.recommendedLens !== 'ultrawide',
    lutId: seed.recommendedRecipeId,
    aspectRatio: isNight ? '16:9' : isNature ? '3:2' : '4:3',
  };

  return {
    ...base,
    ...seed.patchOverride,
  };
}

function defaultXpForDifficulty(difficulty: SpotDifficulty, region: SpotRegion): number {
  const baseByDiff: Record<SpotDifficulty, number> = {
    zero: 50,
    iniciante: 65,
    intermediario: 85,
    avancado: 105,
    pro: 130,
  };
  const bonus = region === 'brasil' ? 30 : region === 'sp-entorno' ? 15 : 0;
  return baseByDiff[difficulty] + bonus;
}

function makeZoneSpots(
  zone: SpotZone,
  region: SpotRegion,
  seeds: SpotSeed[],
): PhotoSpot[] {
  return seeds.map((seed) => ({
    id: seed.id,
    name: seed.name,
    neighborhood: seed.neighborhood,
    zone,
    region,
    bestTimes: seed.bestTimes,
    bikeAccess: seed.bikeAccess,
    difficulty: seed.difficulty,
    photoStyles: seed.photoStyles,
    compositionFocus: seed.compositionFocus,
    shotIdea: seed.shotIdea,
    recommendedLens: seed.recommendedLens,
    recommendedRecipeId: seed.recommendedRecipeId,
    recommendedGuide: seed.recommendedGuide,
    sceneId: seed.sceneId,
    cameraPatch: buildSpotPatch(seed),
    xp: seed.xp ?? defaultXpForDifficulty(seed.difficulty, region),
  }));
}

// ============================================================================
// 1. CENTRO HISTÓRICO (22 spots)
// ============================================================================
const CENTRO_SPOTS = makeZoneSpots('Centro Histórico', 'sp-capital', [
  {
    id: 'sp-viaduto-do-cha',
    name: 'Viaduto do Chá',
    neighborhood: 'Centro',
    bestTimes: ['Meio-Dia / Sombras', 'Golden Hour', 'Chuva'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Rua P&B', 'Arquitetura Brutalista', 'Silhuetas'],
    compositionFocus: 'Diagonais de concreto e escala humana sobre o vale',
    shotIdea:
      'Enquadre o fluxo de pedestres cruzando a grade metálica com o Theatro Municipal ao fundo e -0.7 EV para cortar as sombras.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'ricoh-gr-hcbw',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-copan',
    name: 'Edifício Copan',
    neighborhood: 'República',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Geometria Abstrata', 'Arquitetura Modernista', 'Minimalismo'],
    compositionFocus: 'Ritmo ondulado de brises e preenchimento total do quadro',
    shotIdea:
      'Aponte a 69mm (3x) para as curvas dos brises de Niemeyer até virarem pura textura gráfica, procurando uma única janela aberta para quebrar o padrão.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'leica-m11-mono',
    recommendedGuide: 'golden-spiral',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-martinelli',
    name: 'Edifício Martinelli',
    neighborhood: 'Centro',
    bestTimes: ['Golden Hour', 'Hora Azul'],
    bikeAccess: 'pedalavel',
    difficulty: 'intermediario',
    photoStyles: ['Arquitetura Histórica', 'Skyline Urbano', 'Editorial'],
    compositionFocus: 'Moldura arquitetônica com cúpulas e arranha-céus atrás',
    shotIdea:
      'Explore os contrastes entre a fachada salmão clássica e os vidros modernos vizinhos na luz rasante do fim da tarde.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-classic-chrome',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-farol-santander',
    name: 'Farol Santander (Banespão)',
    neighborhood: 'Centro',
    bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
    bikeAccess: 'pedalavel',
    difficulty: 'iniciante',
    photoStyles: ['Skyline 360°', 'Arquitetura Art Déco', 'Perspectiva Aérea'],
    compositionFocus: 'Camadas urbanas em profundidade do mirante',
    shotIdea:
      'Do topo na Hora Azul, use a 69mm (3x) para comprimir o mar de prédios de São Paulo com janelas acendendo sob o céu cobalto.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'cinestill-800t',
    recommendedGuide: 'thirds',
    sceneId: 'paulista-neon',
  },
  {
    id: 'sp-theatro-municipal',
    name: 'Theatro Municipal de São Paulo',
    neighborhood: 'República',
    bestTimes: ['Hora Azul', 'Noite', 'Chuva'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Arquitetura Clássica', 'Noturna Dramática', 'Reflexos'],
    compositionFocus: 'Simetria frontal e reflexo na calçada molhada',
    shotIdea:
      'Na Hora Azul, posicione-se na escadaria frontal para equilibrar o dourado iluminado da fachada contra o azul profundo do céu.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'fuji-classic-neg',
    recommendedGuide: 'center',
    sceneId: 'paulista-neon',
  },
  {
    id: 'sp-vale-anhangabau',
    name: 'Vale do Anhangabaú',
    neighborhood: 'Centro',
    bestTimes: ['Meio-Dia / Sombras', 'Golden Hour', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'zero',
    photoStyles: ['Street Skate & Dança', 'Reflexos nos Jatos d’Água', 'Espaço Negativo'],
    compositionFocus: 'Espelhamento no piso úmido com silhuetas de skatistas',
    shotIdea:
      'Vire o S24 quase encostado nas poças dos jatos d’água para espelhar os prédios históricos com skatistas em 1/1000s.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'ricoh-gr-positive',
    recommendedGuide: 'thirds',
    sceneId: 'centro-shadows',
    patchOverride: { shutterSpeedSec: 1 / 1000 },
  },
  {
    id: 'sp-praca-da-se',
    name: 'Praça da Sé & Catedral',
    neighborhood: 'Sé',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Fotojornalismo', 'Arquitetura Neogótica', 'Rua Documental'],
    compositionFocus: 'Primeiro plano humano com torres verticais ao fundo',
    shotIdea:
      'Trabalhe nas primeiras horas da manhã para capturar feixes de luz passando pelas palmeiras em direção às portas da catedral.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'kodak-trix-400',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-patio-do-colegio',
    name: 'Pátio do Colégio',
    neighborhood: 'Centro',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
    bikeAccess: 'pedalavel',
    difficulty: 'zero',
    photoStyles: ['Minimalismo', 'Arquitetura Colonial', 'Sombras Gráficas'],
    compositionFocus: 'Paredão branco como espaço negativo para figuras solitárias',
    shotIdea:
      'Use a fachada branca limpa sob sol forte como tela em branco, esperando um único pedestre cruzar projetando sombra nítida.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-classic-chrome',
    recommendedGuide: 'thirds',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-galeria-do-rock',
    name: 'Galeria do Rock',
    neighborhood: 'República',
    bestTimes: ['Meio-Dia / Sombras', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Geometria em Espiral', 'Cultura Urbana', 'Retrato Documental'],
    compositionFocus: 'Curvas internas dos andares vistas de baixo para cima',
    shotIdea:
      'No átrio central, olhe para cima com a 13mm ultra-angular alinhando os balcões curvos em espiral com o movimento nos andares.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'kodak-trix-400',
    recommendedGuide: 'golden-spiral',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-galeria-metropole',
    name: 'Galeria Metrópole',
    neighborhood: 'República',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Arquitetura Modernista', 'Luz de Claraboia', 'Cafés & Cotidiano'],
    compositionFocus: 'Enquadramento interno por rampas e cobogós',
    shotIdea:
      'Aproveite a luz difusa que cai do jardim interno sobre os pisos de pedra portuguesa para composições em camadas nos 3 andares.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-classic-chrome',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-edificio-italia',
    name: 'Edifício Itália (Terraço)',
    neighborhood: 'República',
    bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Skyline Cinematográfico', 'Hora Azul', 'Arquitetura'],
    compositionFocus: 'Curva do Copan vista do alto em contraste com o pôr do sol',
    shotIdea:
      'Enquadre o Copan em primeiro plano aéreo com as avenidas acendendo no horizonte durante os 20 minutos da Hora Azul.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'cinestill-800t',
    recommendedGuide: 'thirds',
    sceneId: 'paulista-neon',
  },
  {
    id: 'sp-praca-roosevelt',
    name: 'Praça Roosevelt',
    neighborhood: 'Consolação',
    bestTimes: ['Golden Hour', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Skate & Ação', 'Concreto & Sombras', 'Noite Urbana'],
    compositionFocus: 'Ação congelada contra geometria de concreto e prédios',
    shotIdea:
      'Agache perto das rampas com a 13mm em 1/1000s para capturar skatistas voando contra os edifícios iluminados ao fundo.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'ricoh-gr-positive',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'minhocao-sunset',
    patchOverride: { shutterSpeedSec: 1 / 1000 },
  },
  {
    id: 'sp-viaduto-santa-ifigenia',
    name: 'Viaduto Santa Ifigênia',
    neighborhood: 'Centro',
    bestTimes: ['Manhã Cedo', 'Golden Hour', 'Chuva'],
    bikeAccess: 'pedalavel',
    difficulty: 'iniciante',
    photoStyles: ['Simetria Art Nouveau', 'Rua Movimentada', 'P&B Clássico'],
    compositionFocus: 'Ponto de fuga central com arcos metálicos e pedestres',
    shotIdea:
      'Centralize nos arcos de ferro belga com o Mosteiro de São Bento no fundo, usando 69mm para comprimir o mar de pedestres.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'kodak-trix-400',
    recommendedGuide: 'center',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-mercadao',
    name: 'Mercado Municipal (Mercadão)',
    neighborhood: 'Centro',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
    bikeAccess: 'pedalavel',
    difficulty: 'iniciante',
    photoStyles: ['Cores & Texturas', 'Vitrais & Luz', 'Gastronomia Documental'],
    compositionFocus: 'Fachos de luz dos vitrais sobre pilhas geométricas de frutas',
    shotIdea:
      'Suba ao mezanino para captar o ritmo das bancas coloridas banhadas pelos feixes de sol que atravessam os vitrais altos.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-estacao-da-luz',
    name: 'Estação da Luz',
    neighborhood: 'Luz',
    bestTimes: ['Manhã Cedo', 'Golden Hour', 'Chuva'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Ferrovia & Movimento', 'Luz de Catedral', 'Fotojornalismo'],
    compositionFocus: 'Feixes diagonais de luz cortando o hall metálico e trens',
    shotIdea:
      'Na passarela sobre os trilhos, use 1/15s apoiado no corrimão para borrar o trem chegando enquanto a estrutura vitoriana permanece cravada.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-classic-neg',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
    patchOverride: { shutterSpeedSec: 1 / 15, iso: 200 },
  },
  {
    id: 'sp-pinacoteca',
    name: 'Pinacoteca de São Paulo',
    neighborhood: 'Luz',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
    bikeAccess: 'ciclovia',
    difficulty: 'zero',
    photoStyles: ['Arquitetura Tijolo & Vidro', 'Simetria', 'Minimalismo'],
    compositionFocus: 'Tijolos aparentes, passarelas metálicas e luz zenital',
    shotIdea:
      'Explore os pátios internos onde a luz natural desenha quadrados nítidos sobre o tijolo descascado e o aço contemporâneo.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'center',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-parque-da-luz',
    name: 'Parque da Luz',
    neighborhood: 'Luz',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'zero',
    photoStyles: ['Natureza Urbana', 'Esculturas & Luz Filtrada', 'Retrato'],
    compositionFocus: 'Moldura natural de copas centenárias ao redor de esculturas',
    shotIdea:
      'Chegue cedo para pegar o sol baixo filtrando entre as árvores antigas e iluminando as esculturas e o coreto de ferro.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'sp-largo-sao-bento',
    name: 'Largo São Bento',
    neighborhood: 'Centro',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
    bikeAccess: 'pedalavel',
    difficulty: 'iniciante',
    photoStyles: ['Rua Documental', 'Arquitetura Sacra', 'Contraste Forte'],
    compositionFocus: 'Pombos, pedestres e arcos do mosteiro em camadas',
    shotIdea:
      'Use o largo aberto como palco de luz na manhã, capturando o contraste entre a imponência do mosteiro e o cotidiano apressado.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'ricoh-gr-hcbw',
    recommendedGuide: 'thirds',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-rua-25-de-marco',
    name: 'Rua 25 de Março',
    neighborhood: 'Centro',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
    bikeAccess: 'pedalavel',
    difficulty: 'avancado',
    photoStyles: ['Caos Urbano & Cores', 'Fotojornalismo', 'Snap Focus 2.5m'],
    compositionFocus: 'Densidade humana em camadas sem perder um ponto focal claro',
    shotIdea:
      'Com Snap Focus em 2,5m e 1/500s, isole gestos, cargas e cores vibrantes no meio da multidão mantendo um sujeito bem iluminado.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'ricoh-gr-positive',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-praca-das-artes',
    name: 'Praça das Artes',
    neighborhood: 'Centro',
    bestTimes: ['Meio-Dia / Sombras', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Brutalismo Contemporâneo', 'Geometria Pura', 'P&B Alto Contraste'],
    compositionFocus: 'Volumes de concreto pigmentado recortando o céu em retângulos',
    shotIdea:
      'Olhe para cima nos pátios internos onde os blocos suspensos de concreto emolduram o céu e projetam sombras geométricas perfeitas.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'leica-m11-mono',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-sesc-24-de-maio',
    name: 'Sesc 24 de Maio',
    neighborhood: 'República',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Arquitetura Paulo Mendes da Rocha', 'Rampas & Movimento', 'Silhuetas'],
    compositionFocus: 'Diagonais das rampas contínuas com silhuetas de visitantes',
    shotIdea:
      'Nas rampas de concreto, espere alguém subir sozinho recortado pela luz lateral e alinhe a inclinação com a Simetria Dinâmica.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'ricoh-gr-hcbw',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-biblioteca-mario-de-andrade',
    name: 'Biblioteca Mário de Andrade',
    neighborhood: 'República',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Arquitetura Art Déco', 'Leitura & Cotidiano', 'Praça Arborizada'],
    compositionFocus: 'Verticais simétricas da torre Art Déco emolduradas pelas árvores da Praça Dom José Gaspar',
    shotIdea:
      'Fotografe a fachada clássica através das copas e bancos da praça, capturando a calma literária no coração do Centro.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-classic-chrome',
    recommendedGuide: 'center',
    sceneId: 'centro-shadows',
  },
]);

// ============================================================================
// 2. AV. PAULISTA & JARDINS (12 spots)
// ============================================================================
const PAULISTA_SPOTS = makeZoneSpots('Av. Paulista & Jardins', 'sp-capital', [
  {
    id: 'sp-masp-vao-livre',
    name: 'Vão Livre do MASP',
    neighborhood: 'Bela Vista',
    bestTimes: ['Meio-Dia / Sombras', 'Golden Hour', 'Chuva'],
    bikeAccess: 'ciclovia',
    difficulty: 'zero',
    photoStyles: ['Brutalismo Ícone', 'Cor Única (Vermelho)', 'Street SP'],
    compositionFocus: 'Pórticos vermelhos enquadrando a cidade e pedestres em escala',
    shotIdea:
      'Abaixe-se na extremidade do vão para fazer os pilares vermelhos criarem uma moldura monumental sobre o skyline da 9 de Julho.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'ricoh-gr-positive',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-mirante-sesc-paulista',
    name: 'Mirante do Sesc Paulista',
    neighborhood: 'Paraíso',
    bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Avenida em Perspectiva', 'Hora Azul', 'Longa Exposição Urbana'],
    compositionFocus: 'Linha guia central da Av. Paulista desaparecendo no horizonte',
    shotIdea:
      'Na Hora Azul, use a 69mm (3x) para comprimir o corredor luminoso de faróis e arranha-céus descendo toda a Paulista.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'cinestill-800t',
    recommendedGuide: 'center',
    sceneId: 'paulista-neon',
  },
  {
    id: 'sp-casa-das-rosas',
    name: 'Casa das Rosas',
    neighborhood: 'Bela Vista',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'zero',
    photoStyles: ['Contraste Antigo × Moderno', 'Jardins', 'Arquitetura'],
    compositionFocus: 'Casarão histórico em primeiro plano contra torres espelhadas atrás',
    shotIdea:
      'Use a 24mm no jardim das rosas para justapor o telhado clássico francês diretamente contra os espelhos modernos da Paulista.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-parque-trianon',
    name: 'Parque Trianon (Tenente Siqueira Campos)',
    neighborhood: 'Cerqueira César',
    bestTimes: ['Manhã Cedo', 'Chuva'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Mata Atlântica Urbana', 'Luz Filtrada', 'Pausa Silenciosa'],
    compositionFocus: 'Caminhos curvos da mata com prédios espiando entre as copas',
    shotIdea:
      'Após a chuva, capture o verde úmido e brilhante das folhas com os arranha-céus surgindo discretamente na névoa acima.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'golden-spiral',
    sceneId: 'serra-trilha',
  },
  {
    id: 'sp-ims-paulista',
    name: 'IMS Paulista',
    neighborhood: 'Consolação',
    bestTimes: ['Meio-Dia / Sombras', 'Golden Hour', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Vidro Translúcido', 'Silhuetas em Escadas Rolantes', 'Minimalismo'],
    compositionFocus: 'Silhuetas atravessando a fachada de vidro leitoso',
    shotIdea:
      'Fotografe visitantes subindo as escadas rolantes em silhueta contra a luz suave filtrada pela pele de vidro translúcido.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'leica-m11-mono',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-conjunto-nacional',
    name: 'Conjunto Nacional',
    neighborhood: 'Cerqueira César',
    bestTimes: ['Meio-Dia / Sombras', 'Hora Azul', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Modernismo', 'Rua & Vitrines', 'Luz de Galeria'],
    compositionFocus: 'Cúpula geodésica e rampa em curvas suaves',
    shotIdea:
      'Combine o teto geométrico da galeria com o movimento constante de leitores, cafés e passantes entrando pela Paulista.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'fuji-classic-chrome',
    recommendedGuide: 'center',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-japan-house',
    name: 'Japan House São Paulo',
    neighborhood: 'Paraíso',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
    bikeAccess: 'ciclovia',
    difficulty: 'zero',
    photoStyles: ['Minimalismo Japonês', 'Textura de Madeira Hinoki', 'Detalhe Arquitetônico'],
    compositionFocus: 'Ritmo vertical das ripas de madeira e luz limpa',
    shotIdea:
      'Aproxime-se em ângulo fechado para transformar a fachada de madeira encaixada de Kengo Kuma em um estudo de ritmo e calor.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'hasselblad-hncs',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-praca-do-ciclista',
    name: 'Praça do Ciclista',
    neighborhood: 'Consolação',
    bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Bike Culture SP', 'Panning Urbano', 'Noite Neon'],
    compositionFocus: 'Ciclistas cruzando o túnel luminoso de edifícios da Paulista',
    shotIdea:
      'Treine panning em 1/30s com ciclistas entrando na ciclovia central enquanto as luzes dos ônibus riscam o fundo.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'cinestill-800t',
    recommendedGuide: 'thirds',
    sceneId: 'paulista-neon',
    patchOverride: { shutterSpeedSec: 1 / 30, iso: 400 },
  },
  {
    id: 'sp-rua-augusta',
    name: 'Rua Augusta (Baixo & Alto)',
    neighborhood: 'Consolação',
    bestTimes: ['Hora Azul', 'Noite', 'Chuva'],
    bikeAccess: 'pedalavel',
    difficulty: 'avancado',
    photoStyles: ['Cyberpunk Paulistano', 'Neon & Chuva', 'Street Noturno'],
    compositionFocus: 'Camadas de letreiros luminosos, vitrines e silhuetas na ladeira',
    shotIdea:
      'Em noite de garoa, desça a ladeira usando 3500K e SP Neon / CineStill 800T expondo nos letreiros (-0.7 EV) com reflexos no asfalto.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'cinestill-800t',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'paulista-neon',
  },
  {
    id: 'sp-alameda-rocha-azevedo',
    name: 'Alameda Ministro Rocha Azevedo',
    neighborhood: 'Jardins',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'pedalavel',
    difficulty: 'iniciante',
    photoStyles: ['Túnel de Árvores', 'Retrato Ambiental', 'Cafés de Bairro'],
    compositionFocus: 'Perspectiva sombreada sob túnel verde com luz dourada ao fundo',
    shotIdea:
      'Use a 69mm (3x) para comprimir o corredor arborizado com pedestres caminhando entre fachadas residenciais e cafés.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'center',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-metro-consolacao',
    name: 'Metrô Consolação & Passarela',
    neighborhood: 'Consolação',
    bestTimes: ['Hora Azul', 'Noite', 'Chuva'],
    bikeAccess: 'ciclovia',
    difficulty: 'intermediario',
    photoStyles: ['Fluxo Urbano', 'Rastros de Farol', 'Noite Cinematográfica'],
    compositionFocus: 'Linhas luminosas do trânsito descendo a Consolação em contraste com o metrô',
    shotIdea:
      'Apoie o S24 na mureta de vidro do acesso para capturar 0.5s de rastros de ônibus enquanto passageiros sobem a escada.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'cinestill-800t',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'paulista-neon',
    patchOverride: { shutterSpeedSec: 0.5, iso: 100, oisEnabled: false },
  },
  {
    id: 'sp-parque-augusta',
    name: 'Parque Augusta',
    neighborhood: 'Consolação',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'zero',
    photoStyles: ['Contraste Verde × Prédios', 'Cotidiano Paulistano', 'Luz Dourada'],
    compositionFocus: 'Céu emoldurado pelo bosque cercado de espigões',
    shotIdea:
      'Do gramado aberto, use a 13mm olhando em diagonal para unir pessoas descansando sob árvores ao paredão de prédios do Centro.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
]);

// ============================================================================
// 3. MINHOCÃO, SANTA CECÍLIA & BARRA FUNDA (12 spots)
// ============================================================================
const MINHOCAO_SPOTS = makeZoneSpots(
  'Minhocão, Santa Cecília & Barra Funda',
  'sp-capital',
  [
    {
      id: 'sp-elevado-minhocao',
      name: 'Elevado Minhocão (João Goulart)',
      neighborhood: 'Santa Cecília',
      bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Bike & Panning', 'Empenas & Grafite', 'Street Cinema'],
      compositionFocus: 'Cânion de prédios com ciclistas recortados no sol rasante',
      shotIdea:
        'Aos sábados ou domingos às 17h, use Snap Focus 2,5m para capturar ciclistas e corredores cruzando fachos de sol entre os edifícios colados ao elevado.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'ricoh-gr-positive',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-largo-do-arouche',
      name: 'Largo do Arouche',
      neighborhood: 'República',
      bestTimes: ['Manhã Cedo', 'Golden Hour', 'Noite'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Mercado de Flores', 'Bistrôs Históricos', 'Cores de Bairro'],
      compositionFocus: 'Camadas de flores coloridas em primeiro plano com arquitetura vintage',
      shotIdea:
        'Fotografe as bancas de flores pela manhã com luz lateral suave e o clima clássico dos letreiros antigos ao fundo.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-classic-neg',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-memorial-america-latina',
      name: 'Memorial da América Latina',
      neighborhood: 'Barra Funda',
      bestTimes: ['Meio-Dia / Sombras', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'zero',
      photoStyles: ['Minimalismo Niemeyer', 'Espaço Negativo', 'Curvas Brancas'],
      compositionFocus: 'Curvas brancas monumentais contra céu azul intenso ou P&B',
      shotIdea:
        'Posicione uma única pessoa perto da Mão ou da passarela de concreto para enfatizar a escala monumental das curvas brancas.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'leica-m11-mono',
      recommendedGuide: 'golden-spiral',
      sceneId: 'centro-shadows',
    },
    {
      id: 'sp-praca-marechal-deodoro',
      name: 'Praça Marechal Deodoro',
      neighborhood: 'Santa Cecília',
      bestTimes: ['Meio-Dia / Sombras', 'Noite'],
      bikeAccess: 'ciclovia',
      difficulty: 'intermediario',
      photoStyles: ['Embaixo do Viaduto', 'Brutalismo Noir', 'Street P&B'],
      compositionFocus: 'Pilares gigantescos criando túneis de sombra e luz',
      shotIdea:
        'Explore a perspectiva abaixo do Minhocão onde fachos estreitos de luz cortam a penumbra sob os pilares de concreto.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'ricoh-gr-hcbw',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'centro-shadows',
    },
    {
      id: 'sp-parque-agua-branca',
      name: 'Parque da Água Branca',
      neighborhood: 'Barra Funda',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'zero',
      photoStyles: ['Arquitetura Rural Paulista', 'Natureza & Animais', 'Feira Orgânica'],
      compositionFocus: 'Luz filtrada entre árvores sobre construções normandas e galinhas soltas',
      shotIdea:
        'Vá cedo no fim de semana para capturar a atmosfera nostálgica das alamedas de terra, areia e pavilhões antigos.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-sesc-pompeia',
      name: 'Sesc Pompeia',
      neighborhood: 'Pompeia',
      bestTimes: ['Meio-Dia / Sombras', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Arquitetura Lina Bo Bardi', 'Brutalismo & Vermelho', 'Cotidiano Cultural'],
      compositionFocus: 'Passarelas aéreas cruzadas e janelas-buraco icônicas',
      shotIdea:
        'Olhe para cima entre as duas torres de concreto para criar um X dramático com as passarelas aéreas contra o céu limpo.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'ricoh-gr-positive',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'centro-shadows',
    },
    {
      id: 'sp-casa-das-caldeiras',
      name: 'Casa das Caldeiras',
      neighborhood: 'Água Branca',
      bestTimes: ['Golden Hour', 'Hora Azul'],
      bikeAccess: 'ciclovia',
      difficulty: 'intermediario',
      photoStyles: ['Patrimônio Industrial', 'Tijolos & Chaminés', 'Contraste Histórico'],
      compositionFocus: 'Chaminés verticais recortando o pôr do sol urbano',
      shotIdea:
        'Enquadre as chaminés industriais de tijolo vermelho contra o céu alaranjado e os prédios contemporâneos da Francisco Matarazzo.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-classic-neg',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-viaduto-antartica',
      name: 'Viaduto Antártica',
      neighborhood: 'Barra Funda',
      bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
      bikeAccess: 'pedalavel',
      difficulty: 'avancado',
      photoStyles: ['Ferrovia & Horizonte', 'Pôr do Sol Industrial', 'Longa Exposição'],
      compositionFocus: 'Linhas convergentes dos trilhos da CPTM sob céu dourado',
      shotIdea:
        'Da calçada superior, use a 69mm para empilhar os trilhos, catenárias e trens passando sob a luz baixa da Zona Oeste.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'cinestill-800t',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'paulista-neon',
    },
    {
      id: 'sp-oficina-oswald-de-andrade',
      name: 'Oficina Cultural Oswald de Andrade',
      neighborhood: 'Bom Retiro',
      bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
      bikeAccess: 'pedalavel',
      difficulty: 'iniciante',
      photoStyles: ['Arquitetura Eclética', 'Pátio Interno', 'Retrato Editorial'],
      compositionFocus: 'Arcos, escadarias de madeira e janelas altas com luz suave',
      shotIdea:
        'Aproveite o pátio central e os corredores antigos banhados por luz lateral natural para retratos e estudos geométricos.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'center',
      sceneId: 'centro-shadows',
    },
    {
      id: 'sp-rua-jose-paulino',
      name: 'Rua José Paulino (Bom Retiro)',
      neighborhood: 'Bom Retiro',
      bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
      bikeAccess: 'pedalavel',
      difficulty: 'intermediario',
      photoStyles: ['Cultura Coreana & Moda', 'Rua Viva', 'Cores & Placas'],
      compositionFocus: 'Tipografia bilíngue, manequins e entregas rápidas em camadas',
      shotIdea:
        'Caminhe com Snap Focus 2,5m capturando o encontro entre letreiros coreanos, carregadores de tecidos e cafés do bairro.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-classic-chrome',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-estacao-julio-prestes',
      name: 'Estação Júlio Prestes / Sala São Paulo',
      neighborhood: 'Campos Elíseos',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'pedalavel',
      difficulty: 'iniciante',
      photoStyles: ['Arquitetura Monumental', 'Colunatas & Simetria', 'P&B Clássico'],
      compositionFocus: 'Repetição de colunas clássicas e claraboia da plataforma',
      shotIdea:
        'Use a sequência de colunas monumentais do saguão e dos arcos externos para criar perspectiva infinita com uma pessoa no eixo.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'leica-m11-mono',
      recommendedGuide: 'center',
      sceneId: 'centro-shadows',
    },
    {
      id: 'sp-largo-padre-pericles',
      name: 'Largo Padre Péricles',
      neighborhood: 'Perdizes / Barra Funda',
      bestTimes: ['Golden Hour', 'Noite'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Bairro Paulistano', 'Luz Dourada', 'Cotidiano'],
      compositionFocus: 'Igreja, praça e movimento de ônibus ao entardecer',
      shotIdea:
        'Fotografe a fachada da igreja banhada pelo último raio de sol com a vida tranquila da praça e bicicletas estacionadas.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
  ],
);

// ============================================================================
// 4. LIBERDADE, BIXIGA & ACLIMAÇÃO (10 spots)
// ============================================================================
const LIBERDADE_SPOTS = makeZoneSpots(
  'Liberdade, Bixiga & Aclimação',
  'sp-capital',
  [
    {
      id: 'sp-arco-torii-galvao-bueno',
      name: 'Arco Torii · Rua Galvão Bueno',
      neighborhood: 'Liberdade',
      bestTimes: ['Hora Azul', 'Noite', 'Chuva'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Hora Azul Complementar', 'Noite Neon SP', 'Street Asiático'],
      compositionFocus: 'Fileira de lanternas suzurantô levando ao arco Torii',
      shotIdea:
        'Nos 20 minutos da Hora Azul, alinhe o Torii vermelho e as lanternas acesas contra o céu cobalto em 3800K.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'cinestill-800t',
      recommendedGuide: 'golden-spiral',
      sceneId: 'paulista-neon',
    },
    {
      id: 'sp-praca-da-liberdade',
      name: 'Praça da Liberdade',
      neighborhood: 'Liberdade',
      bestTimes: ['Manhã Cedo', 'Hora Azul', 'Noite'],
      bikeAccess: 'ciclovia',
      difficulty: 'intermediario',
      photoStyles: ['Feira de Rua', 'Gastronomia', 'Retrato Espontâneo'],
      compositionFocus: 'Vapor de comida de rua iluminado por luz quente das barracas',
      shotIdea:
        'Use 69mm (3x) para isolar mãos preparando guioza e takoyaki com fumaça brilhando em contraluz.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'fuji-classic-neg',
      recommendedGuide: 'thirds',
      sceneId: 'paulista-neon',
    },
    {
      id: 'sp-viaduto-cidade-de-osaka',
      name: 'Viaduto Cidade de Osaka',
      neighborhood: 'Liberdade',
      bestTimes: ['Hora Azul', 'Noite'],
      bikeAccess: 'ciclovia',
      difficulty: 'intermediario',
      photoStyles: ['Rastros de Trânsito', 'Cidade Vertical', 'Cinema Urbano'],
      compositionFocus: 'Avenida 23 de Maio embaixo com o Torii e lanternas em cima',
      shotIdea:
        'Apoie o S24 no parapeito para capturar 0.5s de rastros luminosos correndo abaixo enquanto o bairro acende em volta.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'cinestill-800t',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'paulista-neon',
      patchOverride: { shutterSpeedSec: 0.5, iso: 100, oisEnabled: false },
    },
    {
      id: 'sp-jardim-oriental',
      name: 'Jardim Oriental (Liberdade)',
      neighborhood: 'Liberdade',
      bestTimes: ['Manhã Cedo', 'Chuva'],
      bikeAccess: 'pedalavel',
      difficulty: 'zero',
      photoStyles: ['Harmonia Análoga', 'Reflexos em Lago', 'Zen Urbano'],
      compositionFocus: 'Pontes, carpas e lanternas de pedra em contraste com prédios atrás',
      shotIdea:
        'Em manhã nublada ou chuvosa, capture os verdes profundos e o vermelho das carpas sem reflexo duro de sol na água.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-velvia-50',
      recommendedGuide: 'thirds',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-escadaria-do-bixiga',
      name: 'Escadaria do Bixiga',
      neighborhood: 'Bela Vista',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'pedalavel',
      difficulty: 'iniciante',
      photoStyles: ['Geometria de Degraus', 'Bairro Tradicional', 'Cor & Grafite'],
      compositionFocus: 'Linhas em zigue-zague da escadaria guiando até o topo',
      shotIdea:
        'Fotografe de baixo olhando para cima quando alguém desce os degraus, criando ritmo entre guarda-corpos e casinhas coloridas.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-classic-chrome',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-rua-13-de-maio',
      name: 'Rua 13 de Maio (Bixiga)',
      neighborhood: 'Bela Vista',
      bestTimes: ['Manhã Cedo', 'Golden Hour', 'Noite'],
      bikeAccess: 'pedalavel',
      difficulty: 'iniciante',
      photoStyles: ['Cantinas & Tradição', 'Feira de Antiguidades', 'Retrato Urbano'],
      compositionFocus: 'Fachadas geminadas coloridas e mesas na calçada em perspectiva',
      shotIdea:
        'Aos domingos na feira de antiguidades, use a 24mm para juntar objetos raros em primeiro plano com a ladeira do bairro atrás.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-teatro-oficina',
      name: 'Teatro Oficina',
      neighborhood: 'Bela Vista',
      bestTimes: ['Meio-Dia / Sombras', 'Golden Hour'],
      bikeAccess: 'pedalavel',
      difficulty: 'intermediario',
      photoStyles: ['Arquitetura Lina Bo Bardi', 'Aço & Vidro', 'Editorial Cultural'],
      compositionFocus: 'Corredor cênico comprido e janelão aberto para a cidade',
      shotIdea:
        'Explore a textura dos andaimes metálicos, tijolos e a faixa de luz que corta o espaço cênico longitudinal.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'fuji-classic-neg',
      recommendedGuide: 'center',
      sceneId: 'centro-shadows',
    },
    {
      id: 'sp-parque-da-aclimacao',
      name: 'Parque da Aclimação',
      neighborhood: 'Aclimação',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'pedalavel',
      difficulty: 'zero',
      photoStyles: ['Espelho d’Água', 'Corrida Matinal', 'Concha Acústica'],
      compositionFocus: 'Reflexo simétrico dos prédios e árvores na lagoa parada',
      shotIdea:
        'Chegue às 7h antes do vento encrespar o lago para espelhar perfeitamente a silhueta das árvores e da arquitetura em volta.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-praca-dom-orione',
      name: 'Praça Dom Orione',
      neighborhood: 'Bela Vista',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'pedalavel',
      difficulty: 'iniciante',
      photoStyles: ['Feira de Antiguidades', 'Street Humano', 'Detalhes Retrô'],
      compositionFocus: 'Detalhes analógicos (câmeras antigas, discos, relógios) com fundo desfocado',
      shotIdea:
        'Use a 69mm (3x) para isolar relíquias e mãos de colecionadores sob as copas das árvores da praça.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'fuji-classic-chrome',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-viaduto-dona-paulina',
      name: 'Viaduto Dona Paulina',
      neighborhood: 'Centro / Liberdade',
      bestTimes: ['Meio-Dia / Sombras', 'Hora Azul'],
      bikeAccess: 'ciclovia',
      difficulty: 'intermediario',
      photoStyles: ['Arquitetura Viária', 'P&B Geométrico', 'Perspectiva Urbana'],
      compositionFocus: 'Curva dramática da Radial Leste e prédios empilhados do Centro',
      shotIdea:
        'Use a tele 69mm olhando para a Praça João Mendes para comprimir a curva do viaduto contra os edifícios históricos.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'ricoh-gr-hcbw',
      recommendedGuide: 'golden-spiral',
      sceneId: 'centro-shadows',
    },
  ],
);

// ============================================================================
// 5. VILA MADALENA, PINHEIROS & FARIA LIMA (14 spots)
// ============================================================================
const VILA_MADALENA_SPOTS = makeZoneSpots(
  'Vila Madalena, Pinheiros & Faria Lima',
  'sp-capital',
  [
    {
      id: 'sp-beco-do-batman',
      name: 'Beco do Batman',
      neighborhood: 'Vila Madalena',
      bestTimes: ['Manhã Cedo', 'Chuva'],
      bikeAccess: 'pedalavel',
      difficulty: 'zero',
      photoStyles: ['Arte Urbana & Cor', 'Justaposição', 'Retrato Criativo'],
      compositionFocus: 'Diálogo entre murais vibrantes e alguém passando no beco',
      shotIdea:
        'Chegue antes das 9h para ter o beco vazio e fazer justaposições limpas entre os grafites e o calçamento de paralelepípedos.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'ricoh-gr-positive',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-praca-por-do-sol',
      name: 'Praça Pôr do Sol',
      neighborhood: 'Alto de Pinheiros',
      bestTimes: ['Golden Hour', 'Hora Azul'],
      bikeAccess: 'pedalavel',
      difficulty: 'zero',
      photoStyles: ['Silhuetas no Gramado', 'Golden Hour', 'Skyline Zona Oeste'],
      compositionFocus: 'Silhuetas de pessoas e cachorros contra o horizonte laranja',
      shotIdea:
        'Sente na parte baixa do gramado apontando para cima em -1.0 EV para recortar perfis humanos contra o céu dourado.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
      patchOverride: { evCompensation: -1.0 },
    },
    {
      id: 'sp-largo-da-batata',
      name: 'Largo da Batata',
      neighborhood: 'Pinheiros',
      bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Praça Contemporânea', 'Bikes & Skates', 'Sombras Longas'],
      compositionFocus: 'Esplanada ampla como palco de sombras gigantes ao entardecer',
      shotIdea:
        'Às 17h, use a grande área aberta de concreto para fotografar silhuetas e sombras de 6 metros de ciclistas atravessando a praça.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'ricoh-gr-hcbw',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-tomie-ohtake',
      name: 'Instituto Tomie Ohtake',
      neighborhood: 'Pinheiros',
      bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Arquitetura Contemporânea', 'Cores Primárias', 'Geometria Curva'],
      compositionFocus: 'Fachada ondulada magenta/roxa recortando o céu azul limpo',
      shotIdea:
        'Use a 13mm bem próximo à base olhando para cima para transformar as ondas coloridas da torre em arte abstrata.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'hasselblad-hncs',
      recommendedGuide: 'golden-spiral',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-escadaria-do-patapio',
      name: 'Escadaria do Patápio',
      neighborhood: 'Vila Madalena',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'pedalavel',
      difficulty: 'iniciante',
      photoStyles: ['Escadaria & Cor', 'Textura Urbana', 'Street de Bairro'],
      compositionFocus: 'Convergência íngreme de degraus pintados e vegetação lateral',
      shotIdea:
        'Aposte na 69mm do alto olhando para baixo para comprimir os degraus coloridos enquanto alguém sobe devagar.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'fuji-classic-neg',
      recommendedGuide: 'center',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-rua-aspicuelta',
      name: 'Rua Aspicuelta',
      neighborhood: 'Vila Madalena',
      bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
      bikeAccess: 'pedalavel',
      difficulty: 'intermediario',
      photoStyles: ['Vida Noturna & Bares', 'Luzes Quentes', 'Street Documental'],
      compositionFocus: 'Luzes de varal e mesas na calçada em profundidade',
      shotIdea:
        'Na Hora Azul, caminhe com 24mm f/1.8 em 1/60s registrando o burburinho quente dos bares sob o céu azul escuro.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'cinestill-800t',
      recommendedGuide: 'thirds',
      sceneId: 'paulista-neon',
    },
    {
      id: 'sp-parque-villa-lobos',
      name: 'Parque Villa-Lobos',
      neighborhood: 'Alto de Pinheiros',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'zero',
      photoStyles: ['Ciclovia & Esporte', 'Roda-Gigante & Skyline', 'Panning'],
      compositionFocus: 'Ciclistas em movimento com a roda-gigante iluminada ao fundo',
      shotIdea:
        'Treine panning em 1/30s nas retas da ciclovia interna ou capture a roda-gigante na Hora Azul refletida nas poças.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-ciclovia-marginal-pinheiros',
      name: 'Ciclovia Marginal Pinheiros',
      neighborhood: 'Pinheiros / Vila Olímpia',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Bike Lifestyle', 'Escala Urbana', 'Contraste Rio × Torres'],
      compositionFocus: 'Linha infinita da ciclovia conduzindo para as torres espelhadas',
      shotIdea:
        'Pare num recuo seguro no trecho da Vila Olímpia e enquadre a ciclovia vermelha como linha guia até os arranha-céus de vidro.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'ricoh-gr-positive',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-ponte-estaiada',
      name: 'Ponte Estaiada Octávio Frias',
      neighborhood: 'Brooklin',
      bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
      bikeAccess: 'ciclovia',
      difficulty: 'intermediario',
      photoStyles: ['Ícone Arquitetônico', 'Hora Azul', 'Longa Exposição'],
      compositionFocus: 'Cabos estaiados irradiando em leque geométrico simétrico',
      shotIdea:
        'Da ciclovia do Parque Bruno Covas na Hora Azul, fotografe o X monumental iluminado refletindo nas águas do Pinheiros.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'cinestill-800t',
      recommendedGuide: 'center',
      sceneId: 'paulista-neon',
    },
    {
      id: 'sp-parque-do-povo',
      name: 'Parque do Povo',
      neighborhood: 'Itaim Bibi',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'zero',
      photoStyles: ['Arquitetura × Natureza', 'Quadras & Esporte', 'Luz Dourada'],
      compositionFocus: 'Quadras geométricas cercadas pelas torres espelhadas da Faria Lima',
      shotIdea:
        'Fotografe jogadores de basquete em contraluz dourado com os espigões de vidro brilhando atrás da tabela.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-praca-victor-civita',
      name: 'Praça Victor Civita',
      neighborhood: 'Pinheiros',
      bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Decks de Madeira', 'Linhas Paralelas', 'Arquitetura Sustentável'],
      compositionFocus: 'Decks lineares de madeira guiando para a cobertura metálica',
      shotIdea:
        'Use a textura linear do piso de madeira suspenso com ponto de vista baixo para enfatizar profundidade.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'fuji-classic-chrome',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'centro-shadows',
    },
    {
      id: 'sp-usp-raia-olimpica',
      name: 'USP · Raia Olímpica',
      neighborhood: 'Butantã',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Remo & Reflexos', 'Névoa Matinal', 'Minimalismo Aquático'],
      compositionFocus: 'Espelho de água comprido com remadores deslizando na bruma',
      shotIdea:
        'Às 6h30, use a 69mm (3x) para isolar um único barco de remo riscando a água espelhada sob a névoa dourada.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'hasselblad-hncs',
      recommendedGuide: 'thirds',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-instituto-butantan',
      name: 'Instituto Butantan (Parque)',
      neighborhood: 'Butantã',
      bestTimes: ['Manhã Cedo', 'Chuva'],
      bikeAccess: 'pedalavel',
      difficulty: 'zero',
      photoStyles: ['Bosque Histórico', 'Arquitetura Científica', 'Natureza'],
      compositionFocus: 'Alamedas de palmeiras e edifícios históricos entre vegetação densa',
      shotIdea:
        'Explore o contraste entre os pavilhões clássicos claros e o verde escuro das árvores centenárias em luz difusa.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-velvia-50',
      recommendedGuide: 'thirds',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-fundacao-oscar-americano',
      name: 'Fundação Maria Luisa e Oscar Americano',
      neighborhood: 'Morumbi',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'pedalavel',
      difficulty: 'iniciante',
      photoStyles: ['Modernismo Brasileiro', 'Bosque Silencioso', 'Luz & Concreto'],
      compositionFocus: 'Linhas horizontais da casa modernista flutuando no bosque',
      shotIdea:
        'Capture o diálogo entre os vidros, pilotis limpos e as copas de pau-brasil no jardim ao fim da tarde.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'serra-trilha',
    },
  ],
);

// ============================================================================
// 6. IBIRAPUERA, VILA MARIANA & ZONA SUL (12 spots)
// ============================================================================
const IBIRAPUERA_SPOTS = makeZoneSpots(
  'Ibirapuera, Vila Mariana & Zona Sul',
  'sp-capital',
  [
    {
      id: 'sp-marquise-ibirapuera',
      name: 'Marquise do Ibirapuera',
      neighborhood: 'Ibirapuera',
      bestTimes: ['Meio-Dia / Sombras', 'Golden Hour', 'Chuva'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Skate & Patins', 'Arquitetura Niemeyer', 'Silhuetas em Contra-Luz'],
      compositionFocus: 'Curva sinuosa da marquise com colunas rítmicas e movimento',
      shotIdea:
        'Subexponha -1.0 EV olhando de dentro da sombra da marquise para fora, transformando skatistas e ciclistas em silhuetas dançantes.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'ricoh-gr-hcbw',
      recommendedGuide: 'golden-spiral',
      sceneId: 'centro-shadows',
      patchOverride: { evCompensation: -1.0 },
    },
    {
      id: 'sp-auditorio-ibirapuera',
      name: 'Auditório Ibirapuera',
      neighborhood: 'Ibirapuera',
      bestTimes: ['Meio-Dia / Sombras', 'Golden Hour', 'Hora Azul'],
      bikeAccess: 'ciclovia',
      difficulty: 'zero',
      photoStyles: ['Minimalismo Branco & Vermelho', 'Geometria Pura', 'Arquitetura'],
      compositionFocus: 'Triângulo branco monumental com a língua vermelha como ponto focal',
      shotIdea:
        'Aposte na composição minimalista usando apenas branco, vermelho e o azul do céu — sem elementos extras nas bordas.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'ricoh-gr-positive',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-oca-ibirapuera',
      name: 'Oca do Ibirapuera',
      neighborhood: 'Ibirapuera',
      bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Curvas & Escultura', 'P&B Minimalista', 'Espaço Negativo'],
      compositionFocus: 'Cúpula branca orgânica recortada contra o céu limpo',
      shotIdea:
        'Aproxime-se da base da cúpula até a curva dominar 60% do quadro e aguarde um visitante caminhar na base para dar escala.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'leica-m11-mono',
      recommendedGuide: 'golden-spiral',
      sceneId: 'centro-shadows',
    },
    {
      id: 'sp-ponte-de-ferro-ibira',
      name: 'Ponte de Ferro do Ibirapuera',
      neighborhood: 'Ibirapuera',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'zero',
      photoStyles: ['Reflexos no Lago', 'Golden Hour', 'Retrato & Corrida'],
      compositionFocus: 'Linhas da passarela sobre o lago espelhando árvores e garças',
      shotIdea:
        'Na Golden Hour, fotografe a luz quente atravessando o lago e recortando corredores cruzando a ponte.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-mac-usp-mirante',
      name: 'MAC USP · Mirante 360°',
      neighborhood: 'Vila Mariana',
      bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Vista do Ibirapuera', 'Hora Azul', 'Skyline SP'],
      compositionFocus: 'Contraste entre a massa verde do parque e o muro de prédios ao fundo',
      shotIdea:
        'Do terraço gratuito do MAC, fotografe o pôr do sol atrás da Oca e do Auditório com a Av. 23 de Maio acendendo ao lado.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'cinestill-800t',
      recommendedGuide: 'thirds',
      sceneId: 'paulista-neon',
    },
    {
      id: 'sp-cinemateca-brasileira',
      name: 'Cinemateca Brasileira',
      neighborhood: 'Vila Clementino',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Tijolos Históricos', 'Cinema & Cultura', 'Sombras Suaves'],
      compositionFocus: 'Arcos de tijolo aparente e telões ao ar livre ao entardecer',
      shotIdea:
        'Explore os pavilhões do antigo matadouro sob luz lateral quente, destacando a textura vermelha dos tijolos e o gramado.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-classic-neg',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-parque-burle-marx',
      name: 'Parque Burle Marx',
      neighborhood: 'Panamby',
      bestTimes: ['Manhã Cedo', 'Chuva'],
      bikeAccess: 'pedalavel',
      difficulty: 'iniciante',
      photoStyles: ['Paisagismo Modernista', 'Mata Atlântica', 'Geometria Botânica'],
      compositionFocus: 'Painéis escultóricos de concreto de Burle Marx entre palmeiras imperiais',
      shotIdea:
        'Alinhe o gramado em xadrez e as palmeiras com os painéis brutalistas sob luz suave da manhã.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-velvia-50',
      recommendedGuide: 'center',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-represa-guarapiranga',
      name: 'Represa Guarapiranga (Orla)',
      neighborhood: 'Socorro / Interlagos',
      bestTimes: ['Manhã Cedo', 'Golden Hour', 'Hora Azul'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Veleiros & Água', 'Pôr do Sol Urbano', 'Longa Exposição'],
      compositionFocus: 'Horizonte aberto na água com velas recortadas no entardecer',
      shotIdea:
        'Use a 69mm (3x) para isolar veleiros deslizando na luz dourada com os morros da Zona Sul em camada atrás.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'praia-entardecer',
    },
    {
      id: 'sp-solo-sagrado',
      name: 'Solo Sagrado de Guarapiranga',
      neighborhood: 'Parelheiros',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'viagem',
      difficulty: 'iniciante',
      photoStyles: ['Arquitetura Contemplativa', 'Simetria & Água', 'Jardins'],
      compositionFocus: 'Anel arquitetônico monumental refletido na represa',
      shotIdea:
        'Chegue cedo para fotografar a grande estrutura circular emoldurada pelos jardins silenciosos com a represa ao fundo.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'hasselblad-hncs',
      recommendedGuide: 'center',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-praca-dos-omaguas',
      name: 'Praça dos Omaguás & Pinheiros Sul',
      neighborhood: 'Pinheiros / Jardins',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'zero',
      photoStyles: ['Vida de Bairro', 'Luz entre Árvores', 'Retrato Espontâneo'],
      compositionFocus: 'Bancas, cafés e cachorros sob sombras filtradas de árvores',
      shotIdea:
        'Treine observação calma de bairro usando Snap Focus 2,5m e Luz Dourada 400 / Portra 400.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'minhocao-sunset',
    },
    {
      id: 'sp-sesc-vila-mariana',
      name: 'Sesc Vila Mariana',
      neighborhood: 'Vila Mariana',
      bestTimes: ['Meio-Dia / Sombras', 'Golden Hour'],
      bikeAccess: 'ciclovia',
      difficulty: 'iniciante',
      photoStyles: ['Arquitetura Urbana', 'Praça Interna', 'Sombras Geométricas'],
      compositionFocus: 'Coberturas metálicas e passarelas criando desenhos no piso',
      shotIdea:
        'Aproveite a luz do meio-dia filtrando pelas estruturas da praça externa para capturar padrões gráficos e passos.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'ricoh-gr-hcbw',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'centro-shadows',
    },
    {
      id: 'sp-jardim-botanico',
      name: 'Jardim Botânico de São Paulo',
      neighborhood: 'Água Funda',
      bestTimes: ['Manhã Cedo', 'Chuva'],
      bikeAccess: 'pedalavel',
      difficulty: 'zero',
      photoStyles: ['Estufas de Vidro', 'Trilha Suspensa', 'Harmonia Análoga'],
      compositionFocus: 'Alameda simétrica das estufas e trilhas de madeira sobre o riacho',
      shotIdea:
        'Na manhã úmida, fotografe as estufas brancas refletidas no lago das ninfeias com verdes saturados em Velvia 50.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-velvia-50',
      recommendedGuide: 'center',
      sceneId: 'serra-trilha',
    },
  ],
);

// ============================================================================
// 7. ZONA LESTE & IPIRANGA (10 spots)
// ============================================================================
const ZONA_LESTE_SPOTS = makeZoneSpots('Zona Leste & Ipiranga', 'sp-capital', [
  {
    id: 'sp-museu-do-ipiranga',
    name: 'Museu do Ipiranga',
    neighborhood: 'Ipiranga',
    bestTimes: ['Manhã Cedo', 'Golden Hour', 'Hora Azul'],
    bikeAccess: 'ciclovia',
    difficulty: 'zero',
    photoStyles: ['Simetria Monumental', 'Jardins Franceses', 'Hora Azul'],
    compositionFocus: 'Eixo perfeito da fonte levando à fachada renascentista',
    shotIdea:
      'Alinhe-se exatamente no eixo central das fontes na Hora Azul para unir o palácio iluminado ao reflexo na água.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'hasselblad-hncs',
    recommendedGuide: 'center',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-parque-independencia',
    name: 'Parque da Independência',
    neighborhood: 'Ipiranga',
    bestTimes: ['Golden Hour', 'Hora Azul'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Skate Downhill', 'Panning', 'Jardins & Pessoas'],
    compositionFocus: 'Longboarders descendo a alameda em 1/30s com o museu ao fundo',
    shotIdea:
      'Faça panning lateral em 1/30s com skatistas e ciclistas cruzando a esplanada sob o sol baixo.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'ricoh-gr-positive',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
    patchOverride: { shutterSpeedSec: 1 / 30, iso: 100 },
  },
  {
    id: 'sp-sesc-belenzinho',
    name: 'Sesc Belenzinho',
    neighborhood: 'Belenzinho',
    bestTimes: ['Meio-Dia / Sombras', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Arquitetura Contemporânea', 'Espelhos d’Água', 'Brutalismo Limpo'],
    compositionFocus: 'Grandes planos de concreto e reflexos nas praças internas',
    shotIdea:
      'Use os grandes vãos sombreados e pátios abertos para enquadrar silhuetas contra as paredes claras sob sol forte.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'leica-m11-mono',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-vila-maria-zelia',
    name: 'Vila Maria Zélia',
    neighborhood: 'Belenzinho',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'pedalavel',
    difficulty: 'iniciante',
    photoStyles: ['Patrimônio Operário', 'Ruínas & História', 'Editorial Nostálgico'],
    compositionFocus: 'Casinhas geminadas e antigos prédios da vila operária de 1917',
    shotIdea:
      'Capture a atmosfera quase parada no tempo das ruas silenciosas, janelas descascadas e fachada do antigo armazém.',
      recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-classic-neg',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-estacao-bras-trilhos',
    name: 'Estação Brás & Passarela dos Trilhos',
    neighborhood: 'Brás',
    bestTimes: ['Manhã Cedo', 'Golden Hour', 'Hora Azul'],
    bikeAccess: 'pedalavel',
    difficulty: 'avancado',
    photoStyles: ['Ferrovia & Energia', 'Fotojornalismo', 'Luz & Poeira'],
    compositionFocus: 'Múltiplas linhas férreas convergindo com o fluxo de passageiros',
    shotIdea:
      'Da passarela envidraçada ou alta, use 69mm para comprimir trens cruzando em sentidos opostos sob a luz dourada.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'kodak-trix-400',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-parque-do-carmo',
    name: 'Parque do Carmo (Cerejeiras)',
    neighborhood: 'Itaquera',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'pedalavel',
    difficulty: 'zero',
    photoStyles: ['Bosque das Cerejeiras', 'Paisagem Urbana', 'Cores Suaves'],
    compositionFocus: 'Galhos floridos em primeiro plano emoldurando caminhantes',
    shotIdea:
      'Na temporada das cerejeiras (julho/agosto) ou nas manhãs de neblina no lago, use 69mm para camadas suaves e orgânicas.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'sp-parque-ecologico-tiete',
    name: 'Parque Ecológico do Tietê',
    neighborhood: 'Engenheiro Goulart',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Pedal de Natureza', 'Fauna Urbana', 'Reflexos no Lago'],
    compositionFocus: 'Alamedas planas de terra com aves aquáticas em luz rasante',
    shotIdea:
      'Pedale pelas trilhas planas ao amanhecer e use a tele 69mm para fotografar garças e capivaras sob a bruma matinal.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'sp-mooca-viaduto-bresser',
    name: 'Rua da Mooca & Viaduto Bresser',
    neighborhood: 'Mooca',
    bestTimes: ['Golden Hour', 'Hora Azul'],
    bikeAccess: 'pedalavel',
    difficulty: 'intermediario',
    photoStyles: ['SP Industrial & Antigo', 'Galpões & Trilhos', 'Street Documental'],
    compositionFocus: 'Contraste entre galpões de tijolo, letreiros antigos e linhas férreas',
    shotIdea:
      'Explore os arredores dos antigos moinhos e da linha do trem no fim da tarde com paleta terrosa de Classic Chrome.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-classic-chrome',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-sesc-itaquera',
    name: 'Sesc Itaquera',
    neighborhood: 'Itaquera',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'pedalavel',
    difficulty: 'iniciante',
    photoStyles: ['Lazer Popular', 'Arquitetura Integrada ao Verde', 'Cores Vivas'],
    compositionFocus: 'Grandes coberturas coloridas e mata preservada da Zona Leste',
    shotIdea:
      'Capture a vitalidade das famílias e a arquitetura aberta dialogando com a vegetação ampla do parque.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'ricoh-gr-positive',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'sp-monumento-independencia',
    name: 'Monumento à Independência & Cripta',
    neighborhood: 'Ipiranga',
    bestTimes: ['Meio-Dia / Sombras', 'Golden Hour', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Escultura Monumental', 'Pira Olímpica / Fogo', 'P&B Dramático'],
    compositionFocus: 'Ângulo contra-plongée (de baixo para cima) nas esculturas de bronze',
    shotIdea:
      'Agache perto das escadarias de granito olhando para cima em P&B de alto contraste para dar força escultórica às estátuas.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'kodak-trix-400',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
]);

// ============================================================================
// 8. ZONA NORTE & CANTAREIRA (8 spots)
// ============================================================================
const ZONA_NORTE_SPOTS = makeZoneSpots('Zona Norte & Cantareira', 'sp-capital', [
  {
    id: 'sp-pico-do-jaragua',
    name: 'Pico do Jaraguá (Trilha do Pai Zé)',
    neighborhood: 'Jaraguá',
    bestTimes: ['Manhã Cedo', 'Golden Hour', 'Hora Azul'],
    bikeAccess: 'viagem',
    difficulty: 'intermediario',
    photoStyles: ['Mirante 1.135m', 'Compressão 69mm', 'Trilha Urbana'],
    compositionFocus: 'Mar infinito de edifícios de SP comprimido pela teleobjetiva',
    shotIdea:
      'Do ponto mais alto da capital, use 69mm (3x) com AEB ±1EV para revelar a escala absurda de São Paulo sob nuvens baixas.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'sp-pedra-grande-cantareira',
    name: 'Pedra Grande · Parque da Cantareira',
    neighborhood: 'Tremembé / Serra da Cantareira',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'viagem',
    difficulty: 'intermediario',
    photoStyles: ['Trilha de Mata Atlântica', 'Mirante de Rocha', 'Escala Humana'],
    compositionFocus: 'Trilheiro na borda da rocha diante da metrópole inteira lá embaixo',
    shotIdea:
      'Na chegada à rocha gigante, posicione alguém pequeno no terço esquerdo com a floresta no meio e o horizonte de SP ao fundo.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'sp-horto-florestal',
    name: 'Horto Florestal (Alberto Löfgren)',
    neighborhood: 'Horto Florestal',
    bestTimes: ['Manhã Cedo', 'Chuva'],
    bikeAccess: 'pedalavel',
    difficulty: 'zero',
    photoStyles: ['Lagos & Neblina', 'Mata Úmida', 'Harmonia Análoga'],
    compositionFocus: 'Palácio de verão e pinheiros refletidos no lago calmo',
    shotIdea:
      'Vá cedo nos dias frios para capturar a névoa subindo da água entre os pinheiros e pontes de madeira.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'golden-spiral',
    sceneId: 'serra-trilha',
  },
  {
    id: 'sp-parque-da-juventude',
    name: 'Parque da Juventude (Ruínas Carandiru)',
    neighborhood: 'Santana',
    bestTimes: ['Meio-Dia / Sombras', 'Golden Hour'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Ruínas & Natureza', 'Brutalismo & Memória', 'Skate'],
    compositionFocus: 'Muros históricos tomados por trepadeiras emoldurando o parque',
    shotIdea:
      'Explore as passarelas elevadas entre as antigas muralhas para contrastar concreto cru, história e o verde vivo.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-classic-neg',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
  },
  {
    id: 'sp-ponte-das-bandeiras',
    name: 'Ponte das Bandeiras',
    neighborhood: 'Ponte Pequena / Santana',
    bestTimes: ['Golden Hour', 'Hora Azul', 'Noite'],
    bikeAccess: 'pedalavel',
    difficulty: 'intermediario',
    photoStyles: ['Rastros na Marginal', 'Arquitetura Clássica de Ponte', 'Hora Azul'],
    compositionFocus: 'Pistas paralelas da Marginal Tietê levando ao horizonte luminoso',
    shotIdea:
      'Apoie o S24 na mureta da ponte na Hora Azul para capturar 0.5s de fluxos luminosos cruzando a cidade de leste a oeste.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'cinestill-800t',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'paulista-neon',
    patchOverride: { shutterSpeedSec: 0.5, iso: 100, oisEnabled: false },
  },
  {
    id: 'sp-mirante-de-santana',
    name: 'Mirante de Santana',
    neighborhood: 'Santana',
    bestTimes: ['Golden Hour', 'Hora Azul'],
    bikeAccess: 'pedalavel',
    difficulty: 'iniciante',
    photoStyles: ['Pôr do Sol na Zona Norte', 'Skyline SP', 'Teleobjetiva'],
    compositionFocus: 'Camadas de bairros descendo até o Centro e a Serra ao fundo',
    shotIdea:
      'Aproveite a elevação aberta para usar a 69mm e registrar nuvens dramáticas de fim de tarde sobre a cidade.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'sp-parque-anhanguera',
    name: 'Parque Anhanguera',
    neighborhood: 'Perus',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'pedalavel',
    difficulty: 'iniciante',
    photoStyles: ['Pedal em Estrada de Mata', 'Refúgio Verde', 'Aves & Flora'],
    compositionFocus: 'Estradas sinuosas cercadas por eucaliptos e mata fechada',
    shotIdea:
      'Use a perspectiva das longas estradas internas sombreadas para fotos de bicicleta e natureza sem sair da capital.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'golden-spiral',
    sceneId: 'serra-trilha',
  },
  {
    id: 'sp-sambodromo-anhembi',
    name: 'Sambódromo do Anhembi',
    neighborhood: 'Santana',
    bestTimes: ['Meio-Dia / Sombras', 'Golden Hour', 'Noite'],
    bikeAccess: 'ciclovia',
    difficulty: 'iniciante',
    photoStyles: ['Arquitetura Monumental', 'Ritmo & Repetição', 'P&B Geométrico'],
    compositionFocus: 'Arco icônico da Apoteose e arquibancadas lineares de Niemeyer',
    shotIdea:
      'Fotografe o arco branco em contraluz ou sob sol forte em P&B de alto contraste explorando simetria pura.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'ricoh-gr-hcbw',
    recommendedGuide: 'center',
    sceneId: 'centro-shadows',
  },
]);

// ============================================================================
// 9. TRILHAS & LITORAL SP — ENTORNO (10 spots)
// ============================================================================
const SP_ENTORNO_SPOTS = makeZoneSpots(
  'Trilhas & Litoral SP (Entorno)',
  'sp-entorno',
  [
    {
      id: 'sp-paranapiacaba',
      name: 'Vila de Paranapiacaba',
      neighborhood: 'Santo André · Serra do Mar',
      bestTimes: ['Manhã Cedo', 'Chuva', 'Golden Hour'],
      bikeAccess: 'viagem',
      difficulty: 'iniciante',
      photoStyles: ['Neblina Cinematográfica', 'Vila Ferroviária Inglesa', 'Trilhas'],
      compositionFocus: 'Torre do relógio e trilhos sumindo na neblina densa da serra',
      shotIdea:
        'Abrace a neblina famosa da vila usando Classic Neg ou Tri-X para criar cenas dignas de filme britânico nos trilhos antigos.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-classic-neg',
      recommendedGuide: 'center',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-estrada-velha-santos',
      name: 'Estrada Velha de Santos (Caminhos do Mar)',
      neighborhood: 'São Bernardo / Cubatão',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'viagem',
      difficulty: 'intermediario',
      photoStyles: ['Curvas de Serra', 'Mirante Histórico', 'Mata Atlântica'],
      compositionFocus: 'Zigue-zague da estrada histórica descendo a Serra do Mar',
      shotIdea:
        'Do Pouso Paranapiacaba, use a 69mm para empilhar as curvas da estrada no meio da mata com a Baixada Santista ao fundo.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'fuji-velvia-50',
      recommendedGuide: 'golden-spiral',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-pedra-do-bau',
      name: 'Pedra do Baú',
      neighborhood: 'São Bento do Sapucaí · Mantiqueira',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'viagem',
      difficulty: 'avancado',
      photoStyles: ['Montanhismo & Escala', 'Mar de Nuvens', 'Compressão 69mm'],
      compositionFocus: 'Monólito imponente cortando o mar de nuvens da Mantiqueira',
      shotIdea:
        'No amanhecer visto do Bauzinho, use AEB ±1EV e 69mm para capturar o primeiro raio dourado acendendo a parede rochosa.',
      recommendedLens: 'tele3x',
      recommendedRecipeId: 'hasselblad-hncs',
      recommendedGuide: 'thirds',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-praia-brava-ubatuba',
      name: 'Praia Brava (Ubatuba)',
      neighborhood: 'Ubatuba · Litoral Norte',
      bestTimes: ['Manhã Cedo', 'Golden Hour', 'Hora Azul'],
      bikeAccess: 'viagem',
      difficulty: 'avancado',
      photoStyles: ['Longa Exposição no Mar', 'Panorama 65:24', 'Costão Rochoso'],
      compositionFocus: 'Recuo sedoso da espuma entre rochas escuras sob céu alaranjado',
      shotIdea:
        'Apoie o S24 nas pedras do canto direito após o pôr do sol em ISO 50, 0.5s e 65:24 para desenhar linhas brancas na água.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'fuji-velvia-50',
      recommendedGuide: 'thirds',
      sceneId: 'praia-entardecer',
      patchOverride: {
        iso: 50,
        shutterSpeedSec: 0.5,
        oisEnabled: false,
        aspectRatio: '65:24',
        evCompensation: -0.7,
      },
    },
    {
      id: 'sp-praia-do-felix',
      name: 'Praia do Félix',
      neighborhood: 'Ubatuba · Litoral Norte',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'viagem',
      difficulty: 'iniciante',
      photoStyles: ['Mata Encontrando o Mar', 'Água Turquesa', 'Surf & Movimento'],
      compositionFocus: 'Árvores da orla emoldurando a curva da areia e ondas',
      shotIdea:
        'Use os galhos inclinados das chapéus-de-sol como moldura natural em primeiro plano para a água verde-esmeralda.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'fuji-velvia-50',
      recommendedGuide: 'golden-spiral',
      sceneId: 'praia-entardecer',
    },
    {
      id: 'sp-ilhabela-castelhanos',
      name: 'Ilhabela · Baía de Castelhanos',
      neighborhood: 'Ilhabela · Litoral Norte',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'viagem',
      difficulty: 'intermediario',
      photoStyles: ['Mirante em Coração', 'Trilha 4x4 & Bike', 'Cachoeiras'],
      compositionFocus: 'Curva em formato de coração da baía vista do mirante',
      shotIdea:
        'No mirante do canto direito, use 13mm ultra-angular para abraçar toda a baía de areia e o contraste do oceano com a serra.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'fuji-velvia-50',
      recommendedGuide: 'golden-spiral',
      sceneId: 'praia-entardecer',
    },
    {
      id: 'sp-prainha-branca',
      name: 'Prainha Branca',
      neighborhood: 'Guarujá · Litoral Sul',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'viagem',
      difficulty: 'iniciante',
      photoStyles: ['Trilha Costeira', 'Vila Caiçara', 'Surf & Entardecer'],
      compositionFocus: 'Chegada pela trilha de pedra revelando a praia selvagem',
      shotIdea:
        'Registre a jornada em Dual-Cam (24mm + 13mm): a trilha de mata fechada abrindo subitamente para o mar azul.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'thirds',
      sceneId: 'praia-entardecer',
      patchOverride: { dualCamEnabled: true, secondaryLensId: 'ultrawide' },
    },
    {
      id: 'sp-cunha-lavandario',
      name: 'Cunha · Lavandário & Serra',
      neighborhood: 'Cunha · Vale do Paraíba',
      bestTimes: ['Manhã Cedo', 'Golden Hour'],
      bikeAccess: 'viagem',
      difficulty: 'iniciante',
      photoStyles: ['Linhas Agrícolas', 'Cores Complementares', 'Pôr do Sol na Serra'],
      compositionFocus: 'Fileiras roxas de lavanda guiando até as montanhas douradas',
      shotIdea:
        'Agache entre as fileiras de lavanda na 13mm para criar linhas convergentes roxas apontando diretamente ao pôr do sol.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'kodak-portra-400',
      recommendedGuide: 'dynamic-symmetry',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-pedra-grande-atibaia',
      name: 'Pedra Grande (Atibaia)',
      neighborhood: 'Atibaia · Interior SP',
      bestTimes: ['Manhã Cedo', 'Golden Hour', 'Noite'],
      bikeAccess: 'viagem',
      difficulty: 'intermediario',
      photoStyles: ['Voo Livre & Parapente', 'Pôr do Sol 360°', 'Astrofotografia'],
      compositionFocus: 'Parapentes decolando da laje de pedra contra o céu aberto',
      shotIdea:
        'Com 1/1000s capture asas coloridas contra as montanhas — e fique após escurecer para praticar astrofotografia apoiado na rocha.',
      recommendedLens: 'wide',
      recommendedRecipeId: 'hasselblad-hncs',
      recommendedGuide: 'thirds',
      sceneId: 'serra-trilha',
    },
    {
      id: 'sp-petar-alto-ribeira',
      name: 'PETAR · Cavernas do Alto Ribeira',
      neighborhood: 'Iporanga · Vale do Ribeira',
      bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
      bikeAccess: 'viagem',
      difficulty: 'pro',
      photoStyles: ['Fachos de Luz em Caverna', 'Longa Exposição em Rio', 'Aventura RAW'],
      compositionFocus: 'Silhueta de explorador diante da boca iluminada da caverna',
      shotIdea:
        'Use AEB ±2EV em RAW DNG na entrada da Caverna de Santana ou Casa de Pedra para preservar a mata iluminada e as rochas internas.',
      recommendedLens: 'ultrawide',
      recommendedRecipeId: 'raw-neutral',
      recommendedGuide: 'center',
      sceneId: 'serra-trilha',
      patchOverride: { bracketingMode: 'aeb3_2ev', iso: 400 },
    },
  ],
);

// ============================================================================
// 10. BRASIL — EXPANSÃO (20 spots icônicos)
// ============================================================================
const BRASIL_SPOTS = makeZoneSpots('Brasil — Expansão', 'brasil', [
  {
    id: 'br-rj-arpoador',
    name: 'Pedra do Arpoador',
    neighborhood: 'Ipanema · Rio de Janeiro, RJ',
    bestTimes: ['Golden Hour', 'Hora Azul'],
    bikeAccess: 'viagem',
    difficulty: 'iniciante',
    photoStyles: ['Pôr do Sol Icônico', 'Silhuetas & Morro Dois Irmãos', 'Mar & Cidade'],
    compositionFocus: 'Curva da praia de Ipanema conduzindo ao Morro Dois Irmãos',
    shotIdea:
      'Use 69mm (3x) no momento em que o sol desce atrás do Dois Irmãos para comprimir surfistas, espuma dourada e montanhas.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'golden-spiral',
    sceneId: 'praia-entardecer',
  },
  {
    id: 'br-rj-escadaria-selaron',
    name: 'Escadaria Selarón',
    neighborhood: 'Lapa / Santa Teresa · Rio de Janeiro, RJ',
    bestTimes: ['Manhã Cedo'],
    bikeAccess: 'viagem',
    difficulty: 'iniciante',
    photoStyles: ['Mosaico & Cor Intensa', 'Simetria Vertical', 'Street Carioca'],
    compositionFocus: 'Degraus vermelhos, amarelos e azuis subindo em eixo central',
    shotIdea:
      'Chegue às 7h da manhã para fotografar a escadaria limpa com um único morador subindo em contraste com os azulejos.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'ricoh-gr-positive',
    recommendedGuide: 'center',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'br-rj-mirante-dona-marta',
    name: 'Mirante Dona Marta',
    neighborhood: 'Santa Teresa · Rio de Janeiro, RJ',
    bestTimes: ['Manhã Cedo', 'Hora Azul'],
    bikeAccess: 'viagem',
    difficulty: 'intermediario',
    photoStyles: ['Nascer do Sol Épico', 'Pão de Açúcar & Baía', 'Compressão 69mm'],
    compositionFocus: 'Pão de Açúcar emergindo de nuvens baixas sob luz alaranjada',
    shotIdea:
      'Chegue 30 minutos antes do nascer do sol e alterne entre 24mm (vista completa) e 69mm (Pão de Açúcar e barcos na bruma).',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'hasselblad-hncs',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'br-rj-parque-lage',
    name: 'Parque Lage',
    neighborhood: 'Jardim Botânico · Rio de Janeiro, RJ',
    bestTimes: ['Manhã Cedo', 'Chuva'],
    bikeAccess: 'viagem',
    difficulty: 'zero',
    photoStyles: ['Arquitetura & Floresta', 'Reflexo na Piscina', 'Simetria'],
    compositionFocus: 'Arcos do palacete refletidos na água com o Corcovado acima',
    shotIdea:
      'Posicione a lente perto da borda da piscina central para espelhar os arcos clássicos e a floresta da Tijuca.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'fuji-classic-chrome',
    recommendedGuide: 'center',
    sceneId: 'serra-trilha',
  },
  {
    id: 'br-mg-ouro-preto',
    name: 'Centro Histórico de Ouro Preto',
    neighborhood: 'Ouro Preto, MG',
    bestTimes: ['Manhã Cedo', 'Golden Hour', 'Chuva'],
    bikeAccess: 'viagem',
    difficulty: 'intermediario',
    photoStyles: ['Barroco Mineiro', 'Ladeiras de Pedra', 'Neblina & Luz Quente'],
    compositionFocus: 'Telhados coloniais em camadas com torres de igrejas na bruma',
    shotIdea:
      'Use a 69mm do alto de uma ladeira no amanhecer para empilhar igrejas, sinos e neblina sobre as montanhas de Minas.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'fuji-classic-neg',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'br-mg-inhotim',
    name: 'Instituto Inhotim',
    neighborhood: 'Brumadinho, MG',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'viagem',
    difficulty: 'iniciante',
    photoStyles: ['Arte Contemporânea', 'Jardins Botânicos', 'Minimalismo & Escala'],
    compositionFocus: 'Pavilhões de arte dialogando com lagos e palmeiras raras',
    shotIdea:
      'Aguarde visitantes solitários atravessarem galerias como a Adriana Varejão ou a Claudia Andujar para criar retratos arquitetônicos.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'hasselblad-hncs',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'br-rj-paraty',
    name: 'Centro Histórico de Paraty',
    neighborhood: 'Paraty, RJ',
    bestTimes: ['Manhã Cedo', 'Hora Azul', 'Chuva'],
    bikeAccess: 'viagem',
    difficulty: 'iniciante',
    photoStyles: ['Reflexo da Maré Cheia', 'Portas Coloridas', 'Noite de Lampiões'],
    compositionFocus: 'Casarões coloniais espelhados nas ruas alagadas pela maré',
    shotIdea:
      'Na maré alta ou pós-chuva, encoste a lente perto da água sobre o pé-de-moleque para criar simetria perfeita das fachadas.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-classic-chrome',
    recommendedGuide: 'center',
    sceneId: 'praia-entardecer',
  },
  {
    id: 'br-ba-chapada-diamantina',
    name: 'Chapada Diamantina · Morro do Pai Inácio',
    neighborhood: 'Palmeiras, BA',
    bestTimes: ['Golden Hour', 'Hora Azul'],
    bikeAccess: 'viagem',
    difficulty: 'intermediario',
    photoStyles: ['Paisagem Épica', 'Cânions & Platôs', 'Silhueta de Aventura'],
    compositionFocus: 'Cadeia de morros tabulares sob raios crepusculares',
    shotIdea:
      'Use AEB ±1EV e 65:24 panorâmico para registrar a imensidão dos platôs dourados com nuvens dramáticas.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
    patchOverride: { aspectRatio: '65:24', bracketingMode: 'aeb3_1ev' },
  },
  {
    id: 'br-ba-pelourinho',
    name: 'Pelourinho · Salvador',
    neighborhood: 'Centro Histórico · Salvador, BA',
    bestTimes: ['Manhã Cedo', 'Golden Hour', 'Noite'],
    bikeAccess: 'viagem',
    difficulty: 'intermediario',
    photoStyles: ['Cores Vibrantes', 'Cultura & Percussão', 'Street Documental'],
    compositionFocus: 'Ladeira sinuosa de sobrados pastéis levando à igreja azul',
    shotIdea:
      'Combine o colorido das fachadas baianas com luz lateral da tarde e ritmo humano em Snap Focus 2,5m.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'golden-spiral',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'br-ma-lencois-maranhenses',
    name: 'Lençóis Maranhenses',
    neighborhood: 'Barreirinhas / Atins, MA',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'viagem',
    difficulty: 'avancado',
    photoStyles: ['Minimalismo em Dunas', 'Curvas & Sombras', 'Lagoas Turquesa'],
    compositionFocus: 'Cristas em “S” das dunas dividindo sol dourado e sombra profunda',
    shotIdea:
      'No fim de tarde, use 69mm (3x) para abstrair curvas de areia e lagoas verdes em pura geometria orgânica.',
    recommendedLens: 'tele3x',
    recommendedRecipeId: 'hasselblad-hncs',
    recommendedGuide: 'golden-spiral',
    sceneId: 'praia-entardecer',
  },
  {
    id: 'br-go-chapada-veadeiros',
    name: 'Chapada dos Veadeiros',
    neighborhood: 'Alto Paraíso / São Jorge, GO',
    bestTimes: ['Manhã Cedo', 'Golden Hour', 'Noite'],
    bikeAccess: 'viagem',
    difficulty: 'avancado',
    photoStyles: ['Cachoeiras Longa Expo', 'Cerrado & Quartzito', 'Via Láctea'],
    compositionFocus: 'Quedas d’água sedosas emolduradas por paredões de rocha do Cerrado',
    shotIdea:
      'Fotografe os Saltos do Rio Preto a 1/4s apoiado de dia e volte à noite sob o céu limpo do Cerrado para 12s de estrelas.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
  },
  {
    id: 'br-to-jalapao',
    name: 'Jalapão · Dunas & Fervedouros',
    neighborhood: 'Mateiros, TO',
    bestTimes: ['Golden Hour', 'Manhã Cedo'],
    bikeAccess: 'viagem',
    difficulty: 'avancado',
    photoStyles: ['Dunas Alaranjadas', 'Água Cristalina', 'Contraste Complementar'],
    compositionFocus: 'Areia dourado-alaranjada contra o céu azul profundo e a Serra do Espírito Santo',
    shotIdea:
      'Exponha em -0.5 EV nas Dunas ao pôr do sol para intensificar o laranja natural da areia contra o azul complementar.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'golden-spiral',
    sceneId: 'praia-entardecer',
  },
  {
    id: 'br-sc-lagoinha-do-leste',
    name: 'Lagoinha do Leste · Florianópolis',
    neighborhood: 'Sul da Ilha · Florianópolis, SC',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'viagem',
    difficulty: 'intermediario',
    photoStyles: ['Trilha Costeira', 'Morro da Coroa', 'Escala de Aventura'],
    compositionFocus: 'Rocha suspensa do Morro da Coroa sobre a praia selvagem e a lagoa',
    shotIdea:
      'Da subida do Morro da Coroa, use 13mm para incluir a pedra em primeiro plano, a faixa de areia ao meio e o oceano atrás.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'thirds',
    sceneId: 'praia-entardecer',
  },
  {
    id: 'br-rs-canion-itaimbezinho',
    name: 'Cânion Itaimbezinho',
    neighborhood: 'Cambará do Sul, RS',
    bestTimes: ['Manhã Cedo', 'Chuva'],
    bikeAccess: 'viagem',
    difficulty: 'intermediario',
    photoStyles: ['Paredões Verticais', 'Araucárias & Neblina', 'Panorama 65:24'],
    compositionFocus: 'Fenda vertiginosa do cânion guiando o olhar em profundidade',
    shotIdea:
      'Vá cedo antes da viração fechar o cânion; use 13mm e AEB ±1EV para segurar a profundidade sombria do abismo.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'hasselblad-hncs',
    recommendedGuide: 'center',
    sceneId: 'serra-trilha',
  },
  {
    id: 'br-rs-orla-guaiba',
    name: 'Orla do Guaíba · Porto Alegre',
    neighborhood: 'Centro / Praia de Belas · Porto Alegre, RS',
    bestTimes: ['Golden Hour', 'Hora Azul'],
    bikeAccess: 'viagem',
    difficulty: 'zero',
    photoStyles: ['Pôr do Sol Espelhado', 'Arquitetura Contemporânea', 'Silhuetas'],
    compositionFocus: 'Passarelas minimalistas e silhuetas frente ao pôr do sol no Guaíba',
    shotIdea:
      'Alinhe os decks de madeira e a Usina do Gasômetro como silhuetas limpas contra o céu incendiado de Porto Alegre.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'kodak-portra-400',
    recommendedGuide: 'thirds',
    sceneId: 'praia-entardecer',
  },
  {
    id: 'br-pr-opera-arame-mon',
    name: 'Ópera de Arame & Museu Oscar Niemeyer',
    neighborhood: 'Curitiba, PR',
    bestTimes: ['Manhã Cedo', 'Golden Hour', 'Hora Azul'],
    bikeAccess: 'viagem',
    difficulty: 'iniciante',
    photoStyles: ['Arquitetura Icônica', 'Estrutura Metálica', 'Espelhos d’Água'],
    compositionFocus: 'O “Olho” do MON refletido no espelho d’água e tubos da Ópera',
    shotIdea:
      'Fotografe o Olho do MON bem rente ao espelho d’água na Hora Azul para dobrar a geometria de Niemeyer.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'leica-m11-mono',
    recommendedGuide: 'center',
    sceneId: 'centro-shadows',
  },
  {
    id: 'br-pe-olinda-recife-antigo',
    name: 'Olinda & Recife Antigo',
    neighborhood: 'Olinda / Recife, PE',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'viagem',
    difficulty: 'iniciante',
    photoStyles: ['Cores Tropicais', 'Ladeiras & Coqueiros', 'Mar ao Fundo'],
    compositionFocus: 'Casario colorido em primeiro plano descendo até o mar do Recife',
    shotIdea:
      'Do Alto da Sé, use 24mm e 69mm para enquadrar telhados antigos, coqueiros e a faixa azul do Atlântico.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'ricoh-gr-positive',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
  },
  {
    id: 'br-pe-fernando-de-noronha',
    name: 'Fernando de Noronha · Baía do Sancho',
    neighborhood: 'Fernando de Noronha, PE',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'viagem',
    difficulty: 'intermediario',
    photoStyles: ['Falésias & Água Esmeralda', 'Morro Dois Irmãos', 'Natureza Selvagem'],
    compositionFocus: 'Mirante alto revelando o degradê do verde-água ao azul profundo',
    shotIdea:
      'Na Baía dos Porcos e no Sancho, fotografe em RAW com Velvia 50 para preservar cada tonalidade de turquesa sem estourar a areia.',
    recommendedLens: 'wide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'golden-spiral',
    sceneId: 'praia-entardecer',
  },
  {
    id: 'br-ms-bonito',
    name: 'Bonito · Rio da Prata & Gruta Azul',
    neighborhood: 'Bonito, MS',
    bestTimes: ['Manhã Cedo', 'Meio-Dia / Sombras'],
    bikeAccess: 'viagem',
    difficulty: 'avancado',
    photoStyles: ['Transparência Extrema', 'Facho Azul em Gruta', 'Natureza'],
    compositionFocus: 'Facho de sol penetrando a gruta e acendendo o azul cobalto da lagoa',
    shotIdea:
      'Na Gruta do Lago Azul, exponha em -0.7 EV com RAW DNG para proteger o feixe de luz e manter o azul profundo da água.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'hasselblad-hncs',
    recommendedGuide: 'center',
    sceneId: 'serra-trilha',
  },
  {
    id: 'br-pr-foz-do-iguacu',
    name: 'Cataratas do Iguaçu',
    neighborhood: 'Foz do Iguaçu, PR',
    bestTimes: ['Manhã Cedo', 'Golden Hour'],
    bikeAccess: 'viagem',
    difficulty: 'avancado',
    photoStyles: ['Força da Água', 'Arco-Íris na Névoa', 'Longa vs. Curta Expo'],
    compositionFocus: 'Passarela da Garganta do Diabo sumindo na nuvem de borrifos',
    shotIdea:
      'Teste 1/1000s (explosão bruta da água) e 1/4s apoiado no corrimão (véu contínuo) protegendo a lente dos respingos.',
    recommendedLens: 'ultrawide',
    recommendedRecipeId: 'fuji-velvia-50',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'serra-trilha',
  },
]);

export const PHOTO_SPOTS: PhotoSpot[] = [
  ...CENTRO_SPOTS,
  ...PAULISTA_SPOTS,
  ...MINHOCAO_SPOTS,
  ...LIBERDADE_SPOTS,
  ...VILA_MADALENA_SPOTS,
  ...IBIRAPUERA_SPOTS,
  ...ZONA_LESTE_SPOTS,
  ...ZONA_NORTE_SPOTS,
  ...SP_CAPITAL_EXTENDED_SPOTS,
  ...SP_ENTORNO_SPOTS,
  ...LITORAL_SP_SPOTS,
  ...INTERIOR_SP_SPOTS,
  ...BRASIL_SPOTS,
  ...BRASIL_EXTENDED_SPOTS,
];

export interface SpotFilterOptions {
  region?: SpotRegion | 'all';
  zone?: SpotZone | 'all';
  bikeOnly?: boolean;
  style?: string;
  query?: string;
  difficulty?: SpotDifficulty | 'all';
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getPhotoSpotById(id: string): PhotoSpot | undefined {
  return PHOTO_SPOTS.find((spot) => spot.id === id);
}

export function filterPhotoSpots(options: SpotFilterOptions = {}): PhotoSpot[] {
  const normalizedQuery = options.query ? normalizeText(options.query.trim()) : '';
  const normalizedStyle = options.style ? normalizeText(options.style.trim()) : '';

  return PHOTO_SPOTS.filter((spot) => {
    if (options.region && options.region !== 'all' && spot.region !== options.region) {
      return false;
    }
    if (options.zone && options.zone !== 'all' && spot.zone !== options.zone) {
      return false;
    }
    if (options.bikeOnly && spot.bikeAccess === 'viagem') {
      return false;
    }
    if (
      options.difficulty &&
      options.difficulty !== 'all' &&
      spot.difficulty !== options.difficulty
    ) {
      return false;
    }
    if (normalizedStyle) {
      const matchesStyle = spot.photoStyles.some((s) =>
        normalizeText(s).includes(normalizedStyle),
      );
      if (!matchesStyle) {
        return false;
      }
    }
    if (normalizedQuery) {
      const haystack = normalizeText(
        [
          spot.name,
          spot.neighborhood,
          spot.zone,
          spot.compositionFocus,
          spot.shotIdea,
          ...spot.photoStyles,
        ].join(' '),
      );
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });
}

export interface ZoneSpotProgress {
  zone: SpotZone;
  region: SpotRegion;
  completed: number;
  total: number;
  pct: number;
}

export interface PortfolioSpotProgress {
  totalCompleted: number;
  totalSpots: number;
  overallPct: number;
  spCompleted: number;
  spTotal: number;
  spPct: number;
  spCapitalCompleted: number;
  spCapitalTotal: number;
  litoralSpCompleted: number;
  litoralSpTotal: number;
  interiorSpCompleted: number;
  interiorSpTotal: number;
  spEntornoCompleted: number;
  spEntornoTotal: number;
  brasilCompleted: number;
  brasilTotal: number;
  brasilPct: number;
  totalSpotXp: number;
  zones: ZoneSpotProgress[];
}

export function computePortfolioSpotProgress(
  completedSpotIds: readonly string[] = [],
): PortfolioSpotProgress {
  const completedSet = new Set(completedSpotIds);

  let totalCompleted = 0;
  let spCapitalCompleted = 0;
  let spCapitalTotal = 0;
  let litoralSpCompleted = 0;
  let litoralSpTotal = 0;
  let interiorSpCompleted = 0;
  let interiorSpTotal = 0;
  let spEntornoCompleted = 0;
  let spEntornoTotal = 0;
  let brasilCompleted = 0;
  let brasilTotal = 0;
  let totalSpotXp = 0;

  const zoneMap = new Map<SpotZone, { region: SpotRegion; completed: number; total: number }>();
  for (const zone of SPOT_ZONES) {
    const defaultRegion: SpotRegion =
      zone.startsWith('Brasil')
        ? 'brasil'
        : zone === 'Litoral Norte SP' || zone === 'Baixada Santista & Litoral Sul SP'
          ? 'litoral-sp'
          : zone.startsWith('Interior SP')
            ? 'interior-sp'
            : zone === 'Trilhas & Litoral SP (Entorno)'
              ? 'sp-entorno'
              : 'sp-capital';
    zoneMap.set(zone, { region: defaultRegion, completed: 0, total: 0 });
  }

  for (const spot of PHOTO_SPOTS) {
    const done = completedSet.has(spot.id);
    const z = zoneMap.get(spot.zone)!;
    z.total += 1;

    if (spot.region === 'sp-capital') spCapitalTotal += 1;
    else if (spot.region === 'litoral-sp') litoralSpTotal += 1;
    else if (spot.region === 'interior-sp') interiorSpTotal += 1;
    else if (spot.region === 'sp-entorno') spEntornoTotal += 1;
    else brasilTotal += 1;

    if (done) {
      totalCompleted += 1;
      totalSpotXp += spot.xp;
      z.completed += 1;
      if (spot.region === 'sp-capital') spCapitalCompleted += 1;
      else if (spot.region === 'litoral-sp') litoralSpCompleted += 1;
      else if (spot.region === 'interior-sp') interiorSpCompleted += 1;
      else if (spot.region === 'sp-entorno') spEntornoCompleted += 1;
      else brasilCompleted += 1;
    }
  }

  const spTotal = spCapitalTotal + litoralSpTotal + interiorSpTotal + spEntornoTotal;
  const spCompleted =
    spCapitalCompleted + litoralSpCompleted + interiorSpCompleted + spEntornoCompleted;
  const totalSpots = PHOTO_SPOTS.length;

  const zones: ZoneSpotProgress[] = SPOT_ZONES.map((zone) => {
    const entry = zoneMap.get(zone)!;
    return {
      zone,
      region: entry.region,
      completed: entry.completed,
      total: entry.total,
      pct: entry.total === 0 ? 0 : Math.round((entry.completed / entry.total) * 100),
    };
  });

  return {
    totalCompleted,
    totalSpots,
    overallPct: totalSpots === 0 ? 0 : Math.round((totalCompleted / totalSpots) * 100),
    spCompleted,
    spTotal,
    spPct: spTotal === 0 ? 0 : Math.round((spCompleted / spTotal) * 100),
    spCapitalCompleted,
    spCapitalTotal,
    litoralSpCompleted,
    litoralSpTotal,
    interiorSpCompleted,
    interiorSpTotal,
    spEntornoCompleted,
    spEntornoTotal,
    brasilCompleted,
    brasilTotal,
    brasilPct: brasilTotal === 0 ? 0 : Math.round((brasilCompleted / brasilTotal) * 100),
    totalSpotXp,
    zones,
  };
}
