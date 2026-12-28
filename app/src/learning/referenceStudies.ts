import type { Lesson } from './curriculum.ts';
import type { AcademySkill, QuickMission } from './microLessons.ts';
import type { SpotSceneId } from './spotsAtlas.ts';

export type ReferenceStudyId =
  | 'cartier-bresson'
  | 'fan-ho'
  | 'saul-leiter'
  | 'moriyama'
  | 'salgado'
  | 'ansel-adams'
  | 'thomaz-farkas';

interface StudySource {
  title: string;
  institution: string;
  url: `https://${string}`;
}

export interface ReferenceStudy {
  id: ReferenceStudyId;
  author: string;
  title: string;
  technique: string;
  observation: string;
  exercise: string;
  review: string;
  illustrationAlt: string;
  work: StudySource;
  reading: StudySource & { note: string };
  atlasSpotId: string;
}

export const REFERENCE_STUDIES: Record<ReferenceStudyId, ReferenceStudy> = {
  'cartier-bresson': {
    id: 'cartier-bresson',
    author: 'Henri Cartier-Bresson',
    title: 'O gesto dentro do quadro',
    technique: 'Antecipação e ritmo visual',
    observation: 'Em Behind the Gare St. Lazare, o salto e seu reflexo organizam a imagem no mesmo instante. Observe como o gesto do corpo rima com a silhueta do cartaz ao fundo.',
    exercise: 'De um ponto fixo, enquadre uma poça ou faixa de luz. Fotografe três passagens em momentos diferentes, mantendo o enquadramento e usando 1/500 s como ponto de partida.',
    review: 'Escolha o quadro em que o gesto se separa do fundo e cria uma relação clara com o reflexo ou a linha da rua.',
    illustrationAlt: 'Cena urbana em preto e branco com movimento na rua.',
    work: {
      title: 'Behind the Gare St. Lazare (1932)',
      institution: 'Fundación Amparo y Manuel',
      url: 'https://www.amma.art/en/content/feature/354/artworks-70-henri-cartier-behind-the-gare-st.-lazare-paris-1932/',
    },
    reading: {
      title: 'Images à la sauvette / The Decisive Moment (1952)',
      institution: 'Fondation Henri Cartier-Bresson',
      url: 'https://www.henricartierbresson.org/wp-content/uploads/2016/12/Press-Kit-Images-a%CC%80-la-Sauvette-FHCB-GB.pdf',
      note: 'Compare a força de uma imagem isolada com a cadência entre páginas de uma sequência.',
    },
    atlasSpotId: 'sp-praca-da-se',
  },
  'fan-ho': {
    id: 'fan-ho',
    author: 'Fan Ho',
    title: 'A sombra como forma',
    technique: 'Claro-escuro e diagonal',
    observation: 'Em Approaching Shadow, a diagonal divide o muro em campos tonais e conduz o olho até uma figura pequena. Compare o peso da sombra com a área de parede iluminada.',
    exercise: 'Encontre uma sombra diagonal no concreto. Faça um quadro vazio e outro com uma silhueta posicionada na transição entre luz e sombra. Mantenha a exposição fixa.',
    review: 'Confira se a figura continua legível em miniatura e se a sombra conduz o olhar até ela.',
    illustrationAlt: 'Arquitetura de concreto com sombra diagonal e alto contraste em preto e branco.',
    work: {
      title: 'Approaching Shadow (1954)',
      institution: 'M+',
      url: 'https://www.mplus.org.hk/en/collection/objects/approaching-shadow-2015446/',
    },
    reading: {
      title: 'A Hong Kong Memoir',
      institution: 'M+ Shop',
      url: 'https://shop.mplus.org.hk/en/fan-ho%3A-hong-kong-memoir/9780990871200.html',
      note: 'Observe como as figuras humanas dão escala a becos, ruas e fachadas em cenas de alto contraste.',
    },
    atlasSpotId: 'sp-masp-vao-livre',
  },
  'saul-leiter': {
    id: 'saul-leiter',
    author: 'Saul Leiter',
    title: 'Cor que aparece por camadas',
    technique: 'Oclusão, reflexos e acento cromático',
    observation: 'Em Snow, a janela faz parte da composição e filtra o que se vê da calçada. Procure a relação entre a área pouco definida perto da câmera e a figura mais distante.',
    exercise: 'De um local abrigado, faça duas fotos do mesmo acento de cor. Primeiro enquadre diretamente. Depois introduza reflexo ou vidro na borda e desloque o celular até as camadas se separarem.',
    review: 'Compare os quadros em miniatura e identifique em qual deles o acento de cor orienta a leitura da cena.',
    illustrationAlt: 'Rua paulistana imaginada sob chuva, com reflexos e áreas de luz colorida.',
    work: {
      title: 'Snow (1960)',
      institution: 'Howard Greenberg Gallery',
      url: 'https://www.howardgreenberg.com/exhibitions/172/works/artworks-15038-saul-leiter-snow-1960/',
    },
    reading: {
      title: 'Early Color (Steidl, 2006)',
      institution: 'Saul Leiter Foundation',
      url: 'https://www.saulleiterfoundation.org/books',
      note: 'Procure situações em que vidro, vapor ou objetos próximos mudam a distribuição das cores.',
    },
    atlasSpotId: 'sp-praca-da-liberdade',
  },
  moriyama: {
    id: 'moriyama',
    author: 'Daidō Moriyama',
    title: 'Preto e branco de alto contraste',
    technique: 'Ponto de vista, textura e contraste',
    observation: 'Em Stray Dog, Misawa, o olhar frontal do cão domina a cena, apesar da textura áspera e dos limites escuros no quadro. Veja como a proximidade define a relação com o assunto.',
    exercise: 'Escolha um detalhe urbano ao alcance da calçada e fotografe em duas alturas. Revele o melhor quadro em preto e branco com duas intensidades de contraste, mantendo o corte.',
    review: 'Compare as versões e preserve os detalhes que sustentam o assunto antes de aumentar contraste ou grão.',
    illustrationAlt: 'Rua noturna em preto e branco, com reflexos intensos e sombras densas.',
    work: {
      title: 'Stray Dog, Misawa (1971)',
      institution: 'SFMOMA',
      url: 'https://www.sfmoma.org/artwork/80.320/',
    },
    reading: {
      title: 'How I Take Photographs (2019)',
      institution: 'Laurence King Publishing',
      url: 'https://www.laurenceking.com/products/daido-moriyama',
      note: 'Leia como Moriyama desenvolve sua observação a partir de caminhadas e retornos à rua.',
    },
    atlasSpotId: 'sp-largo-do-arouche',
  },
  salgado: {
    id: 'salgado',
    author: 'Sebastião Salgado',
    title: 'Escala e camadas na paisagem',
    technique: 'Planos tonais e sequência de paisagem',
    observation: 'Na série Genesis, compare o tom da água com o do céu e do gelo nas imagens antárticas. Observe como texturas e diferenças tonais tornam reconhecíveis planos que se sobrepõem.',
    exercise: 'De um mirante, fotografe um plano geral e um recorte em 3× a partir do mesmo ponto. Aproxime o recorte na edição do quadro geral para comparar enquadramentos equivalentes.',
    review: 'Monte uma dupla em que o plano geral situa o terreno e o recorte mostra uma textura ou camada que passava despercebida.',
    illustrationAlt: 'Serras em preto e branco que se sucedem em planos de tons diferentes.',
    work: {
      title: 'Genesis (série)',
      institution: 'International Center of Photography',
      url: 'https://www.icp.org/exhibitions/sebastiao-salgado-genesis',
    },
    reading: {
      title: 'Genesis (Taschen)',
      institution: 'Taschen',
      url: 'https://www.taschen.com/en/books/photography/05767/',
      note: 'Faça uma leitura por sequência, alternando panoramas e detalhes em cada conjunto de imagens.',
    },
    atlasSpotId: 'sp-pico-do-jaragua',
  },
  'ansel-adams': {
    id: 'ansel-adams',
    author: 'Ansel Adams',
    title: 'Antever os tons da revelação',
    technique: 'Visualização e contraste seletivo',
    observation: 'Em Moonrise, Hernandez, New Mexico, os pontos claros abaixo da lua ganham força contra um céu escuro. Repare na gradação de tons do céu até a linha das montanhas e na textura que permanece nas sombras.',
    exercise: 'Antes de fotografar um céu contrastado, decida quais áreas precisam conservar textura. Proteja as altas luzes no histograma e compare duas revelações da mesma captura com curvas diferentes.',
    review: 'Escolha a curva que preserva as gradações relevantes e deixa claro o ponto de maior interesse no quadro.',
    illustrationAlt: 'Costa ao crepúsculo, com gradações no céu e terreno escuro em primeiro plano.',
    work: {
      title: 'Moonrise, Hernandez, New Mexico (1941)',
      institution: 'Cleveland Museum of Art',
      url: 'https://www.clevelandart.org/art/1989.148',
    },
    reading: {
      title: 'The Negative',
      institution: 'Hachette',
      url: 'https://www.hachettebookgroup.com/titles/robert-baker/the-negative/9780821221860/?lens=ansel-adams',
      note: 'Use a ideia de visualização tonal para planejar o RAW digital e compare com a prática de filme descrita no livro.',
    },
    atlasSpotId: 'sp-praia-brava-ubatuba',
  },
  'thomaz-farkas': {
    id: 'thomaz-farkas',
    author: 'Thomaz Farkas',
    title: 'A cidade vista em novos ângulos',
    technique: 'Ponto de vista e geometria urbana',
    observation: 'Nas vistas do centro de São Paulo preservadas pelo IMS, observe como os edifícios Martinelli e Altino Arantes ajudam a ordenar o horizonte. Compare o que um ponto elevado deixa ver entre as fachadas.',
    exercise: 'Fotografe um edifício do nível da rua e de um ponto elevado acessível ao público. Em cada quadro, procure três linhas que guiem o olhar até a mesma construção.',
    review: 'Escolha uma dupla na qual a mudança de altura revela relações diferentes entre os edifícios.',
    illustrationAlt: 'Cena urbana imaginada com edifícios vistos de uma avenida elevada ao entardecer.',
    work: {
      title: 'Vista do centro da cidade, com destaque para os edifícios Altino Arantes e Martinelli',
      institution: 'Instituto Moreira Salles',
      url: 'https://ims.com.br/titular-colecao/thomaz-farkas/',
    },
    reading: {
      title: 'Thomaz Farkas: uma antologia pessoal (IMS, 2011)',
      institution: 'Instituto Moreira Salles',
      url: 'https://ims.com.br/2017/06/01/depoimento-joao-farkas/',
      note: 'Leia a apresentação do fotolivro e compare as escolhas de enquadramento dos retratos e da arquitetura.',
    },
    atlasSpotId: 'sp-martinelli',
  },
};

const STUDY_BY_SKILL: Record<AcademySkill, ReferenceStudyId> = {
  exposicao: 'ansel-adams',
  composicao: 'fan-ho',
  cor: 'saul-leiter',
  rua_sp: 'cartier-bresson',
  outdoor: 'salgado',
  raw_pro: 'ansel-adams',
};

const STUDY_BY_MODULE: Record<string, ReferenceStudyId> = {
  'mod-01-luz-triangulo': 'ansel-adams',
  'mod-02-composicao-olhar': 'fan-ho',
  'mod-03-cor-narrativa': 'saul-leiter',
  'mod-04-rua-sao-paulo': 'cartier-bresson',
  'mod-05-trilhas-praias': 'salgado',
  'mod-06-raw-homelab': 'ansel-adams',
};

const STUDY_BY_SCENE: Record<SpotSceneId, ReferenceStudyId> = {
  'paulista-neon': 'saul-leiter',
  'minhocao-sunset': 'thomaz-farkas',
  'centro-shadows': 'fan-ho',
  'serra-trilha': 'salgado',
  'praia-entardecer': 'ansel-adams',
};

export function referenceForSkill(skill: AcademySkill): ReferenceStudy {
  return REFERENCE_STUDIES[STUDY_BY_SKILL[skill]];
}

export function referenceForMission(mission: QuickMission): ReferenceStudy {
  return mission.context === 'noite_sp'
    ? REFERENCE_STUDIES.moriyama
    : referenceForSkill(mission.skill);
}

export function referenceForLesson(lesson: Lesson): ReferenceStudy | undefined {
  if (lesson.id === 'l12-noite-dramatica-sp') return REFERENCE_STUDIES.moriyama;
  const studyId = STUDY_BY_MODULE[lesson.moduleId];
  return studyId ? REFERENCE_STUDIES[studyId] : undefined;
}

export function referenceForScene(sceneId: SpotSceneId): ReferenceStudy {
  return REFERENCE_STUDIES[STUDY_BY_SCENE[sceneId]];
}
