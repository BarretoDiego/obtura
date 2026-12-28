/**
 * Obtura — Sistema de Micro-Aulas (120 lições), 10 Ranks Progressivos (Zero → Profissional),
 * 24 Missões Relâmpago (5–15 min) e Calculadora de Progresso/Maestria.
 */

import type { CompositionGuide, ManualCameraSettings } from '../camera/presets.ts';
import { LESSONS } from './curriculum.ts';
import { FIELD_MISSIONS } from './missions.ts';

export type AcademySkill =
  | 'exposicao'
  | 'composicao'
  | 'cor'
  | 'rua_sp'
  | 'outdoor'
  | 'raw_pro';

export const SKILL_LABELS: Record<AcademySkill, string> = {
  exposicao: 'Exposição & Luz',
  composicao: 'Composição & Geometria',
  cor: 'Cor & Kelvin',
  rua_sp: 'Rua SP & Bike',
  outdoor: 'Trilhas & Praias',
  raw_pro: 'RAW & Fluxo Pro',
};

export const ALL_SKILLS: readonly AcademySkill[] = [
  'exposicao',
  'composicao',
  'cor',
  'rua_sp',
  'outdoor',
  'raw_pro',
];

export interface ProgressionRank {
  rank: number;
  id: string;
  title: string;
  minXp: number;
  subtitle: string;
  badge: string;
  trackIndex: number;
}

export const PROGRESSION_RANKS: ProgressionRank[] = [
  {
    rank: 1,
    id: 'rank-01-primeiro-olhar',
    title: 'Nível 0 — Primeiro Olhar',
    minXp: 0,
    subtitle: 'Fundamentos de câmera, segurar o S24, luz e foco',
    badge: 'R1',
    trackIndex: 1,
  },
  {
    rank: 2,
    id: 'rank-02-aprendiz-luz',
    title: 'Aprendiz de Luz',
    minXp: 250,
    subtitle: 'Triângulo de exposição, EV, histograma e medição',
    badge: 'R2',
    trackIndex: 2,
  },
  {
    rank: 3,
    id: 'rank-03-olho-geometrico',
    title: 'Olho Geométrico',
    minXp: 600,
    subtitle: 'Composição clássica, linhas, espaço negativo e camadas',
    badge: 'R3',
    trackIndex: 3,
  },
  {
    rank: 4,
    id: 'rank-04-colorista-urbano',
    title: 'Colorista Urbano',
    minXp: 1050,
    subtitle: 'Kelvin criativo, harmonias de cor, contrastes e receitas',
    badge: 'R4',
    trackIndex: 4,
  },
  {
    rank: 5,
    id: 'rank-05-caminhante-sp',
    title: 'Caminhante de SP',
    minXp: 1600,
    subtitle: 'Fotografia de rua diurna, luz dura, gestos e ética',
    badge: 'R5',
    trackIndex: 5,
  },
  {
    rank: 6,
    id: 'rank-06-ciclista-snap',
    title: 'Ciclista de Rua (Snap)',
    minXp: 2250,
    subtitle: 'Zone focusing / hiperfocal, saque rápido de bike, panning',
    badge: 'R6',
    trackIndex: 6,
  },
  {
    rank: 7,
    id: 'rank-07-fotografo-noturno',
    title: 'Fotógrafo Noturno',
    minXp: 3000,
    subtitle: 'Neon, chuva, reflexos, sombras dramáticas, CineStill 800T',
    badge: 'R7',
    trackIndex: 7,
  },
  {
    rank: 8,
    id: 'rank-08-explorador-outdoor',
    title: 'Explorador Outdoor',
    minXp: 3850,
    subtitle: 'Trilhas, mirantes 69mm, praias, longa exposição e astro',
    badge: 'R8',
    trackIndex: 8,
  },
  {
    rank: 9,
    id: 'rank-09-artifice-raw',
    title: 'Artífice RAW & Darkroom',
    minXp: 4800,
    subtitle: 'DNG 12/16-bit, curva fílmica, receitas próprias, AEB',
    badge: 'R9',
    trackIndex: 9,
  },
  {
    rank: 10,
    id: 'rank-10-profissional-completo',
    title: 'Profissional Completo',
    minXp: 6000,
    subtitle: 'Narrativa com câmeras paralelas, ensaio autoral e fluxo Homelab',
    badge: 'PRO',
    trackIndex: 10,
  },
];

export interface MicroLesson {
  id: string;
  trackIndex: number;
  trackTitle: string;
  order: number;
  title: string;
  skill: AcademySkill;
  durationMin: 1 | 2 | 3;
  xp: number;
  concept: string;
  actionTask: string;
  quickTip: string;
  presetId?: string;
  guide?: CompositionGuide;
  cameraPatch?: Partial<ManualCameraSettings>;
}

interface MicroLessonSeed {
  title: string;
  skill: AcademySkill;
  durationMin: 1 | 2 | 3;
  concept: string;
  actionTask: string;
  quickTip: string;
  presetId?: string;
  guide?: CompositionGuide;
  cameraPatch?: Partial<ManualCameraSettings>;
}

interface TrackBlueprint {
  trackIndex: number;
  trackTitle: string;
  xpPerLesson: number;
  lessons: MicroLessonSeed[];
}

const TRACK_BLUEPRINTS: TrackBlueprint[] = [
  // =========================================================================
  // TRILHA 1 — Nível 0: Primeiro Olhar (12 micro-aulas · 25 XP)
  // =========================================================================
  {
    trackIndex: 1,
    trackTitle: 'Nível 0 — Primeiro Olhar',
    xpPerLesson: 25,
    lessons: [
      {
        title: 'Limpe as 3 lentes antes de fotografar',
        skill: 'exposicao',
        durationMin: 1,
        concept:
          'Gordura dos dedos na lente cria véu esbranquiçado e halos feios em luzes fortes, destruindo contraste mesmo no melhor sensor. Esse hábito de 3 segundos melhora mais sua nitidez do que qualquer edição.',
        actionTask:
          'Passe a barra limpa da camiseta em movimentos circulares nas 3 lentes traseiras do S24 e fotografe uma lâmpada antes e depois.',
        quickTip: 'Se postes à noite parecerem riscados, quase sempre é lente engordurada.',
        guide: 'none',
      },
      {
        title: 'Pegada firme de duas mãos no S24',
        skill: 'exposicao',
        durationMin: 1,
        concept:
          'Segurar o celular com os braços esticados amplifica o tremor natural das mãos. Trazer os cotovelos perto do tronco cria um tripé humano instantâneo e deixa suas fotos mais nítidas.',
        actionTask:
          'Aproxime os cotovelos das costelas, apoie a base do S24 na palma esquerda e dispare com o polegar direito.',
        quickTip: 'Pense em segurar uma câmera compacta, não em digitar mensagem.',
        cameraPatch: { lensId: 'wide', oisEnabled: true },
      },
      {
        title: 'Respire, expire e clique sem tremer',
        skill: 'exposicao',
        durationMin: 1,
        concept:
          'No instante em que você aperta o obturador com força, o corpo dá um micro-tranco que borra a imagem. A pausa natural logo após soltar o ar é o momento mais estável do seu corpo.',
        actionTask:
          'Inspire devagar, solte metade do ar e toque suavemente no obturador mantendo o celular parado por meio segundo após o clique.',
        quickTip: 'Esse hábito faz diferença brutal abaixo de 1/60s à noite.',
        cameraPatch: { lensId: 'wide', shutterSpeedSec: 1 / 60 },
      },
      {
        title: 'As 3 lentes físicas do Galaxy S24',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Seu S24 não tem “um zoom só”: são três câmeras físicas distintas — 13mm (0.6x) super aberta, 24mm (1x) principal de maior sensor e 69mm (3x) teleobjetiva óptica. Cada uma muda a perspectiva da cena.',
        actionTask:
          'Do mesmo lugar na sala ou varanda, faça 3 fotos alternando 0.6x, 1x e 3x e compare como o fundo cresce ou encolhe.',
        quickTip: 'Na dúvida ou com pouca luz, a 24mm (1x) sempre tem o melhor sensor.',
        cameraPatch: { lensId: 'wide' },
      },
      {
        title: 'Fuja do zoom digital: dê passos ou troque de lente',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Usar zoom 2x ou 2.9x no celular apenas recorta e estica os pixels, perdendo detalhe real. Dar dois passos à frente ou pular direto para a 3x (69mm) preserva nitidez óptica verdadeira.',
        actionTask:
          'Fotografe um objeto a 3 metros usando 24mm de perto e depois dê passos para trás usando 69mm (3x).',
        quickTip: 'Trate seu S24 como um kit de 3 lentes fixas profissionais: 13, 24 e 69mm.',
        cameraPatch: { lensId: 'tele3x' },
      },
      {
        title: 'Encontre a direção da luz principal',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Fotografar é literalmente desenhar com luz. Antes de levantar o celular, pare 2 segundos e identifique de onde vem a fonte mais forte (janela, sol, poste ou vitrine) e para onde apontam as sombras.',
        actionTask:
          'Aponte para uma caneca ou planta perto de uma janela e gire 360° ao redor dela observando onde nasce a sombra.',
        quickTip: 'A luz vinda de 45° a 90° de lado cria textura e tridimensionalidade imediata.',
        guide: 'thirds',
      },
      {
        title: 'Retrato fácil: luz de janela a 45 graus',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'A luz que entra por uma janela é grande e suave, funcionando como um estúdio profissional gratuito. Posicionar o assunto de lado para a janela modela o rosto sem sombras duras debaixo dos olhos.',
        actionTask:
          'Fotografe alguém (ou um objeto com textura) a 1 metro de uma janela com as luzes do teto apagadas.',
        quickTip: 'Apagar lâmpadas amarelas do teto evita mistura de cores estranha na pele.',
        cameraPatch: { lensId: 'wide', lutId: 'portra-warm', evCompensation: -0.3 },
      },
      {
        title: 'Foco intencional no ponto exato',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Confiar sempre no autofoco aleatório faz a câmera focar no fundo ou num galho na frente do protagonista. Escolher conscientemente onde o plano nítido cai dá comando imediato à foto.',
        actionTask:
          'Coloque um objeto perto (30cm) e outro atrás (2m) e faça duas fotos alternando o foco entre eles.',
        quickTip: 'Em retratos, a regra absoluta é foco cravado no olho mais próximo da câmera.',
        cameraPatch: { lensId: 'wide', focusDistanceMeters: 'auto' },
      },
      {
        title: 'A disciplina do horizonte reto',
        skill: 'composicao',
        durationMin: 1,
        concept:
          'Um horizonte torto em 3° ou 4° gera desconforto visual imediato e faz a foto parecer descuidada, especialmente na praia ou em avenidas. Usar o nível eletrônico transforma o acabamento em segundos.',
        actionTask:
          'Abra o Visor Pro e alinhe uma mesa, janela ou rua deixando o indicador de inclinação abaixo de 1°.',
        quickTip: 'Em arquitetura, alinhe as linhas verticais centrais dos prédios com a grade.',
        guide: 'thirds',
      },
      {
        title: 'Escaneie as 4 bordas antes de clicar',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Iniciantes olham só para o centro da tela e deixam lixeiras, braços cortados ou postes entrando pelas beiradas. Passar os olhos rapidamente pelos 4 cantos do visor limpa a foto na hora do clique.',
        actionTask:
          'Monte uma foto de um objeto na mesa, escaneie os 4 cantos e remova ou mude de ângulo tudo que distrair nas bordas.',
        quickTip: 'Um passo de 30cm para o lado costuma resolver 80% das distrações de fundo.',
        guide: 'thirds',
      },
      {
        title: 'Um único protagonista por quadro',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Quando você tenta incluir tudo na foto, o espectador não sabe para onde olhar. Decida em uma frase qual é o assunto principal e sacrifique o resto sem dó.',
        actionTask:
          'Escolha uma cena cheia de coisas, diga em voz baixa “esta foto é sobre X” e aproxime-se até X dominar o quadro.',
        quickTip: 'Se um elemento não ajuda a contar a história de X, ele está atrapalhando.',
        guide: 'thirds',
      },
      {
        title: 'Proporções 4:3, 3:2, 16:9 e 65:24',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'O sensor do S24 é nativamente 4:3 (máxima área capturada). 3:2 remete às câmeras 35mm clássicas, 16:9 tem cara de cinema urbano e 65:24 (XPan) brilha em panoramas de praia e avenidas.',
        actionTask:
          'Alterne o aspecto entre 4:3, 3:2 e 65:24 no Visor Pro na mesma cena e perceba como a composição muda.',
        quickTip: 'Na dúvida, fotografe em 4:3 ou 3:2 para manter margem extra de edição.',
        cameraPatch: { aspectRatio: '3:2' },
      },
    ],
  },

  // =========================================================================
  // TRILHA 2 — Aprendiz de Luz (12 micro-aulas · 30 XP)
  // =========================================================================
  {
    trackIndex: 2,
    trackTitle: 'Aprendiz de Luz',
    xpPerLesson: 30,
    lessons: [
      {
        title: 'Abertura fixa no S24: simplificando o triângulo',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Em câmeras com lentes intercambiáveis você ajusta abertura, obturador e ISO. No Galaxy S24 a abertura de cada lente é fixa (f/1.8 na 24mm), o que torna o controle manual muito mais direto: você domina S e ISO.',
        actionTask:
          'Observe no Visor Pro a abertura fixa ao alternar entre 13mm (f/2.2), 24mm (f/1.8) e 69mm (f/2.4).',
        quickTip: 'f/1.8 deixa entrar quase o dobro de luz que f/2.4 — por isso a 24mm vence à noite.',
        cameraPatch: { lensId: 'wide' },
      },
      {
        title: 'Obturador rápido (1/1000s) vs. lento (1/15s)',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'A velocidade do obturador mede por quanto tempo o sensor recebe luz. Velocidades rápidas congelam gotas e ciclistas; velocidades lentas deixam mais luz entrar e transformam movimento em rastro.',
        actionTask:
          'Abra uma torneira ou acene a mão diante da câmera e clique em 1/1000s e depois em 1/15s.',
        quickTip: 'Sempre que dobrar a velocidade (1/250s → 1/500s), entra metade da luz.',
        cameraPatch: { shutterSpeedSec: 1 / 1000, iso: 'auto' },
      },
      {
        title: 'Regra recíproca: o limite da mão livre',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Sem estabilização, a velocidade mínima segura na mão é 1 dividido pela distância focal em 35mm (ex.: 1/24s na 24mm, 1/70s na 69mm). Lentes mais fechadas ampliam qualquer tremor.',
        actionTask:
          'Teste a tele 69mm (3x) em 1/15s vs. 1/125s na mão livre e dê zoom na foto para ver a diferença.',
        quickTip: 'O Coach ao Vivo do Obtura calcula essa regra automaticamente para cada lente.',
        cameraPatch: { lensId: 'tele3x', shutterSpeedSec: 1 / 125 },
      },
      {
        title: 'OIS óptico: onde ele existe no S24',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'A estabilização óptica (OIS) compensa micro-tremores das suas mãos, mas NÃO congela pessoas andando! Além disso, no S24 o OIS existe na 24mm e na 69mm, mas não na 13mm ultra-angular.',
        actionTask:
          'Em luz interna, compare uma foto estática em 1/20s na 24mm com OIS ligado e desligado.',
        quickTip: 'Se o assunto está correndo, só um obturador rápido (1/500s+) resolve.',
        cameraPatch: { lensId: 'wide', oisEnabled: true, shutterSpeedSec: 1 / 30 },
      },
      {
        title: 'ISO: ganho de sinal e a zona limpa do S24',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'ISO não cria luz nova — ele amplifica o sinal elétrico do sensor, trazendo junto ruído em valores altos. No S24, ISO 50 a 400 é cristalino; 800 é ótimo para noite; acima de 1600 pede RAW DNG.',
        actionTask:
          'Em um quarto com luz suave, faça cliques manuais em ISO 100, 800 e 3200 e inspecione as áreas escuras.',
        quickTip: 'Prefira sempre ISO alto + foto nítida a ISO 50 + foto tremida.',
        cameraPatch: { iso: 800, captureFormat: 'raw+jpeg' },
      },
      {
        title: 'Compensação EV: controle rápido em 1 toque',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Quando ISO ou obturador está em Auto, o dial de EV diz à câmera: “quero esta cena mais clara (+EV) ou mais dramática e escura (-EV)”. É o atalho mais rápido na fotografia de rua.',
        actionTask:
          'Fotografe uma parede iluminada pelo sol em +0.7 EV, 0 EV e -1.0 EV e compare a textura.',
        quickTip: 'Deixar -0.3 EV como padrão diurno quase sempre entrega cores mais ricas no S24.',
        cameraPatch: { evCompensation: -0.3, iso: 'auto', shutterSpeedSec: 'auto' },
      },
      {
        title: 'Lendo o histograma em 3 segundos',
        skill: 'exposicao',
        durationMin: 3,
        concept:
          'O histograma é um gráfico de montanhas que mostra quantos pixels existem do preto (esquerda) ao branco (direita). Ele não sofre influência do brilho da sua tela sob o sol.',
        actionTask:
          'Aponte o Visor Pro para uma janela clara e depois para um canto escuro observando o gráfico deslizar da direita para a esquerda.',
        quickTip: 'Não existe “histograma perfeito” único: noite pede massa à esquerda; neve pede à direita.',
        cameraPatch: { evCompensation: 0 },
      },
      {
        title: 'Zebra 95%: evitando o branco morto',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Listras zebradas piscam exatamente onde os pixels atingiram branco puro (clipping). Diferente de sombras escuras, branco estourado não tem mais dados de textura nem no RAW DNG.',
        actionTask:
          'Aponte para nuvens ou letreiro iluminado e gire o EV para baixo até as zebras sumirem das áreas importantes.',
        quickTip: 'Pequenos reflexos de sol em metal podem piscar zebra sem problema; céu e rosto não.',
        cameraPatch: { evCompensation: -0.7 },
      },
      {
        title: 'Expondo para as altas luzes no digital',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Sensores modernos de celular recuperam muito mais detalhes nas sombras do que nas altas luzes. Proteger a área mais brilhante da cena e abrir sombras no RAW depois gera fotos com ar cinematográfico.',
        actionTask:
          'Numa cena de alto contraste (sol + sombra), exponha até a parte iluminada ficar correta sem estourar, mesmo que a sombra pareça escura.',
        quickTip: 'Combine essa técnica com `RAW+JPEG` para ter margem total na revelação.',
        cameraPatch: { captureFormat: 'raw+jpeg', evCompensation: -0.7 },
      },
      {
        title: 'Luz frontal (plana) vs. luz lateral (volume)',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Luz batendo de frente achata texturas e deixa tudo uniforme. Quando a luz incide lateralmente (90°), cada ruga, tijolo ou folha ganha lado iluminado e lado sombreado, criando profundidade.',
        actionTask:
          'Fotografe uma parede texturizada ou rosto com luz de frente e depois girando 90° para pegar luz lateral.',
        quickTip: 'No fim da tarde, caminhe olhando para os lados da rua, não só para frente.',
        guide: 'thirds',
      },
      {
        title: 'Contraluz dramático & silhuetas limpas',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Quando o sol ou uma vitrine forte está atrás do assunto, baixar o EV para -1.3 transforma a pessoa em silhueta gráfica recortada contra um fundo brilhante.',
        actionTask:
          'Posicione alguém diante de uma janela clara ou pôr do sol e ajuste EV para -1.3 até virar silhueta pura.',
        quickTip: 'Para silhueta funcionar, o contorno (braços, bike, chapéu) precisa ficar bem separado do fundo.',
        cameraPatch: { evCompensation: -1.3 },
      },
      {
        title: 'Quando usar Manual puro vs. Semi-automático',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Se a luz da cena é constante (um palco de luz na rua ou pôr do sol estável), travar ISO e Obturador garante consistência total. Se você está andando entre sol e sombra, trave o obturador e deixe ISO em Auto.',
        actionTask:
          'Configure `S = 1/500s` e `ISO = Auto` no Visor Pro e caminhe de um ambiente sombreado para a luz forte.',
        quickTip: 'Prioridade de obturador (`S` fixo + `ISO Auto`) é o segredo de ouro da rua rápida.',
        cameraPatch: { shutterSpeedSec: 1 / 500, iso: 'auto', evCompensation: -0.3 },
      },
    ],
  },

  // =========================================================================
  // TRILHA 3 — Olho Geométrico (12 micro-aulas · 35 XP)
  // =========================================================================
  {
    trackIndex: 3,
    trackTitle: 'Olho Geométrico',
    xpPerLesson: 35,
    lessons: [
      {
        title: 'Regra dos Terços com intenção',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Dividir o quadro em 3×3 e colocar o assunto numa interseção cria equilíbrio dinâmico sem rigidez. Use a linha horizontal inferior para destacar céus dramáticos e a superior para valorizar o chão/asfalto.',
        actionTask:
          'Ative a grade de Terços e fotografe uma rua colocando o horizonte no terço inferior e depois no superior.',
        quickTip: 'Pergunte-se: hoje o espetáculo está no céu ou nos reflexos do chão?',
        guide: 'thirds',
      },
      {
        title: 'Espaço de respiro para movimento e olhar',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Se um ciclista ou pedestre se move para a direita, deixar mais espaço aberto à direita dá sensação de caminho e liberdade. Encostá-lo na borda para onde vai cria tensão de “parede”.',
        actionTask:
          'Fotografe alguém caminhando ou olhando para o lado deixando dois terços do quadro abertos na direção do movimento.',
        quickTip: 'Quebrar essa regra de propósito funciona para transmitir sufoco ou pressa urbana.',
        guide: 'thirds',
      },
      {
        title: 'Espiral Áurea para fluxo orgânico',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Inspirada na razão áurea (1.618), a Espiral guia o olho suavemente da borda larga até o núcleo focal. Brilha em escadarias caracol, curvas de trilha, ondas quebrando e avenidas sinuosas.',
        actionTask:
          'Ative o guia Espiral Áurea no Visor Pro e encaixe uma curva natural ou corrimão seguindo o arco até o ponto focal.',
        quickTip: 'Não force a espiral em cenas retas — reserve-a para curvas e fluxos orgânicos.',
        guide: 'golden-spiral',
      },
      {
        title: 'Simetria Dinâmica e diagonais urbanas',
        skill: 'composicao',
        durationMin: 3,
        concept:
          'Linhas horizontais acalmam; diagonais injetam energia, velocidade e drama. A grade de Simetria Dinâmica cruza diagonais de canto a canto para você alinhar rampas, escadas e sombras.',
        actionTask:
          'Ative Simetria Dinâmica e alinhe a diagonal de uma escada, viaduto ou sombra no chão de um canto ao outro.',
        quickTip: 'Clássico absoluto no Vale do Anhangabaú, MASP e estações de metrô.',
        guide: 'dynamic-symmetry',
        presetId: 'architecture-bw',
      },
      {
        title: 'Simetria central poderosa',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Quando o cenário já é espelhado (túneis, pontes, passarelas, corredores do metrô), centralizar milimetricamente gera impacto hipnótico. Um único passo fora do eixo estraga o efeito.',
        actionTask:
          'Ative o guia Central, posicione-se exatamente no eixo de um corredor ou passarela e clique com o horizonte em 0°.',
        quickTip: 'Espere uma única pessoa passar pelo ponto de fuga no centro para dar escala.',
        guide: 'center',
      },
      {
        title: 'Linhas guias que apontam para o protagonista',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Faixas de pedestres, ciclovias, meio-fio, trilhos e muros conduzem o olhar do espectador como setas invisíveis. O segredo é garantir que a linha termine em algo interessante.',
        actionTask:
          'Agache perto de uma faixa pintada no chão ou linha de calçada levando direto até uma pessoa ou prédio.',
        quickTip: 'Quanto mais perto do chão a lente fica, mais forte é a convergência das linhas.',
        guide: 'dynamic-symmetry',
      },
      {
        title: 'Moldura dentro da moldura',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Usar arcos, vãos entre pilares, janelas de ônibus ou galhos de árvores ao redor do assunto cria profundidade instantânea e esconde distrações nas bordas da foto.',
        actionTask:
          'Fotografe uma cena através de uma porta aberta, janela, grade ou espaço entre duas árvores.',
        quickTip: 'Deixar a moldura mais escura em primeiro plano direciona 100% da atenção para o centro iluminado.',
        guide: 'center',
      },
      {
        title: 'Construindo 3 camadas de profundidade',
        skill: 'composicao',
        durationMin: 3,
        concept:
          'Uma fotografia é plana, mas sobrepor Primeiro Plano (perto) + Assunto Principal (meio) + Contexto (fundo) cria sensação real de tridimensionalidade — técnica assinatura da fotografia documental.',
        actionTask:
          'Na 24mm, encoste um elemento desfocado ou próximo no canto (folha, pilar, retrovisor) com seu assunto no meio e a cidade atrás.',
        quickTip: 'Evite que as camadas se encostem de forma confusa; dê pequenos passos laterais.',
        guide: 'thirds',
      },
      {
        title: 'Coragem para o espaço negativo',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Deixar 70% da imagem ocupada por uma parede de concreto, céu limpo ou mar calmo dá respiro, silêncio e monumentalidade ao pequeno sujeito no canto.',
        actionTask:
          'Fotografe uma pessoa, pássaro ou bicicleta ocupando menos de 15% do quadro contra uma parede lisa ou céu.',
        quickTip: 'Espaço negativo exige fundo limpo — quanto menos ruído visual, mais forte o impacto.',
        guide: 'thirds',
        presetId: 'architecture-bw',
      },
      {
        title: 'Separação figura-fundo (lei do contraste)',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Se uma pessoa de casaco preto passa diante de uma parede escura, ela desaparece. Coloque roupas claras contra sombra profunda ou figuras escuras contra parede/céu claro.',
        actionTask:
          'Encontre uma parede escura e outra clara e observe como o mesmo objeto se destaca de forma oposta em cada fundo.',
        quickTip: 'Verifique sempre se não há um poste ou placa “nascendo” atrás da cabeça do assunto.',
        guide: 'thirds',
      },
      {
        title: 'Abaixe o ponto de vista em 40 centímetros',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Quase todas as fotos amadoras são tiradas na altura dos olhos (1,65m), exatamente como vemos o mundo o dia inteiro. Agachar ou virar o S24 de ponta-cabeça perto do chão cria perspectiva heróica.',
        actionTask:
          'Fotografe uma bicicleta, escada ou cachorro na altura dos olhos e depois com o S24 a 15cm do chão.',
        quickTip: 'Virar o celular de ponta-cabeça deixa as lentes quase encostadas no asfalto ou poça!',
        cameraPatch: { lensId: 'ultrawide' },
      },
      {
        title: 'Ritmo, repetição e quebra de padrão',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Fileiras de janelas, pilares, arcos ou bicicletas estacionadas criam ritmo visual agradável. Quando um único elemento quebra o padrão (uma cor diferente ou uma pessoa parada), nasce o foco imediato.',
        actionTask:
          'Encontre uma sequência repetitiva de janelas, degraus ou postes e procure um detalhe que quebre a monotonia.',
        quickTip: 'A lente 69mm (3x) é fantástica para achatar repetições em fachadas de prédios.',
        cameraPatch: { lensId: 'tele3x' },
      },
    ],
  },

  // =========================================================================
  // TRILHA 4 — Colorista Urbano (12 micro-aulas · 40 XP)
  // =========================================================================
  {
    trackIndex: 4,
    trackTitle: 'Colorista Urbano',
    xpPerLesson: 40,
    lessons: [
      {
        title: 'Por que o Auto WB mata o clima da cena',
        skill: 'cor',
        durationMin: 2,
        concept:
          'O Balanço de Branco Automático tenta neutralizar qualquer cor dominante — por isso ele esfria pores do sol dourados e deixa a noite de São Paulo com aspecto cinza sem alma.',
        actionTask:
          'Fotografe uma lâmpada quente ou pôr do sol em Auto WB e depois travando Kelvin em 5600K.',
        quickTip: 'Travar 5500K (“luz do dia”) deixa cada fonte de luz revelar sua cor verdadeira.',
        cameraPatch: { whiteBalanceKelvin: 5500 },
      },
      {
        title: 'Escala Kelvin na palma da mão (3200K → 7000K)',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Na câmera, valores baixos de Kelvin (3200K–3800K) puxam a foto para azul/ciano cinematográfico; valores altos (6200K–7200K) aquecem a cena com dourado/âmbar.',
        actionTask:
          'Na mesma janela ou esquina, faça 3 cliques: 3400K, 5400K e 6800K, sentindo a mudança emocional.',
        quickTip: 'Pense em Kelvin como o “termostato emocional” da sua narrativa visual.',
        cameraPatch: { whiteBalanceKelvin: 3500 },
      },
      {
        title: 'Dominando o slider Tint (Verde ↔ Magenta)',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Enquanto o Kelvin controla Azul ↔ Amarelo, o Tint ajusta Verde ↔ Magenta. Lâmpadas fluorescentes antigas de metrô, garagens e túneis costumam jogar um verde doentio na pele.',
        actionTask:
          'Sob luz fluorescente branca, deslize o Tint levemente para o lado magenta (+4 a +8) e compare os tons.',
        quickTip: 'Um toque de -3 a -5 no Tint à noite em SP reforça o clima esverdeado/ciano estilo Wong Kar-wai.',
        cameraPatch: { whiteBalanceTint: -4, whiteBalanceKelvin: 3600 },
      },
      {
        title: 'Harmonia Complementar: Azul × Laranja',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Cores opostas no círculo cromático criam o contraste visual mais vibrante do cinema. Na cidade, ela surge naturalmente entre o azul do crepúsculo (ou sombras frias) e luzes/paredes âmbar.',
        actionTask:
          'Procure uma cena que combine uma superfície azul/fria com um detalhe laranja, amarelo ou luz quente.',
        quickTip: 'Use a Crítica Pós-Clique do Obtura para confirmar se a paleta atingiu harmonia Complementar.',
        cameraPatch: { lutId: 'blue-hour-cinema' },
      },
      {
        title: 'Harmonia Análoga: calma e imersão',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Cores vizinhas no círculo (como verde-musgo, verde-folha e azul-petróleo na Serra do Mar) transmitem serenidade, organicidade e unidade sem brigar pela atenção.',
        actionTask:
          'Fotografe plantas, folhas ou mar mantendo apenas tons vizinhos no quadro, eliminando cores intrusas.',
        quickTip: 'O LUT Trilha & Mar valoriza harmonias análogas de verde e azul sem saturar pele.',
        cameraPatch: { lutId: 'velvia-trilha' },
      },
      {
        title: 'Tríade Urbana: domando o caos de cores',
        skill: 'cor',
        durationMin: 2,
        concept:
          'À noite na Paulista ou Augusta convivem ciano, magenta e âmbar. Essa tríade elétrica só funciona sem poluição visual quando um fundo escuro profundo segura e separa os pontos brilhantes.',
        actionTask:
          'Fotografe letreiros coloridos deixando pelo menos metade do quadro em sombras escuras (-0.7 EV).',
        quickTip: 'Preto profundo é o “silêncio” que faz três cores vibrantes soarem como música.',
        cameraPatch: { lutId: 'sp-neon-night', evCompensation: -0.7 },
      },
      {
        title: 'Um único acento de cor em cenário neutro',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Em uma cidade dominada por asfalto cinza e concreto, um único guarda-chuva vermelho, mochila amarela ou faixa azul vira um ímã imediato para os olhos.',
        actionTask:
          'Encontre um fundo cinza/neutro (parede, asfalto, calçada) e espere ou posicione um único objeto de cor viva.',
        quickTip: 'Evite repetir outra cor chamativa competindo na borda do quadro.',
        guide: 'thirds',
      },
      {
        title: 'Quando escolher Concreto P&B no visor',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Se as cores da rua são feias ou distraem (placas, sacolas, carros de mil cores), fotografar já visualizando em P&B treina seu cérebro a enxergar luz, sombra, textura e geometria pura.',
        actionTask:
          'Ative o LUT Concreto P&B em `RAW+JPEG` — você enxerga em P&B no visor, mas o `.dng` preserva as cores caso mude de ideia.',
        quickTip: 'Em P&B, contraste forte (-0.7 a -1.0 EV) quase sempre ganha de cinza lavado.',
        cameraPatch: { lutId: 'concreto-bw', captureFormat: 'raw+jpeg', evCompensation: -0.7 },
      },
      {
        title: 'Sol duro do meio-dia como estúdio gráfico',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Ao contrário do mito de que “meio-dia não dá foto”, o sol a pino recorta sombras pretas afiadíssimas de marquises, viadutos e pedestres — ouro puro para fotografia geométrica.',
        actionTask:
          'Entre 11h e 14h, procure a sombra projetada de grades, árvores ou prédios e exponha para a parte iluminada.',
        quickTip: 'Pense menos no objeto real e mais no desenho abstrato da sombra no chão.',
        presetId: 'architecture-bw',
      },
      {
        title: 'Céu nublado e garoa: o softbox de São Paulo',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Dias cinzentos em SP eliminam sombras duras e entregam luz difusa perfeita para retratos urbanos, arquitetura colorida e asfalto úmido que satura naturalmente as cores.',
        actionTask:
          'Em dia nublado, exclua o céu branco sem graça do enquadramento e foque em fachadas, pessoas e reflexos no chão.',
        quickTip: 'Regra do dia nublado: se o céu está cinza chapado, não dê espaço a ele na foto.',
        cameraPatch: { lutId: 'portra-warm' },
      },
      {
        title: 'Hora Dourada: luz baixa, sombras longas',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Nos 45 minutos antes do pôr do sol, a luz viaja inclinada pela atmosfera, ficando naturalmente quente e desenhando sombras gigantescas no asfalto.',
        actionTask:
          'No fim de tarde, fotografe com o sol de lado (90°) usando o LUT Luz Dourada 400 e Kelvin em 5600K.',
        quickTip: 'Procure frestas entre prédios onde o sol dourado vaza como um holofote teatral.',
        cameraPatch: { lutId: 'portra-warm', whiteBalanceKelvin: 5600 },
      },
      {
        title: 'Hora Azul: os 25 minutos mais cinematográficos',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Logo após o sol desaparecer, o céu vira azul cobalto profundo enquanto postes, janelas e faróis acendem. O brilho do céu se iguala ao da cidade, criando equilíbrio perfeito.',
        actionTask:
          'Agende 15 minutos após o pôr do sol para fotografar uma avenida ou praça em 3800K com Hora Azul SP.',
        quickTip: 'Chegue 10 minutos antes para já estar posicionado quando o azul atingir o ápice.',
        cameraPatch: { lutId: 'blue-hour-cinema', whiteBalanceKelvin: 3800, iso: 640 },
      },
    ],
  },

  // =========================================================================
  // TRILHA 5 — Caminhante de SP (12 micro-aulas · 45 XP)
  // =========================================================================
  {
    trackIndex: 5,
    trackTitle: 'Caminhante de SP',
    xpPerLesson: 45,
    lessons: [
      {
        title: 'Pescar a luz: escolha o palco primeiro',
        skill: 'rua_sp',
        durationMin: 3,
        concept:
          'Em vez de caçar pessoas andando sem rumo, encontre primeiro um facho de luz ou geometria bonita, monte o quadro, trave a exposição e espere a cidade entrar no seu palco.',
        actionTask:
          'Escolha um trecho iluminado numa calçada sombreada e fique 3 minutos esperando alguém cruzar o foco de luz.',
        quickTip: 'Paciência de 3 minutos rende mais fotos fortes que 3 quilômetros correndo.',
        presetId: 'architecture-bw',
      },
      {
        title: 'O passo em “V”: capturando o movimento vivo',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Quando alguém caminha, existe uma fração de segundo em que as pernas formam um triângulo (“V” aberto). Clicar nesse instante transmite muito mais dinamismo do que quando uma perna esconde a outra.',
        actionTask:
          'Em 1/500s, observe o ritmo dos passos de um pedestre e antecipe o clique um décimo antes do pé tocar o chão.',
        quickTip: 'Mire o ritmo como música: um-dois-CLIQUE.',
        cameraPatch: { shutterSpeedSec: 1 / 500, iso: 'auto' },
      },
      {
        title: 'Fachadas brutalistas em 50MP no Centro',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'O Centro de São Paulo é um museu a céu aberto de concreto armado (Copan, MASP, Viaduto do Chá, SESC). Sob luz boa e ISO 50, o modo 50MP da 24mm revela cada marca de fôrma no concreto.',
        actionTask:
          'Em sol forte, ative 50MP + ISO 50 + Concreto P&B e fotografe as linhas repetitivas de um edifício.',
        quickTip: 'Use 50MP só com boa luz; à noite, o modo padrão (pixel binning) capta muito mais luz limpa.',
        cameraPatch: { lensId: 'wide', resolutionMode: '50mp', iso: 50, lutId: 'concreto-bw' },
      },
      {
        title: 'Sombras longas às 16h na Paulista',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'No fim da tarde, a sombra de uma pessoa pode medir 5 metros no calçadão. Fotografar a sombra como protagonista — cortando até a pessoa real ou deixando só os pés — gera imagens poéticas.',
        actionTask:
          'Aponte para o chão em -0.7 EV capturando sombras gigantes alongadas de pedestres ou ciclistas.',
        quickTip: 'Inverta a foto depois na cabeça: muitas fotos de sombra ficam incríveis de ponta-cabeça.',
        cameraPatch: { evCompensation: -0.7, lutId: 'concreto-bw' },
      },
      {
        title: 'Reflexos em vidraças e prédios espelhados',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Faria Lima e Paulista são repletas de fachadas de vidro que fundem dois mundos no mesmo plano: quem passa na calçada misturado aos prédios e nuvens refletidos.',
        actionTask:
          'Aproxime-se de uma vidraça escura a 45° para maximizar o reflexo e espere um pedestre atravessar o quadro.',
        quickTip: 'Foque nos prédios refletidos (mais distantes), não na sujeira do vidro.',
        guide: 'dynamic-symmetry',
      },
      {
        title: 'Escala humana diante de gigantes de concreto',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Prédios e viadutos sem ninguém parecem maquetes frias. Uma única pessoa caminhando na base da estrutura instantaneamente revela a escala monumental de São Paulo.',
        actionTask:
          'Enquadre uma grande fachada ou vão arquitetônico na 13mm ou 24mm e aguarde uma única figura humana cruzar a base.',
        quickTip: 'Uma pessoa sozinha dá mais escala do que uma multidão inteira.',
        guide: 'thirds',
      },
      {
        title: 'Justaposição: quando a cidade faz piada',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Justaposição acontece quando dois elementos desconexos (um outdoor, grafite ou placa + uma pessoa real passando na frente) criam um diálogo inesperado ou irônico.',
        actionTask:
          'Observe muros grafitados na Vila Madalena ou cartazes na rua e espere alguém cuja roupa ou gesto converse com a imagem atrás.',
        quickTip: 'Fotografia de rua é 80% observação curiosa e 20% técnica.',
        guide: 'thirds',
      },
      {
        title: 'Fotografando vitrines: dois mundos sobrepostos',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Vitrines iluminadas de cafés, sebos e padarias combinam o interior quente com o reflexo frio da rua do lado de fora, criando camadas narrativas riquíssimas.',
        actionTask:
          'Fotografe uma padaria ou café pelo lado de fora, equilibrando o brilho interno (-0.5 EV) e o reflexo da calçada.',
        quickTip: 'Quanto mais perto do vidro você encosta a lente, menos reflexo aparece; mais longe, mais camadas.',
        cameraPatch: { evCompensation: -0.5, lutId: 'portra-warm' },
      },
      {
        title: 'Postura tranquila e ética na fotografia de rua',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Tentar se esconder atrás de postes gera desconfiança; agir com naturalidade, calma e sorriso desarma qualquer tensão. Nunca fotografe pessoas em situação de vulnerabilidade para explorar dor.',
        actionTask:
          'Pratique fotografar sem baixar o celular correndo após o clique — permaneça olhando além da cena por 2 segundos com calma.',
        quickTip: 'Se alguém notar e fizer contato visual, um sorriso sincero e aceno resolvem 99% das situações.',
        guide: 'thirds',
      },
      {
        title: 'Trabalhando a cena: 5 cliques, 5 ângulos',
        skill: 'rua_sp',
        durationMin: 3,
        concept:
          'Raramente o primeiro clique de um lugar interessante é o melhor. Profissionais “trabalham a cena”: mudam altura, distância, lente e timing até extrair o quadro definitivo.',
        actionTask:
          'Escolha uma esquina boa e obrigue-se a fazer 5 variações: aberta (13mm), média (24mm), detalhe (69mm), ângulo baixo e espera de personagem.',
        quickTip: 'Sua melhor foto quase sempre é a 4ª ou 5ª tentativa no mesmo local.',
        guide: 'thirds',
      },
      {
        title: 'Feiras livres e cafés: textura, gesto e cor',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Feiras de rua e balcões de café paulistanos concentram cores vivas, fumaça, mãos trabalhando e luz filtrada pelas lonas — um laboratório completo de fotojornalismo.',
        actionTask:
          'Faça uma mini-série de 3 fotos: ambiente geral (24mm), gesto de mãos servindo/trabalhando e um detalhe de cor/textura (69mm).',
        quickTip: 'Sob lonas coloridas de feira, trave Kelvin em 5200K para preservar o clima sem exageros.',
        cameraPatch: { whiteBalanceKelvin: 5200, lutId: 'portra-warm' },
      },
      {
        title: 'Enxergando retratos espontâneos sem invadir',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Você não precisa apontar a lente a 30cm do rosto de desconhecidos para contar histórias humanas. Mãos segurando café, perfis na luz de janela e silhuetas carregam imensa carga emocional.',
        actionTask:
          'Capture uma história humana usando apenas um detalhe (mãos, perfil em contraluz ou passos na faixa) sem precisar mostrar o rosto inteiro.',
        quickTip: 'A 69mm (3x) permite capturar gestos autênticos mantendo distância confortável e respeitosa.',
        cameraPatch: { lensId: 'tele3x', shutterSpeedSec: 1 / 250 },
      },
    ],
  },

  // =========================================================================
  // TRILHA 6 — Ciclista de Rua (Snap) (12 micro-aulas · 50 XP)
  // =========================================================================
  {
    trackIndex: 6,
    trackTitle: 'Ciclista de Rua (Snap)',
    xpPerLesson: 50,
    lessons: [
      {
        title: 'Hiperfocal na 24mm do S24: física a seu favor',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Por causa do sensor compacto e focal física de 5,4mm na lente principal do S24, a distância hiperfocal fica perto de 2,4 metros. Isso significa profundidade de campo gigante sem precisar fechar abertura.',
        actionTask:
          'Trave MF em 2,5m na 24mm e confira no Coach ao Vivo a faixa nítida calculada (~1,2m até ∞).',
        quickTip: 'É a mesma magia que tornou a Ricoh GR lenda absoluta da street photography.',
        presetId: 'street-snap-day',
        cameraPatch: { lensId: 'wide', focusDistanceMeters: 2.5 },
      },
      {
        title: 'Snap Focus 2.5m: adeus atraso do autofoco',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'O autofoco gasta frações decisivas de segundo “caçando” contraste — tempo suficiente para o gesto passar. Com MF travado em 2,5m, o obturador dispara no exato milissegundo em que seu polegar toca.',
        actionTask:
          'Carregue o preset Rua Snap 2.5m e faça 3 cliques rápidos em objetos entre 1,5m e 6m sem tocar na tela para focar.',
        quickTip: 'Só evite assuntos a menos de 1,2m quando estiver em Snap 2.5m.',
        presetId: 'street-snap-day',
      },
      {
        title: 'Calibrando 2,5 metros no olhar (3 passos)',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Para dominar o Snap Focus no instinto, seu cérebro precisa reconhecer distâncias sem trena. 1,5m são dois passos; 2,5m são três passos largos (a largura aproximada de uma faixa de rua).',
        actionTask:
          'Dê 3 passos largos a partir de uma cadeira ou poste, olhe o tamanho dele no visor da 24mm e memorize essa escala.',
        quickTip: 'Em 2,5m na 24mm, uma pessoa em pé ocupa quase toda a altura vertical do quadro.',
        cameraPatch: { lensId: 'wide', focusDistanceMeters: 2.5 },
      },
      {
        title: 'Ergonomia de uma mão (zona do polegar)',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Quando você encosta a bike no meio-fio, uma mão segura o guidão enquanto a outra fotografa. No Obtura, lentes, roda manual, Snap e obturador ficam no alcance natural de um único polegar.',
        actionTask:
          'Treine em casa segurando o S24 só com a mão direita: troque de lente, gire o EV e dispare sem usar a mão esquerda.',
        quickTip: 'Use uma cordinha de pulso ou capinha aderente ao fotografar durante pedais em SP.',
        cameraPatch: { lensId: 'wide', oisEnabled: true },
      },
      {
        title: 'Velocidade 1/500s: congelando a rua em movimento',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Ao fotografar rápido com uma mão, 1/125s ainda pode sofrer leve borrão de movimento ou micro-tremor. Travar 1/500s (com ISO Auto) garante nitidez cirúrgica mesmo no saque instantâneo.',
        actionTask:
          'Configure `S = 1/500s`, `ISO = Auto`, `MF = 2.5m` e fotografe pessoas andando rápido na calçada.',
        quickTip: 'No fim da tarde, se o ISO passar de 1600, desça o obturador para 1/250s.',
        cameraPatch: { shutterSpeedSec: 1 / 500, iso: 'auto', focusDistanceMeters: 2.5 },
      },
      {
        title: 'Ritual seguro de saque rápido no pedal',
        skill: 'rua_sp',
        durationMin: 1,
        concept:
          'Foto boa nenhuma vale um acidente no trânsito de São Paulo. O segredo do fotógrafo ciclista é antecipar a luz 50 metros antes, desacelerar com calma, parar no recuo e só então sacar o celular.',
        actionTask:
          'Defina um atalho de botão lateral no S24 para abrir a câmera em <1s assim que parar a bike.',
        quickTip: 'Antecipar a cena enquanto pedala treina o olho muito mais do que clicar andando.',
        presetId: 'street-snap-day',
      },
      {
        title: 'Panning no Minhocão: 1/30s com movimento lateral',
        skill: 'rua_sp',
        durationMin: 3,
        concept:
          'No panning, você acompanha um ciclista ou carro paralelo a você usando obturador lento (1/30s). O assunto permanece relativamente parado no sensor enquanto prédios e asfalto viram riscas cinematográficas.',
        actionTask:
          'Carregue o preset Panning de Bike, pré-foque em 3m e acompanhe lateralmente alguém passando em bicicleta ou ônibus.',
        quickTip: 'Mantenha os pés plantados no chão e gire apenas a cintura como uma torre suave.',
        presetId: 'bike-panning',
      },
      {
        title: 'Follow-through: não pare o braço no clique',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'O erro número 1 no panning é congelar o braço no exato instante em que aperta o botão. Continuar acompanhando o alvo por meio segundo após o disparo suaviza drasticamente o rastro.',
        actionTask:
          'Repita 5 tentativas de panning focando exclusivamente em manter a rotação constante antes, durante e depois do clique.',
        quickTip: 'Pense numa tacada de tênis ou golfe: o movimento continua depois do impacto.',
        presetId: 'bike-panning',
      },
      {
        title: 'Zone Focusing em ciclovias e cruzamentos',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Se você sabe exatamente por qual faixa um ciclista ou corredor vai cruzar, pré-foque na distância daquela linha no chão (ex.: 3,0m). Quando o sujeito entra na marca, o foco já está cravado.',
        actionTask:
          'Escolha uma marca no chão (faixa branca ou sombra), meça mentalmente a distância, trave MF ali e aguarde o cruzamento.',
        quickTip: 'Funciona perfeitamente também à noite, quando o autofoco costuma errar em alvos rápidos.',
        cameraPatch: { lensId: 'wide', focusDistanceMeters: 3.0, shutterSpeedSec: 1 / 500 },
      },
      {
        title: 'Congelando ciclistas em contraluz a 1/1000s',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Ciclistas recortados contra o sol baixo do Minhocão ou Parque Ibirapuera criam silhuetas dinâmicas com poeira e raios brilhando nos aros das rodas.',
        actionTask:
          'Combine `1/1000s`, `-1.0 EV` e ângulo baixo esperando uma bike cruzar exatamente na frente do facho de sol.',
        quickTip: 'Os raios da bicicleta e a postura inclinada do ciclista criam silhueta instantaneamente reconhecível.',
        cameraPatch: { shutterSpeedSec: 1 / 1000, evCompensation: -1.0, iso: 'auto' },
      },
      {
        title: 'Ângulo do guidão: geometria da bicicleta no quadro',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Incluir discretamente a roda dianteira, o guidão ou a sombra da sua bike no primeiro plano cria assinatura pessoal e ancora o espectador dentro da sua jornada pela cidade.',
        actionTask:
          'Com a bike parada em um ponto fotogênico, use a 13mm ou 24mm incluindo a sombra da bike apontando para a avenida.',
        quickTip: 'Use como recurso pontual (1 foto por rolê) para dar identidade de diário ao seu acervo.',
        cameraPatch: { lensId: 'ultrawide', aspectRatio: '16:9' },
      },
      {
        title: 'Ritual de curadoria pós-pedal (regra das 3 fotos)',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Voltar de um pedal com 80 fotos parecidas esgota sua energia criativa. Escolher apenas as 3 imagens mais fortes logo ao tomar café acelera drasticamente seu senso crítico.',
        actionTask:
          'Após sua próxima saída, abra o Rolo do Obtura, veja a Crítica Pós-Clique e favorite no máximo 3 fotos do dia.',
        quickTip: 'Qualidade de portfólio é definida tanto pelo que você corta quanto pelo que você clica.',
        guide: 'none',
      },
    ],
  },

  // =========================================================================
  // TRILHA 7 — Fotógrafo Noturno (12 micro-aulas · 55 XP)
  // =========================================================================
  {
    trackIndex: 7,
    trackTitle: 'Fotógrafo Noturno',
    xpPerLesson: 55,
    lessons: [
      {
        title: 'Assumindo o escuro: noite não é dia',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'O modo noturno automático tenta clarear o céu e o asfalto até parecer meio-dia nublado, destruindo o mistério. Sombras pretas profundas são o palco que faz cada luz artificial brilhar.',
        actionTask:
          'Fotografe uma rua à noite em 0 EV e depois em -0.7 EV, comparando qual realmente transmite a atmosfera real.',
        quickTip: 'À noite, o histograma DEVE ficar concentrado no terço esquerdo.',
        presetId: 'sp-night-neon',
      },
      {
        title: 'Protegendo letreiros e neons sem branco estourado',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Letreiros de neon e placas luminosas saturam o sensor muito rápido, virando manchas brancas sem cor. Subexpor até ler as letras do neon devolve vermelho, magenta e ciano puros.',
        actionTask:
          'Aponte para uma placa luminosa ou semáforo à noite e reduza EV (ou acelere o obturador) até a cor do neon ficar rica.',
        quickTip: 'Ative Zebra 95%: o letreiro deve parar de piscar antes do clique.',
        cameraPatch: { evCompensation: -0.7, lutId: 'sp-neon-night' },
      },
      {
        title: 'Receita CineStill 800T em SP (3500K + SP Neon)',
        skill: 'cor',
        durationMin: 2,
        concept:
          'O filme CineStill 800T foi feito para luz tungstênio, deixando sombras frias em azul-ciano e luzes quentes vibrantes. Travar 3500K com o LUT SP Neon 800T recria essa assinatura nas noites paulistanas.',
        actionTask:
          'Carregue o preset SP Noite Neon numa esquina com semáforo, posto ou vitrine e observe a separação ciano × âmbar.',
        quickTip: 'Se a cena tiver muita luz LED branca fria, suba um pouco para 3800K.',
        presetId: 'sp-night-neon',
      },
      {
        title: 'Poças de chuva: espelhos portáteis na Paulista',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Logo após uma pancada de chuva, cada poça perto do meio-fio dobra as luzes da cidade e cria simetrias surreais. O segredo é posicionar a lente a menos de 5cm da superfície da água.',
        actionTask:
          'Vire o S24 de ponta-cabeça quase encostado numa poça (sem molhar!) enquadrando um letreiro ou semáforo espelhado.',
        quickTip: 'Foque na imagem refletida (distância real do prédio), não na borda da poça.',
        cameraPatch: { lensId: 'wide', lutId: 'sp-neon-night', aspectRatio: '16:9' },
      },
      {
        title: 'Estabilidade extrema na mão à noite',
        skill: 'exposicao',
        durationMin: 2,
        concept:
          'Entre 1/30s e 1/60s na 24mm, sua postura define se a foto volta nítida ou borrada. Pés afastados na largura dos ombros, cotovelos travados no corpo e disparo suave na expiração.',
        actionTask:
          'À noite, teste 1/30s na 24mm com OIS ligado usando postura travada e verifique a nitidez em zoom 100%.',
        quickTip: 'Faça 2 ou 3 cliques seguidos — estatisticamente o segundo costuma sair mais firme.',
        cameraPatch: { lensId: 'wide', oisEnabled: true, shutterSpeedSec: 1 / 40, iso: 800 },
      },
      {
        title: 'Apoios urbanos: mureta, poste e banco',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Você não precisa carregar tripé na mochila para fotos noturnas limpas em ISO baixo. Muretas de metrô, grades, lixeiras planas e encostar o ombro num poste permitem 1/8s a 1/2s cristalinos.',
        actionTask:
          'Encoste a lateral do S24 firmemente contra um poste ou mureta e fotografe a rua em ISO 200 com 1/10s.',
        quickTip: 'Apoiar o celular deixa os prédios ultra-nítidos enquanto carros e pedestres ganham rastro sutil.',
        cameraPatch: { iso: 200, shutterSpeedSec: 1 / 10, lensId: 'wide' },
      },
      {
        title: 'Silhuetas contra faróis de ônibus e carros',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Faróis de ônibus parando no ponto criam um contraluz digno de cinema noir, desenhando uma borda luminosa nos ombros e cabelos das pessoas esperando.',
        actionTask:
          'Posicione-se na diagonal de uma faixa de pedestres ou ponto de ônibus e clique quando um farol iluminar a névoa atrás das pessoas.',
        quickTip: 'Em noites úmidas ou com fumaça de escapamento, o feixe de luz fica visível no ar!',
        cameraPatch: { evCompensation: -1.0, shutterSpeedSec: 1 / 125, iso: 800, lutId: 'sp-neon-night' },
      },
      {
        title: 'Luz de vitrine: estúdio de rua gratuito',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Lojas, cinemas de rua, lanchonetes 24h e bancas iluminadas projetam luz direcional suave na calçada — perfeitas para iluminar alguém passando em meio à noite escura.',
        actionTask:
          'Encontre uma vitrine brilhante numa calçada escura, exponha para a luz dela e aguarde alguém passar sob o facho.',
        quickTip: 'Funciona incrivelmente bem tanto em SP Neon 800T quanto em Concreto P&B.',
        cameraPatch: { shutterSpeedSec: 1 / 125, iso: 800, evCompensation: -0.5 },
      },
      {
        title: 'Liberdade ao crepúsculo: lanternas e céu azul',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Na Rua Galvão Bueno, esperar o minuto exato em que as lanternas suzurantô acendem sob o céu azul cobalto entrega uma das cenas mais icônicas de cor complementar em São Paulo.',
        actionTask:
          'Use Kelvin 3800K, Hora Azul SP e grade Espiral Áurea alinhando a fileira de luminárias em direção ao horizonte.',
        quickTip: 'Chegue 15 minutos antes do pôr do sol para escolher o ângulo sem pressa.',
        cameraPatch: { whiteBalanceKelvin: 3800, lutId: 'blue-hour-cinema', iso: 640 },
        guide: 'golden-spiral',
      },
      {
        title: 'Rastros de farol em 1/4s apoiado',
        skill: 'exposicao',
        durationMin: 3,
        concept:
          'Com o S24 apoiado em uma passarela ou mureta e obturador entre 0,4s e 1,0s em ISO 100, faróis brancos e lanternas vermelhas pintam fitas luminosas contínuas pelo asfalto.',
        actionTask:
          'Apoie o S24 na mureta de um viaduto sobre avenida movimentada, ajuste ISO 100 e 0.5s e clique quando um carro acelerar.',
        quickTip: 'Desligue o OIS ao usar apoio 100% rígido em exposições acima de 0,5s para máxima nitidez.',
        cameraPatch: { iso: 100, shutterSpeedSec: 0.5, oisEnabled: false, lutId: 'sp-neon-night' },
      },
      {
        title: 'Chuva noturna iluminada em contraluz',
        skill: 'rua_sp',
        durationMin: 2,
        concept:
          'Pingos de chuva desaparecem se iluminados de frente, mas brilham como fios de prata quando um poste, semáforo ou farol os ilumina por trás contra um fundo escuro.',
        actionTask:
          'De baixo de uma marquise segura, mire contra um poste de luz com fundo escuro e teste 1/125s (traços) vs. 1/500s (gotas congeladas).',
        quickTip: 'Guarda-chuvas translúcidos iluminados por neons são um clássico instantâneo.',
        cameraPatch: { shutterSpeedSec: 1 / 125, iso: 1250, evCompensation: -0.7 },
      },
      {
        title: 'ISO 1600–3200 sem destruir a fotografia',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'O que estraga fotos em ISO alto não é o grão fino — é subexpor demais e tentar clarear depois, ou deixar o JPEG virar plástico. Exponha com precisão no limite e fotografe em RAW DNG.',
        actionTask:
          'Em cena bem escura, fotografe em `RAW+JPEG` com ISO 1600 e compare o grão orgânico do DNG com o suavizado do JPEG.',
        quickTip: 'Grão em P&B de alto contraste vira estética analógica; aproveite em vez de esconder.',
        cameraPatch: { iso: 1600, captureFormat: 'raw+jpeg', lutId: 'concreto-bw' },
      },
    ],
  },

  // =========================================================================
  // TRILHA 8 — Explorador Outdoor (12 micro-aulas · 60 XP)
  // =========================================================================
  {
    trackIndex: 8,
    trackTitle: 'Explorador Outdoor',
    xpPerLesson: 60,
    lessons: [
      {
        title: '13mm na trilha: a regra do 1º plano próximo',
        skill: 'outdoor',
        durationMin: 2,
        concept:
          'A lente ultra-angular 13mm (0.6x) faz montanhas distantes parecerem minúsculas se você fotografar em pé. O segredo é chegar a 30–50cm de uma rocha, raiz, flor ou poça para ancorar o olhar.',
        actionTask:
          'Mude para 13mm (0.6x), agache bem perto de uma textura no chão e deixe a paisagem se abrir no terço superior.',
        quickTip: 'Na 13mm, preencha o primeiro plano primeiro — o fundo cuida de si mesmo.',
        cameraPatch: { lensId: 'ultrawide', lutId: 'velvia-trilha' },
        guide: 'thirds',
      },
      {
        title: '69mm Tele 3x: comprimindo montanhas e mar',
        skill: 'outdoor',
        durationMin: 2,
        concept:
          'A teleobjetiva 69mm (3x) recorta o caos ao redor e empilha planos distantes, fazendo cadeias da Serra do Mar, ilhas no litoral e nuvens parecerem colossais.',
        actionTask:
          'Carregue o preset Mirante 69mm (3x) e procure 3 ou mais planos sobrepostos no horizonte.',
        quickTip: 'Use a 69mm também na praia para comprimir ondas, surfistas e costões distantes.',
        presetId: 'trail-tele-compression',
      },
      {
        title: 'Perspectiva atmosférica: usando neblina e bruma',
        skill: 'outdoor',
        durationMin: 2,
        concept:
          'Neblina e umidade nas montanhas clareiam progressivamente cada plano mais distante, separando automaticamente 1ª, 2ª e 3ª serras sem nenhum esforço de iluminação.',
        actionTask:
          'Em manhã com neblina ou mirante alto, exponha em -0.3 EV na 69mm para manter o degradê sutil sem lavar o cinza.',
        quickTip: 'Evite aumentar demais o contraste global — a mágica está na sutileza entre camadas.',
        cameraPatch: { lensId: 'tele3x', evCompensation: -0.3, lutId: 'velvia-trilha' },
      },
      {
        title: 'Mata Atlântica fechada: luz filtrada e verdes ricos',
        skill: 'outdoor',
        durationMin: 2,
        concept:
          'Dentro da floresta existem frestas de sol muito fortes ao lado de sombras profundas. Dias nublados ou logo após a chuva deixam as folhas brilhantes e saturadas com contraste controlável.',
        actionTask:
          'Em área arborizada ou parque, procure folhas molhadas em luz difusa e ajuste Kelvin em 6000K para aquecer os verdes.',
        quickTip: 'Subexpor -0.5 EV na mata evita que o céu vazando entre galhos vire buraco branco.',
        cameraPatch: { whiteBalanceKelvin: 6000, evCompensation: -0.5, lutId: 'velvia-trilha' },
      },
      {
        title: 'Água sedosa em cachoeiras sem filtro ND',
        skill: 'outdoor',
        durationMin: 3,
        concept:
          'Dentro de matas sombreadas ou no início da manhã, há pouca luz suficiente para usar ISO 50 e 1/4s a 0,5s sem estourar, transformando quedas d’água em fios de seda.',
        actionTask:
          'Apoie o S24 em uma pedra estável, ajuste ISO 50 e teste 1/4s e 0.5s em água corrente.',
        quickTip: 'Entre 1/4s e 0.5s a água fica sedosa mas ainda mostra direção e força — melhor que 5s chapados.',
        cameraPatch: { iso: 50, shutterSpeedSec: 0.25, oisEnabled: false, captureFormat: 'raw+jpeg' },
      },
      {
        title: 'Praia ao entardecer: recuo da espuma em 0.5s',
        skill: 'outdoor',
        durationMin: 3,
        concept:
          'Nos 20 minutos após o pôr do sol na praia, a luz cai na medida exata para 0,5s em ISO 50. O segredo é clicar quando a onda recua entre as pedras, desenhando linhas brancas no chão.',
        actionTask:
          'Carregue o preset Praia Longa Expo (13mm, 0.5s, 65:24), apoie o celular firme e dispare no recuo da espuma.',
        quickTip: 'Cuidado com a maré subindo ao apoiar o celular em pedras baixas!',
        presetId: 'beach-long-exposure',
      },
      {
        title: 'Horizonte de oceano impecável',
        skill: 'composicao',
        durationMin: 1,
        concept:
          'Nenhuma cena entrega mais um horizonte torto do que o mar aberto. Mantenha o indicador de nível em 0.0° e decida conscientemente se o mar fica no terço inferior (céu épico) ou superior (espuma e pedras).',
        actionTask:
          'Pratique alinhar o horizonte do mar ou represa em exatamente 0° usando a grade de Terços.',
        quickTip: 'Evite cortar o quadro exatamente ao meio (50/50) a menos que haja um espelho perfeito na água.',
        guide: 'thirds',
      },
      {
        title: 'Bracketing AEB ±1EV para céus e paisagens',
        skill: 'outdoor',
        durationMin: 2,
        concept:
          'Em mirantes ensolarados, o céu pode estar 3 pontos mais claro que o vale. O AEB 3 ±1EV captura um quadro mais escuro (nuvens intactas), um neutro e um mais claro (detalhe na mata).',
        actionTask:
          'Ative `aeb3_1ev` com `RAW+JPEG`, segure firme por 1 segundo durante a rajada e compare os 3 histogramas.',
        quickTip: 'Use AEB sempre que vir simultaneamente zebra no céu e sombras coladas na esquerda.',
        cameraPatch: { bracketingMode: 'aeb3_1ev', captureFormat: 'raw+jpeg' },
      },
      {
        title: 'AEB ±2EV para nascer do sol e trilhas sombreadas',
        skill: 'outdoor',
        durationMin: 2,
        concept:
          'Quando o sol está diretamente no quadro (nascer do sol na praia ou clareira fechada), ±1EV pode não bastar. AEB ±2EV amplia drasticamente a faixa dinâmica para revelação limpa depois.',
        actionTask:
          'Em contraluz extremo, ative `aeb3_2ev` e apoie o S24 para garantir alinhamento perfeito dos 3 frames.',
        quickTip: 'Prefira sempre fundir de forma sutil no Darkroom, mantendo sombras naturais.',
        cameraPatch: { bracketingMode: 'aeb3_2ev', captureFormat: 'raw+jpeg' },
      },
      {
        title: 'Escala de aventura: humano pequeno na imensidão',
        skill: 'outdoor',
        durationMin: 2,
        concept:
          'Uma montanha ou praia deserta fica 10× mais grandiosa quando uma pessoa de jaqueta colorida (vermelha, amarela ou laranja) aparece pequena num ponto da Regra dos Terços.',
        actionTask:
          'Peça a um amigo (ou aguarde outro trilheiro) caminhar sobre a crista ou areia vestindo cor contrastante com o verde/azul.',
        quickTip: 'Coloque a pessoa olhando para a paisagem, não para a câmera — o espectador olha junto.',
        guide: 'thirds',
      },
      {
        title: 'Iniciação em astrofotografia no S24 (10–15s apoiado)',
        skill: 'outdoor',
        durationMin: 3,
        concept:
          'Longe da poluição luminosa de SP (Serra, litoral deserto, interior), o S24 captura a Via Láctea! O segredo é tripé firme, 24mm f/1.8, foco manual no infinito, RAW DNG, ISO 1600–3200 e 10 a 15 segundos.',
        actionTask:
          'Em noite sem lua fora da cidade, apoie o S24 voltado ao céu, trave foco no infinito, ISO 1600 e 12s em RAW.',
        quickTip: 'Acima de 15s na 24mm as estrelas começam a virar pequenos traços pela rotação da Terra.',
        cameraPatch: {
          lensId: 'wide',
          iso: 1600,
          shutterSpeedSec: 12,
          focusDistanceMeters: 50,
          oisEnabled: false,
          captureFormat: 'raw+jpeg',
          lutId: 'flat-raw',
        },
      },
      {
        title: 'Contando a viagem em 5 atos fotográficos',
        skill: 'outdoor',
        durationMin: 2,
        concept:
          'Em vez de 200 paisagens iguais, todo grande diário de viagem alterna 5 tipos de quadro: (1) saída/estrada, (2) detalhe íntimo, (3) paisagem aberta, (4) momento humano/pausa e (5) encerramento ao entardecer.',
        actionTask:
          'Na sua próxima trilha ou viagem de fim de semana, complete conscientemente esses 5 atos em sequência.',
        quickTip: 'Os detalhes (botas sujas, café na térmica, mapa, espuma na areia) dão alma ao álbum.',
        guide: 'thirds',
      },
    ],
  },

  // =========================================================================
  // TRILHA 9 — Artífice RAW & Darkroom (12 micro-aulas · 70 XP)
  // =========================================================================
  {
    trackIndex: 9,
    trackTitle: 'Artífice RAW & Darkroom',
    xpPerLesson: 70,
    lessons: [
      {
        title: '8-bit JPEG vs. 12/16-bit RAW DNG na prática',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'JPEG descarta milhões de gradações tonais logo após o clique, causando faixas (banding) em céus ao editar. O RAW DNG guarda o dado bruto linear do sensor com milhares de níveis por canal.',
        actionTask:
          'Deixe `RAW+JPEG` ativo como padrão no Obtura e compare a transição suave de um pôr do sol no DNG vs. JPEG.',
        quickTip: 'O JPEG serve para compartilhar na hora; o DNG é seu negativo eterno no Homelab.',
        cameraPatch: { captureFormat: 'raw+jpeg' },
      },
      {
        title: 'Adeus over-sharpening artificial do Android',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Câmeras automáticas de celular aplicam nitidez digital excessiva que cria bordas brancas artificiais em folhas, fios e cabelo. O DNG entrega textura orgânica de lente real, muito mais próxima de câmera dedicada.',
        actionTask:
          'Fotografe copas de árvores contra o céu em `RAW+JPEG` e dê zoom 200% comparando os galhos nos dois arquivos.',
        quickTip: 'Menos nitidez digital artificial = fotos com visual imediatamente mais cinematográfico.',
        cameraPatch: { captureFormat: 'raw+jpeg', lutId: 'natural' },
      },
      {
        title: 'Usando Flat / DNG Lab como monitor técnico',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'LUTs contrastados escondem o que o sensor ainda está segurando nas sombras e altas luzes. O perfil Flat / DNG Lab baixa o contraste do visor para você julgar com precisão a faixa dinâmica real.',
        actionTask:
          'Numa cena de contraste extremo, alterne para o LUT Flat / DNG Lab e confira o histograma real.',
        quickTip: 'Ótimo aliado quando você sabe que vai fazer color grading autoral no Darkroom.',
        cameraPatch: { lutId: 'flat-raw', captureFormat: 'raw+jpeg' },
      },
      {
        title: 'Recuperando altas luzes sem deixar o céu cinza',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Puxar o slider de Altas Luzes para -100 no cego deixa nuvens e rostos com aspecto cinza sujo. Baixe Altas Luzes moderadamente (-40 a -65) mantendo o ponto de Branco vivo.',
        actionTask:
          'No seu próximo RAW de dia ensolarado, recupere as nuvens baixando Altas Luzes sem matar os brancos puros.',
        quickTip: 'Toda foto vibrante precisa de um pequeno ponto quase branco e um pequeno ponto quase preto.',
        cameraPatch: { captureFormat: 'raw+jpeg', evCompensation: -0.5 },
      },
      {
        title: 'Levantando sombras com elegância',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Só porque o RAW permite clarear todas as sombras em +100 não significa que você deva fazê-lo. Sombras abertas demais deixam a foto plana e revelam ruído colorido no fundo.',
        actionTask:
          'Ao revelar um RAW urbano, levante Sombras apenas até o assunto ficar legível e segure Pretos em valores negativos leves.',
        quickTip: 'Contraste é o que dá peso e emoção; não tenha medo de deixar áreas realmente escuras.',
        cameraPatch: { captureFormat: 'raw+jpeg' },
      },
      {
        title: 'Balanço de branco não-destrutivo no DNG',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Em JPEG, corrigir uma foto muito azul ou alaranjada destrói cores e gera manchas na pele. No RAW DNG, o Kelvin é apenas um metadado — você pode mudar de 3200K para 6000K com qualidade 100% intacta.',
        actionTask:
          'Faça um clique em RAW com Kelvin propositalmente errado (3000K de dia) e restaure para 5500K na revelação.',
        quickTip: 'Ainda assim, acertar o Kelvin no clique ajuda você a compor já sentindo o clima certo.',
        cameraPatch: { captureFormat: 'raw+jpeg', whiteBalanceKelvin: 5500 },
      },
      {
        title: 'Curva de tons fílmica (Curva em S + pretos erguidos)',
        skill: 'raw_pro',
        durationMin: 3,
        concept:
          'O visual de filme analógico nasce principalmente na curva de tons: leve queda nas sombras baixas, leve subida nos meios-tons altos (curva em S) e um pequeno alívio no preto absoluto para suavidade.',
        actionTask:
          'Compare o LUT S24 True Natural com Luz Dourada 400 e SP Neon 800T observando como as sombras respondem diferente.',
        quickTip: 'Alterações sutis na curva superam qualquer filtro pesado de rede social.',
        cameraPatch: { lutId: 'portra-warm' },
      },
      {
        title: 'Criando consistência com receitas próprias',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Fotógrafos profissionais raramente usam 10 estilos diferentes na mesma série. Escolher 2 ou 3 receitas fixas (ex.: SP Neon para noite, Concreto P&B para sol duro, Luz Dourada para fim de tarde) cria identidade.',
        actionTask:
          'Escolha hoje seus 2 LUTs principais do Obtura e use apenas eles durante uma semana inteira.',
        quickTip: 'Limitação criativa gera assinatura autoral mais rápido que opções infinitas.',
        cameraPatch: { lutId: 'sp-neon-night' },
      },
      {
        title: 'Mesclando AEB sem cara de HDR artificial',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'O HDR ruim cria halos brilhantes em volta de árvores e sombras brilhando mais que o céu. Ao mesclar seu bracketing AEB, preserve a hierarquia natural: o céu continua mais claro que o chão.',
        actionTask:
          'Revise uma sequência `aeb3_1ev` de paisagem e combine priorizando transições suaves no horizonte.',
        quickTip: 'Se ninguém perceber que a foto foi feita com bracketing, você acertou na medida.',
        cameraPatch: { bracketingMode: 'aeb3_1ev', captureFormat: 'raw+jpeg' },
      },
      {
        title: 'Grão orgânico vs. ruído cromático',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Existem dois tipos de ruído: o cromático (manchas verdes/roxas feias) e o de luminância (grão fino). Remova o ruído de cor no Darkroom, mas mantenha um pouco de luminância para preservar nitidez.',
        actionTask:
          'Inspecione uma foto noturna ISO 1600 em DNG e note a diferença entre remover ruído de cor e borrar tudo com denoise excessivo.',
        quickTip: 'Pele e concreto com grão fino parecem cinema; sem nenhum grão parecem boneco de cera.',
        cameraPatch: { iso: 1600, captureFormat: 'raw+jpeg' },
      },
      {
        title: 'Recorte autoral e correção de verticais',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Ao apontar o celular para cima diante de prédios na Paulista, as verticais tombam para dentro. Endireitar levemente a perspectiva (e fotografar com folga nas bordas) traz rigor arquitetônico.',
        actionTask:
          'Fotografe um edifício deixando 15% de margem extra nas laterais caso queira alinhar as verticais depois.',
        quickTip: 'Na 24mm em 4:3 você tem a maior área de sensor para recortes limpos sem perder resolução.',
        cameraPatch: { lensId: 'wide', aspectRatio: '4:3' },
      },
      {
        title: 'Armadilha do brilho OLED no Darkroom',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Editar com o brilho do Galaxy S24 em 100% faz fotos escuras parecerem normais na tela — e quando você abre no computador ou imprime, tudo está escuro demais.',
        actionTask:
          'Antes de revisar exposição e editar no celular, baixe o brilho da tela para ~50% e confira sempre o histograma.',
        quickTip: 'O histograma nunca mente; telas OLED brilhantes sempre embelezam sombras demais.',
        cameraPatch: { captureFormat: 'raw+jpeg' },
      },
    ],
  },

  // =========================================================================
  // TRILHA 10 — Profissional Completo (12 micro-aulas · 80 XP)
  // =========================================================================
  {
    trackIndex: 10,
    trackTitle: 'Profissional Completo',
    xpPerLesson: 80,
    lessons: [
      {
        title: 'Planejando dípticos com Câmeras Paralelas',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'O modo Dual-Cam do Obtura dispara duas lentes físicas no mesmo instante via Camera2 Concurrent API. Trate o par como um díptico de revista: duas imagens que criam um terceiro sentido juntas.',
        actionTask:
          'Ative Dual-Cam no Visor Pro e teste a visualização simultânea de principal + secundária antes de clicar.',
        quickTip: 'Evite repetir o mesmo assunto centralizado nas duas lentes — busque complementaridade.',
        cameraPatch: { dualCamEnabled: true, lensId: 'wide', secondaryLensId: 'ultrawide' },
      },
      {
        title: 'Dual-Cam 24mm + 13mm: detalhe + contexto',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Aproximar a 24mm de um gesto, placa ou detalhe de trilha enquanto a 13mm captura toda a paisagem ao redor cria storytelling instantâneo em um único disparo.',
        actionTask:
          'Aproxime-se a 40cm de um detalhe (café, roda da bike, flor na trilha) com Dual-Cam 24mm + 13mm ativada.',
        quickTip: 'Esse par funciona incrivelmente bem em viagens e documentários urbanos.',
        cameraPatch: { dualCamEnabled: true, lensId: 'wide', secondaryLensId: 'ultrawide' },
      },
      {
        title: 'Dual-Cam Traseira + Frontal: cena + reação',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Combinar a 24mm traseira com a frontal 26mm registra simultaneamente o mirante ou avenida à sua frente e sua expressão real naquele momento do pedal ou viagem.',
        actionTask:
          'Configure Dual-Cam (Wide + Front) e garanta que seu rosto esteja virado para a luz suave, não em sombra total.',
        quickTip: 'Se o fundo atrás da câmera traseira estiver muito claro, exponha em -0.3 EV para equilibrar.',
        cameraPatch: { dualCamEnabled: true, lensId: 'wide', secondaryLensId: 'front' },
      },
      {
        title: 'Construindo um ensaio autoral de 6 a 10 fotos',
        skill: 'composicao',
        durationMin: 3,
        concept:
          'Uma foto isolada impressiona; um ensaio de 8 imagens coerentes revela um fotógrafo maduro. Defina um tema claro (ex.: “Chuva na Paulista”, “Pedal de Domingo”, “Serra em Neblina”) e fotografe com unidade.',
        actionTask:
          'Escolha um tema pessoal em SP ou na natureza para fotografar ao longo dos próximos 7 dias.',
        quickTip: 'Mantenha paleta, horário de luz ou proporção semelhantes para amarrar o ensaio.',
        guide: 'thirds',
      },
      {
        title: 'Ritmo de sequência: abertura, clímax e respiro',
        skill: 'composicao',
        durationMin: 2,
        concept:
          'Ordenar um ensaio é como montar um álbum musical: abra com uma imagem forte de contexto, alterne planos abertos e fechados, coloque momentos de silêncio visual e feche com uma foto memorável.',
        actionTask:
          'Pegue 6 fotos recentes no Obtura Companion e experimente 2 ordens diferentes observando qual flui melhor.',
        quickTip: 'Nunca coloque duas fotos quase iguais lado a lado — escolha a melhor e corte a outra.',
        guide: 'none',
      },
      {
        title: 'Consistência de proporção e cor no portfólio',
        skill: 'cor',
        durationMin: 2,
        concept:
          'Misturar aleatoriamente 16:9 supersaturado, 4:3 P&B e 65:24 desbotado na mesma série enfraquece a leitura. Coerência estética transmite intenção profissional imediata.',
        actionTask:
          'Defina uma proporção padrão (ex.: 3:2 ou 16:9) e um LUT base para todo o seu próximo ensaio.',
        quickTip: 'Série inteira em P&B ou série inteira em cor coerente sempre impressiona mais.',
        cameraPatch: { aspectRatio: '3:2' },
      },
      {
        title: 'Auditor de EXIF: diagnosticando seus padrões',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Os metadados EXIF das suas últimas 30 fotos revelam verdades invisíveis: qual lente você mais usa, se sempre inclina o horizonte para a direita ou se deixa o obturador lento demais à noite.',
        actionTask:
          'Abra 5 fotos no Rolo do Obtura e anote qual lente, ISO e velocidade você mais repetiu esta semana.',
        quickTip: 'Descobriu que só usa 24mm? Saia amanhã bloqueado na 69mm (3x) para expandir o olhar!',
        guide: 'none',
      },
      {
        title: 'Usando a Crítica Pós-Clique como mentor diário',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Evolução rápida exige feedback imediato, não semanas depois. Ler a pontuação, harmonia de cor e pontos de melhoria logo após uma sessão cria um ciclo de ajuste contínuo.',
        actionTask:
          'Revise a Crítica Pós-Clique de 3 fotos de hoje e clique diretamente na próxima aula recomendada.',
        quickTip: 'Foque em corrigir 1 hábito técnico por semana em vez de tentar mudar tudo num dia.',
        guide: 'none',
      },
      {
        title: 'Curadoria implacável: a regra dos 10%',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Mesmo fotógrafos da Magnum consideram excelente voltar com 3 a 5 grandes imagens de um dia inteiro na rua. Mostrar apenas seus 10% melhores cliques eleva instantaneamente a percepção do seu trabalho.',
        actionTask:
          'Selecione suas 20 fotos recentes favoritas e corte impiedosamente até restarem apenas as 4 melhores.',
        quickTip: 'Se você precisa explicar por 2 minutos por que a foto é legal, ela provavelmente fica de fora.',
        guide: 'none',
      },
      {
        title: 'Fluxo sem fricção: S24 → Tailscale → Companion',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Com o pareamento v2 via Tailscale/Headscale, suas fotos RAW DNG e pares Dual-Cam chegam automaticamente na mesa de luz do Obtura Companion no computador, sem cabos nem compressão de nuvem.',
        actionTask:
          'Verifique na aba Rede/Sync o status do Homelab e abra o Darkroom PWA no computador para revisar um RAW.',
        quickTip: 'Fotografar sabendo que seus negativos já estão salvos em casa dá paz total na rua.',
        cameraPatch: { captureFormat: 'raw+jpeg' },
      },
      {
        title: 'Arquitetura de backup 3-2-1 (Homelab + Revela + GPhotos)',
        skill: 'raw_pro',
        durationMin: 2,
        concept:
          'Memória fotográfica perdida não volta. Mantenha os negativos `.dng` no Homelab (`SUITE_DATA_ROOT/obtura`), organize seus álbuns privados no Revela Photos e sincronize a curadoria final para redundância externa.',
        actionTask:
          'Revise sua política de ponte no Obtura Companion: originais DNG no Homelab + selecionadas no Revela/Google Fotos.',
        quickTip: 'Trate seu arquivo de fotos como patrimônio pessoal — nomeie séries por ano e local.',
        guide: 'none',
      },
      {
        title: 'Projeto Final Autoral: Zine “São Paulo & Estrada”',
        skill: 'raw_pro',
        durationMin: 3,
        concept:
          'Consolidar todo o aprendizado do Nível 0 ao Profissional em um projeto real fecha o ciclo: 12 fotografias autorais combinando rua em SP (dia/noite), bike/movimento e natureza/viagem, todas reveladas com sua assinatura.',
        actionTask:
          'Monte uma coleção de 12 fotos finais no Obtura Companion unindo 6 de São Paulo e 6 de trilhas/praias.',
        quickTip: 'Imprimir ao menos 3 dessas fotos em papel fosco 20×30cm transforma sua relação com a fotografia para sempre.',
        cameraPatch: { captureFormat: 'raw+jpeg', aspectRatio: '3:2' },
      },
    ],
  },
];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export const MICRO_LESSONS: MicroLesson[] = (() => {
  const result: MicroLesson[] = [];
  let globalOrder = 1;

  for (const track of TRACK_BLUEPRINTS) {
    track.lessons.forEach((seed, idx) => {
      result.push({
        id: `ml-${pad2(track.trackIndex)}-${pad2(idx + 1)}`,
        trackIndex: track.trackIndex,
        trackTitle: track.trackTitle,
        order: globalOrder,
        title: seed.title,
        skill: seed.skill,
        durationMin: seed.durationMin,
        xp: track.xpPerLesson,
        concept: seed.concept,
        actionTask: seed.actionTask,
        quickTip: seed.quickTip,
        presetId: seed.presetId,
        guide: seed.guide,
        cameraPatch: seed.cameraPatch,
      });
      globalOrder += 1;
    });
  }

  return result;
})();

export type QuickMissionContext =
  | 'em_casa'
  | 'rua_sp'
  | 'bike'
  | 'noite_sp'
  | 'trilha'
  | 'praia';

export type QuickMissionDifficulty =
  | 'zero'
  | 'iniciante'
  | 'intermediario'
  | 'avancado'
  | 'pro';

export interface QuickMission {
  id: string;
  title: string;
  context: QuickMissionContext;
  durationMin: 5 | 10 | 15;
  difficulty: QuickMissionDifficulty;
  xp: number;
  targetShots: number;
  objective: string;
  successCriteria: string;
  skill: AcademySkill;
  recipeId?: string;
  guide: CompositionGuide;
  sceneId: string;
  cameraPatch: Partial<ManualCameraSettings>;
}

export const QUICK_MISSIONS: QuickMission[] = [
  // --- Em casa / Zero → Iniciante (4) ---
  {
    id: 'qm-01-janela-45',
    title: 'Luz Lateral de Janela (5 min)',
    context: 'em_casa',
    durationMin: 5,
    difficulty: 'zero',
    xp: 60,
    targetShots: 2,
    objective:
      'Apague a luz do teto e fotografe uma caneca, planta ou livro a 1m de uma janela com luz vindo a 45°.',
    successCriteria:
      'Um lado iluminado suave, sombra definida do outro e zero estouro nas altas luzes.',
    skill: 'exposicao',
    recipeId: 'portra-warm',
    guide: 'thirds',
    sceneId: 'minhocao-sunset',
    cameraPatch: {
      lensId: 'wide',
      evCompensation: -0.3,
      lutId: 'portra-warm',
      captureFormat: 'raw+jpeg',
    },
  },
  {
    id: 'qm-02-kelvin-janela',
    title: 'Teste de Kelvin: 3200K vs. 6500K na Mesma Janela (5 min)',
    context: 'em_casa',
    durationMin: 5,
    difficulty: 'zero',
    xp: 65,
    targetShots: 2,
    objective:
      'Faça dois cliques do mesmo ambiente travando primeiro 3200K (frio) e depois 6500K (quente).',
    successCriteria:
      'Perceber na prática como o Kelvin cria narrativa fria vs. calor emocional sem mexer na luz.',
    skill: 'cor',
    recipeId: 'natural',
    guide: 'thirds',
    sceneId: 'minhocao-sunset',
    cameraPatch: {
      lensId: 'wide',
      whiteBalanceKelvin: 3200,
      lutId: 'natural',
    },
  },
  {
    id: 'qm-03-congelar-1000',
    title: '1 Foto em 1/1000s Congelando Movimento (5 min)',
    context: 'em_casa',
    durationMin: 5,
    difficulty: 'iniciante',
    xp: 70,
    targetShots: 1,
    objective:
      'Congele gotas d’água caindo na pia ou um objeto jogado para o alto perto da janela usando 1/1000s.',
    successCriteria:
      'Movimento 100% congelado sem arrasto e foco nítido no plano do objeto.',
    skill: 'exposicao',
    recipeId: 'natural',
    guide: 'center',
    sceneId: 'centro-shadows',
    cameraPatch: {
      lensId: 'wide',
      shutterSpeedSec: 1 / 1000,
      iso: 'auto',
      lutId: 'natural',
    },
  },
  {
    id: 'qm-04-tres-lentes-mesmo-lugar',
    title: 'As 3 Lentes do S24 Sem Dar Um Passo (5 min)',
    context: 'em_casa',
    durationMin: 5,
    difficulty: 'zero',
    xp: 65,
    targetShots: 3,
    objective:
      'Parado no mesmo ponto, capture um assunto com 13mm (0.6x), 24mm (1x) e 69mm (3x) comparando perspectiva.',
    successCriteria:
      'Três fotos nítidas mostrando como a 13mm abre o espaço e a 69mm aproxima o fundo.',
    skill: 'composicao',
    recipeId: 'natural',
    guide: 'thirds',
    sceneId: 'centro-shadows',
    cameraPatch: {
      lensId: 'ultrawide',
      lutId: 'natural',
      aspectRatio: '4:3',
    },
  },

  // --- Rua SP Diurna (5) ---
  {
    id: 'qm-05-tres-diagonais',
    title: '3 Diagonais no Caminho da Padaria (10 min)',
    context: 'rua_sp',
    durationMin: 10,
    difficulty: 'iniciante',
    xp: 80,
    targetShots: 3,
    objective:
      'Encontre 3 linhas diagonais fortes (escadas, sombras, corrimãos ou fachadas) alinhadas à Simetria Dinâmica.',
    successCriteria:
      'Diagonais conduzindo o olhar sem bordas poluídas e horizonte reto (< 1.5°).',
    skill: 'composicao',
    recipeId: 'concreto-bw',
    guide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
    cameraPatch: {
      lensId: 'wide',
      evCompensation: -0.7,
      lutId: 'concreto-bw',
    },
  },
  {
    id: 'qm-06-silhueta-contraluz',
    title: 'Silhueta Contra Luz Forte em -1.3 EV (5 min)',
    context: 'rua_sp',
    durationMin: 5,
    difficulty: 'iniciante',
    xp: 75,
    targetShots: 2,
    objective:
      'Enquadre um pedestre ou árvore contra o sol baixo ou parede muito clara baixando o EV para -1.3.',
    successCriteria:
      'Silhueta escura limpa com contorno reconhecível e fundo iluminado sem branco estourado.',
    skill: 'exposicao',
    recipeId: 'concreto-bw',
    guide: 'thirds',
    sceneId: 'centro-shadows',
    cameraPatch: {
      lensId: 'wide',
      evCompensation: -1.3,
      shutterSpeedSec: 1 / 1000,
      iso: 'auto',
      lutId: 'concreto-bw',
    },
  },
  {
    id: 'qm-07-pescar-luz-5min',
    title: 'Pescar a Luz: 5 Minutos no Mesmo Facho (10 min)',
    context: 'rua_sp',
    durationMin: 10,
    difficulty: 'intermediario',
    xp: 95,
    targetShots: 2,
    objective:
      'Escolha um facho de sol entre prédios, trave -1.0 EV e aguarde pedestres cruzarem o palco de luz.',
    successCriteria:
      'Sujeito iluminado se destacando contra entorno em sombra profunda no passo em “V”.',
    skill: 'rua_sp',
    recipeId: 'concreto-bw',
    guide: 'thirds',
    sceneId: 'centro-shadows',
    cameraPatch: {
      lensId: 'wide',
      evCompensation: -1.0,
      shutterSpeedSec: 1 / 500,
      focusDistanceMeters: 2.5,
      lutId: 'concreto-bw',
    },
  },
  {
    id: 'qm-08-espaco-negativo-sp',
    title: 'Minimalismo Urbano: 70% Espaço Negativo (10 min)',
    context: 'rua_sp',
    durationMin: 10,
    difficulty: 'intermediario',
    xp: 85,
    targetShots: 2,
    objective:
      'Fotografe uma pessoa ou detalhe ocupando menos de 20% do quadro contra paredão de concreto ou céu.',
    successCriteria:
      'Composição silenciosa, geométrica e com separação clara entre figura e fundo.',
    skill: 'composicao',
    recipeId: 'concreto-bw',
    guide: 'thirds',
    sceneId: 'centro-shadows',
    cameraPatch: {
      lensId: 'wide',
      resolutionMode: '50mp',
      iso: 50,
      evCompensation: -0.7,
      lutId: 'concreto-bw',
    },
  },
  {
    id: 'qm-09-ponto-cor-unico',
    title: 'Caça ao Ponto de Cor Único (10 min)',
    context: 'rua_sp',
    durationMin: 10,
    difficulty: 'iniciante',
    xp: 80,
    targetShots: 2,
    objective:
      'Capture um único elemento vermelho ou amarelo vibrante cercado por cinza urbano e asfalto.',
    successCriteria:
      'O olho vai direto para o acento colorido sem outras cores fortes competindo nas bordas.',
    skill: 'cor',
    recipeId: 'portra-warm',
    guide: 'thirds',
    sceneId: 'minhocao-sunset',
    cameraPatch: {
      lensId: 'wide',
      evCompensation: -0.3,
      whiteBalanceKelvin: 5400,
      lutId: 'portra-warm',
    },
  },

  // --- Bike SP (4) ---
  {
    id: 'qm-10-pedal-snap-25m',
    title: 'Pedal Snap 2.5m: 3 Cliques Sem Autofoco (10 min)',
    context: 'bike',
    durationMin: 10,
    difficulty: 'intermediario',
    xp: 95,
    targetShots: 3,
    objective:
      'Em paradas seguras do pedal, saque com uma mão e clique 3 cenas usando MF travado em 2,5m e 1/500s.',
    successCriteria:
      'Assuntos entre 1,5m e 8m perfeitamente nítidos sem nunca tocar na tela para focar.',
    skill: 'rua_sp',
    recipeId: 'portra-warm',
    guide: 'thirds',
    sceneId: 'minhocao-sunset',
    cameraPatch: {
      lensId: 'wide',
      focusDistanceMeters: 2.5,
      shutterSpeedSec: 1 / 500,
      iso: 'auto',
      evCompensation: -0.3,
      lutId: 'portra-warm',
      aspectRatio: '3:2',
    },
  },
  {
    id: 'qm-11-panning-1-30',
    title: 'Panning de Ciclista ou Ônibus a 1/30s (10 min)',
    context: 'bike',
    durationMin: 10,
    difficulty: 'avancado',
    xp: 110,
    targetShots: 2,
    objective:
      'Na ciclovia ou Minhocão, pré-foque em 3m e acompanhe um veículo/ciclista lateralmente em 1/30s.',
    successCriteria:
      'Fundo claramente riscado de movimento com o contorno do assunto principal legível.',
    skill: 'rua_sp',
    recipeId: 'portra-warm',
    guide: 'thirds',
    sceneId: 'minhocao-sunset',
    cameraPatch: {
      lensId: 'wide',
      shutterSpeedSec: 1 / 30,
      iso: 100,
      focusDistanceMeters: 3.0,
      evCompensation: -0.3,
      lutId: 'portra-warm',
      aspectRatio: '16:9',
    },
  },
  {
    id: 'qm-12-sombra-bike-dourada',
    title: 'Sombra da Bike na Hora Dourada (5 min)',
    context: 'bike',
    durationMin: 5,
    difficulty: 'iniciante',
    xp: 75,
    targetShots: 2,
    objective:
      'No fim de tarde, use a sombra alongada da sua bicicleta como linha guia apontando pela rua.',
    successCriteria:
      'Sombra inteira sem cortes abruptos, luz quente preservada em 5600K e contraste marcado.',
    skill: 'composicao',
    recipeId: 'portra-warm',
    guide: 'dynamic-symmetry',
    sceneId: 'minhocao-sunset',
    cameraPatch: {
      lensId: 'wide',
      whiteBalanceKelvin: 5600,
      evCompensation: -0.5,
      lutId: 'portra-warm',
    },
  },
  {
    id: 'qm-13-duas-lentes-ciclovia',
    title: 'Díptico de Pedal Dual-Cam (10 min)',
    context: 'bike',
    durationMin: 10,
    difficulty: 'pro',
    xp: 115,
    targetShots: 2,
    objective:
      'Ative Dual-Cam (24mm + 13mm) numa parada do pedal: detalhe da bike/café na 24mm + rua inteira na 13mm.',
    successCriteria:
      'Dois quadros simultâneos que contam uma história complementar sem repetir o mesmo enquadramento.',
    skill: 'raw_pro',
    recipeId: 'portra-warm',
    guide: 'thirds',
    sceneId: 'minhocao-sunset',
    cameraPatch: {
      lensId: 'wide',
      dualCamEnabled: true,
      secondaryLensId: 'ultrawide',
      shutterSpeedSec: 1 / 250,
      captureFormat: 'raw+jpeg',
      lutId: 'portra-warm',
    },
  },

  // --- Noite SP (4) ---
  {
    id: 'qm-14-reflexo-poca-vitrine',
    title: 'Reflexo em Poça ou Vitrine na Paulista (10 min)',
    context: 'noite_sp',
    durationMin: 10,
    difficulty: 'intermediario',
    xp: 100,
    targetShots: 2,
    objective:
      'Vire o S24 perto de uma poça ou vidraça refletindo neons/semáforos em 3500K com SP Neon 800T.',
    successCriteria:
      'Reflexo nítido e colorido sem letreiros estourados em branco.',
    skill: 'rua_sp',
    recipeId: 'sp-neon-night',
    guide: 'dynamic-symmetry',
    sceneId: 'paulista-neon',
    cameraPatch: {
      lensId: 'wide',
      iso: 800,
      shutterSpeedSec: 1 / 60,
      evCompensation: -0.7,
      whiteBalanceKelvin: 3500,
      lutId: 'sp-neon-night',
      aspectRatio: '16:9',
    },
  },
  {
    id: 'qm-15-hora-azul-complementar',
    title: 'Hora Azul: Céu Cobalto × Janela Quente (10 min)',
    context: 'noite_sp',
    durationMin: 10,
    difficulty: 'intermediario',
    xp: 95,
    targetShots: 2,
    objective:
      'Nos 20 minutos após o pôr do sol, fotografe prédios ou lanternas sob o céu azul em 3800K.',
    successCriteria:
      'Harmonia Complementar (azul × laranja/âmbar) sem céu preto chapado.',
    skill: 'cor',
    recipeId: 'blue-hour-cinema',
    guide: 'golden-spiral',
    sceneId: 'paulista-neon',
    cameraPatch: {
      lensId: 'wide',
      iso: 640,
      shutterSpeedSec: 1 / 60,
      whiteBalanceKelvin: 3800,
      evCompensation: -0.5,
      lutId: 'blue-hour-cinema',
    },
  },
  {
    id: 'qm-16-apoio-rastro-farol',
    title: 'Rastros de Farol Apoiado a 0.5s (10 min)',
    context: 'noite_sp',
    durationMin: 10,
    difficulty: 'avancado',
    xp: 110,
    targetShots: 2,
    objective:
      'Apoie o S24 numa mureta ou passarela, desligue OIS, trave ISO 100 e 0.5s quando carros passarem.',
    successCriteria:
      'Prédios e postes perfeitamente nítidos com linhas luminosas suaves desenhadas pelos faróis.',
    skill: 'exposicao',
    recipeId: 'sp-neon-night',
    guide: 'dynamic-symmetry',
    sceneId: 'paulista-neon',
    cameraPatch: {
      lensId: 'wide',
      iso: 100,
      shutterSpeedSec: 0.5,
      oisEnabled: false,
      whiteBalanceKelvin: 3500,
      lutId: 'sp-neon-night',
      captureFormat: 'raw+jpeg',
    },
  },
  {
    id: 'qm-17-raw-noite-sombras',
    title: 'Recuperação de Sombras em RAW DNG Noturno (10 min)',
    context: 'noite_sp',
    durationMin: 10,
    difficulty: 'pro',
    xp: 115,
    targetShots: 2,
    objective:
      'Fotografe uma cena noturna de alto contraste em `RAW+JPEG` com LUT Flat / DNG Lab e -0.7 EV.',
    successCriteria:
      'Altas luzes protegidas (< 3% clipping) e arquivo DNG pronto para levantar sombras sem ruído plástico.',
    skill: 'raw_pro',
    recipeId: 'flat-raw',
    guide: 'thirds',
    sceneId: 'paulista-neon',
    cameraPatch: {
      lensId: 'wide',
      iso: 800,
      shutterSpeedSec: 1 / 60,
      evCompensation: -0.7,
      captureFormat: 'raw+jpeg',
      lutId: 'flat-raw',
    },
  },

  // --- Trilha (4) ---
  {
    id: 'qm-18-compressao-69mm',
    title: 'Compressão 3x (69mm) no Mirante ou Avenida (10 min)',
    context: 'trilha',
    durationMin: 10,
    difficulty: 'intermediario',
    xp: 95,
    targetShots: 2,
    objective:
      'Use a tele 69mm (3x) para empilhar ao menos 3 planos distantes (morros, árvores ou prédios em sequência).',
    successCriteria:
      'Sensação clara de camadas comprimidas com nitidez firme (1/250s ou mais rápido).',
    skill: 'outdoor',
    recipeId: 'velvia-trilha',
    guide: 'golden-spiral',
    sceneId: 'serra-trilha',
    cameraPatch: {
      lensId: 'tele3x',
      shutterSpeedSec: 1 / 250,
      iso: 100,
      evCompensation: -0.3,
      lutId: 'velvia-trilha',
    },
  },
  {
    id: 'qm-19-ultrawide-primeiro-plano',
    title: 'Drama 13mm: 1º Plano a 40cm da Lente (10 min)',
    context: 'trilha',
    durationMin: 10,
    difficulty: 'intermediario',
    xp: 90,
    targetShots: 2,
    objective:
      'Agache com a 13mm (0.6x) bem próximo de uma pedra, raiz ou samambaia deixando a trilha se abrir atrás.',
    successCriteria:
      'Primeiro plano imponente preenchendo o terço inferior e levando o olhar para a paisagem.',
    skill: 'outdoor',
    recipeId: 'velvia-trilha',
    guide: 'thirds',
    sceneId: 'serra-trilha',
    cameraPatch: {
      lensId: 'ultrawide',
      iso: 100,
      evCompensation: -0.3,
      lutId: 'velvia-trilha',
    },
  },
  {
    id: 'qm-20-aeb-trilha-ceu',
    title: 'Bracketing AEB ±2EV: Mata Sombreada + Céu Claro (10 min)',
    context: 'trilha',
    durationMin: 10,
    difficulty: 'avancado',
    xp: 110,
    targetShots: 1,
    objective:
      'Dispare 1 sequência `aeb3_2ev` em RAW+JPEG numa abertura da trilha onde o sol explode no topo.',
    successCriteria:
      'Três arquivos alinhados preservando nuvens no frame escuro e folhas no frame claro.',
    skill: 'raw_pro',
    recipeId: 'flat-raw',
    guide: 'thirds',
    sceneId: 'serra-trilha',
    cameraPatch: {
      lensId: 'wide',
      bracketingMode: 'aeb3_2ev',
      captureFormat: 'raw+jpeg',
      lutId: 'flat-raw',
    },
  },
  {
    id: 'qm-21-dual-diario-trilha',
    title: 'Díptico Dual-Cam: Cena 13mm + Detalhe 24mm (10 min)',
    context: 'trilha',
    durationMin: 10,
    difficulty: 'pro',
    xp: 115,
    targetShots: 2,
    objective:
      'Registre uma parada da trilha em Dual-Cam mostrando a textura próxima na 24mm e a vastidão na 13mm.',
    successCriteria:
      'Par sincronizado com boa exposição nas duas lentes e narrativa imediata de viagem.',
    skill: 'raw_pro',
    recipeId: 'velvia-trilha',
    guide: 'thirds',
    sceneId: 'serra-trilha',
    cameraPatch: {
      lensId: 'wide',
      dualCamEnabled: true,
      secondaryLensId: 'ultrawide',
      captureFormat: 'raw+jpeg',
      lutId: 'velvia-trilha',
    },
  },

  // --- Praia (3) ---
  {
    id: 'qm-22-mar-sedoso-1-4s',
    title: 'Mar ou Cachoeira Sedosa a 1/4s–0.5s (15 min)',
    context: 'praia',
    durationMin: 15,
    difficulty: 'avancado',
    xp: 120,
    targetShots: 2,
    objective:
      'Ao entardecer, apoie o S24 em uma pedra firme com ISO 50 e 0.5s disparando no recuo da espuma.',
    successCriteria:
      'Pedras 100% nítidas, água com linhas sedosas de recuo e horizonte abaixo de 1°.',
    skill: 'outdoor',
    recipeId: 'velvia-trilha',
    guide: 'thirds',
    sceneId: 'praia-entardecer',
    cameraPatch: {
      lensId: 'ultrawide',
      iso: 50,
      shutterSpeedSec: 0.5,
      evCompensation: -0.7,
      oisEnabled: false,
      aspectRatio: '65:24',
      lutId: 'velvia-trilha',
      captureFormat: 'raw+jpeg',
    },
  },
  {
    id: 'qm-23-horizonte-xpan',
    title: 'Panorama 65:24 na Praia: Horizonte Perfeito (5 min)',
    context: 'praia',
    durationMin: 5,
    difficulty: 'iniciante',
    xp: 75,
    targetShots: 2,
    objective:
      'Ative a proporção panorâmica 65:24 e componha o oceano com inclinação 0.0° no terço inferior ou superior.',
    successCriteria:
      'Horizonte impecavelmente nivelado e um elemento de escala (pedra, barco ou pessoa) equilibrando o quadro.',
    skill: 'composicao',
    recipeId: 'portra-warm',
    guide: 'thirds',
    sceneId: 'praia-entardecer',
    cameraPatch: {
      lensId: 'wide',
      aspectRatio: '65:24',
      evCompensation: -0.3,
      lutId: 'portra-warm',
    },
  },
  {
    id: 'qm-24-praia-complementar-crepusculo',
    title: 'Crepúsculo Complementar: Mar Azul × Céu Laranja (15 min)',
    context: 'praia',
    durationMin: 15,
    difficulty: 'intermediario',
    xp: 100,
    targetShots: 2,
    objective:
      'Capture o contraste entre o mar azulado e o céu alaranjado em 4500K protegendo as altas luzes do horizonte.',
    successCriteria:
      'Harmonia Complementar detectada na Crítica Pós-Clique e gradação suave sem clipping.',
    skill: 'cor',
    recipeId: 'velvia-trilha',
    guide: 'thirds',
    sceneId: 'praia-entardecer',
    cameraPatch: {
      lensId: 'wide',
      whiteBalanceKelvin: 4500,
      evCompensation: -0.7,
      lutId: 'velvia-trilha',
      captureFormat: 'raw+jpeg',
    },
  },
];

export const DEEP_LESSON_XP = 75;
export const FIELD_MISSION_XP = 120;

export interface AcademyProgressInput {
  completedMicroIds?: readonly string[];
  completedQuickMissionIds?: readonly string[];
  completedLessonIds?: readonly string[];
  completedFieldMissionIds?: readonly string[];
}

export interface SkillMastery {
  skill: AcademySkill;
  label: string;
  completed: number;
  total: number;
  pct: number;
}

export interface AcademyProgressSummary {
  totalXp: number;
  currentRank: ProgressionRank;
  nextRank: ProgressionRank | null;
  rankProgressPct: number;
  xpToNextRank: number;
  completedMicroCount: number;
  totalMicroCount: number;
  completedQuickCount: number;
  totalQuickCount: number;
  completedLessonCount: number;
  totalLessonCount: number;
  completedFieldMissionCount: number;
  totalFieldMissionCount: number;
  overallMasteryPct: number;
  skills: Record<AcademySkill, SkillMastery>;
  nextRecommendedMicro: MicroLesson | null;
  recommendedQuickMission: QuickMission | null;
}

function difficultyRankTarget(rank: number): QuickMissionDifficulty[] {
  if (rank <= 1) return ['zero', 'iniciante'];
  if (rank <= 3) return ['iniciante', 'zero', 'intermediario'];
  if (rank <= 6) return ['intermediario', 'iniciante', 'avancado'];
  if (rank <= 8) return ['avancado', 'intermediario', 'pro'];
  return ['pro', 'avancado', 'intermediario'];
}

/**
 * Calcula XP total, Rank atual (1..10), progresso por habilidade (6 skills),
 * maestria geral e próximas ações recomendadas (micro-aula + missão relâmpago).
 */
export function computeAcademyProgress(
  input: AcademyProgressInput = {},
): AcademyProgressSummary {
  const microSet = new Set(input.completedMicroIds ?? []);
  const quickSet = new Set(input.completedQuickMissionIds ?? []);
  const lessonSet = new Set(input.completedLessonIds ?? []);
  const fieldSet = new Set(input.completedFieldMissionIds ?? []);

  let totalXp = 0;
  let completedMicroCount = 0;
  let completedQuickCount = 0;
  let completedLessonCount = 0;
  let completedFieldMissionCount = 0;

  const skillTotals: Record<AcademySkill, { completed: number; total: number }> = {
    exposicao: { completed: 0, total: 0 },
    composicao: { completed: 0, total: 0 },
    cor: { completed: 0, total: 0 },
    rua_sp: { completed: 0, total: 0 },
    outdoor: { completed: 0, total: 0 },
    raw_pro: { completed: 0, total: 0 },
  };

  for (const ml of MICRO_LESSONS) {
    skillTotals[ml.skill].total += 1;
    if (microSet.has(ml.id)) {
      completedMicroCount += 1;
      totalXp += ml.xp;
      skillTotals[ml.skill].completed += 1;
    }
  }

  for (const qm of QUICK_MISSIONS) {
    skillTotals[qm.skill].total += 1;
    if (quickSet.has(qm.id)) {
      completedQuickCount += 1;
      totalXp += qm.xp;
      skillTotals[qm.skill].completed += 1;
    }
  }

  for (const lesson of LESSONS) {
    if (lessonSet.has(lesson.id)) {
      completedLessonCount += 1;
      totalXp += DEEP_LESSON_XP;
    }
  }

  for (const mission of FIELD_MISSIONS) {
    if (fieldSet.has(mission.id)) {
      completedFieldMissionCount += 1;
      totalXp += FIELD_MISSION_XP;
    }
  }

  // Determina Rank atual e próximo Rank
  let currentRank = PROGRESSION_RANKS[0];
  for (const candidate of PROGRESSION_RANKS) {
    if (totalXp >= candidate.minXp) {
      currentRank = candidate;
    } else {
      break;
    }
  }

  const nextRank =
    PROGRESSION_RANKS.find((r) => r.rank === currentRank.rank + 1) ?? null;

  let rankProgressPct = 100;
  let xpToNextRank = 0;
  if (nextRank) {
    const span = Math.max(1, nextRank.minXp - currentRank.minXp);
    const gained = Math.max(0, totalXp - currentRank.minXp);
    rankProgressPct = Math.min(100, Math.round((gained / span) * 100));
    xpToNextRank = Math.max(0, nextRank.minXp - totalXp);
  }

  const skills = {} as Record<AcademySkill, SkillMastery>;
  for (const key of ALL_SKILLS) {
    const { completed, total } = skillTotals[key];
    skills[key] = {
      skill: key,
      label: SKILL_LABELS[key],
      completed,
      total,
      pct: total === 0 ? 0 : Math.round((completed / total) * 100),
    };
  }

  const totalItems =
    MICRO_LESSONS.length +
    QUICK_MISSIONS.length +
    LESSONS.length +
    FIELD_MISSIONS.length;
  const completedItems =
    completedMicroCount +
    completedQuickCount +
    completedLessonCount +
    completedFieldMissionCount;
  const overallMasteryPct =
    totalItems === 0
      ? 0
      : Math.min(100, Math.round((completedItems / totalItems) * 100));

  const nextRecommendedMicro =
    MICRO_LESSONS.find((ml) => !microSet.has(ml.id)) ?? null;

  // Recomenda a missão relâmpago não concluída mais adequada ao Rank atual
  const remainingQuick = QUICK_MISSIONS.filter((qm) => !quickSet.has(qm.id));
  const preferredDiffs = difficultyRankTarget(currentRank.rank);
  let recommendedQuickMission: QuickMission | null = null;
  for (const diff of preferredDiffs) {
    const match = remainingQuick.find((qm) => qm.difficulty === diff);
    if (match) {
      recommendedQuickMission = match;
      break;
    }
  }
  if (!recommendedQuickMission && remainingQuick.length > 0) {
    recommendedQuickMission = remainingQuick[0];
  }

  return {
    totalXp,
    currentRank,
    nextRank,
    rankProgressPct,
    xpToNextRank,
    completedMicroCount,
    totalMicroCount: MICRO_LESSONS.length,
    completedQuickCount,
    totalQuickCount: QUICK_MISSIONS.length,
    completedLessonCount,
    totalLessonCount: LESSONS.length,
    completedFieldMissionCount,
    totalFieldMissionCount: FIELD_MISSIONS.length,
    overallMasteryPct,
    skills,
    nextRecommendedMicro,
    recommendedQuickMission,
  };
}

export function getMicroLessonById(id: string): MicroLesson | undefined {
  return MICRO_LESSONS.find((ml) => ml.id === id);
}

export function getMicroLessonsByTrack(trackIndex: number): MicroLesson[] {
  return MICRO_LESSONS.filter((ml) => ml.trackIndex === trackIndex);
}

export function getQuickMissionById(id: string): QuickMission | undefined {
  return QUICK_MISSIONS.find((qm) => qm.id === id);
}

export interface QuickMissionFilterOptions {
  context?: QuickMissionContext | 'all';
  durationMin?: 5 | 10 | 15 | 'all';
  difficulty?: QuickMissionDifficulty | 'all';
  skill?: AcademySkill | 'all';
}

export function filterQuickMissions(
  options: QuickMissionFilterOptions = {},
): QuickMission[] {
  return QUICK_MISSIONS.filter((qm) => {
    if (options.context && options.context !== 'all' && qm.context !== options.context) {
      return false;
    }
    if (
      options.durationMin &&
      options.durationMin !== 'all' &&
      qm.durationMin !== options.durationMin
    ) {
      return false;
    }
    if (
      options.difficulty &&
      options.difficulty !== 'all' &&
      qm.difficulty !== options.difficulty
    ) {
      return false;
    }
    if (options.skill && options.skill !== 'all' && qm.skill !== options.skill) {
      return false;
    }
    return true;
  });
}
