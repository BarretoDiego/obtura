/**
 * Obtura — Academia de Fotografia (Iniciante → Profissional).
 *
 * 6 módulos progressivos e 18 aulas práticas desenhadas para o Galaxy S24,
 * fotografia de rua em São Paulo (a pé e de bike), trilhas, praias e fluxo RAW/Homelab.
 */

import type { CompositionGuide } from '../camera/presets.ts';

export type SkillLevel =
  | 'iniciante'
  | 'intermediario'
  | 'avancado'
  | 'profissional';

export interface LessonQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  moduleId: string;
  title: string;
  level: SkillLevel;
  durationMin: number;
  summary: string;
  keyConcepts: string[];
  s24Tip: string;
  practiceExercise: string;
  quiz: LessonQuiz;
  recommendedPresetId?: string;
  recommendedGuide?: CompositionGuide;
}

export interface CurriculumModule {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  level: SkillLevel;
  levelLabel: string;
  summary: string;
  lessonIds: string[];
}

export const CURRICULUM_MODULES: CurriculumModule[] = [
  {
    id: 'mod-01-luz-triangulo',
    order: 1,
    title: 'Domando a Luz & o Triângulo no Galaxy S24',
    subtitle: 'Obturador, ISO real, EV e leitura de histograma',
    level: 'iniciante',
    levelLabel: 'Iniciante',
    summary:
      'Como lentes de abertura fixa mudam a lógica do triângulo de exposição no celular e como assumir o controle da luz sem depender do modo automático.',
    lessonIds: [
      'l01-obturador-movimento',
      'l02-iso-ruido-s24',
      'l03-ev-histograma',
    ],
  },
  {
    id: 'mod-02-composicao-olhar',
    order: 2,
    title: 'Composição, Geometria & Olhar',
    subtitle: 'Grades, linhas guias, camadas e espaço negativo',
    level: 'iniciante',
    levelLabel: 'Iniciante → Intermediário',
    summary:
      'Treine o olhar para transformar o caos visual de São Paulo e a imensidão das trilhas em quadros com intenção, ritmo e profundidade.',
    lessonIds: [
      'l04-tercos-espiral-simetria',
      'l05-linhas-guias-enquadramento',
      'l06-camadas-espaco-negativo',
    ],
  },
  {
    id: 'mod-03-cor-narrativa',
    order: 3,
    title: 'Cor, Kelvin & Narrativa Visual',
    subtitle: 'Temperatura criativa, harmonias e qualidade da luz',
    level: 'intermediario',
    levelLabel: 'Intermediário',
    summary:
      'Domine o balanço de branco em Kelvin como ferramenta artística, reconheça harmonias cromáticas na rua e saiba explorar cada tipo de luz do dia.',
    lessonIds: [
      'l07-kelvin-criativo',
      'l08-harmonias-de-cor',
      'l09-luz-dura-difusa-horas',
    ],
  },
  {
    id: 'mod-04-rua-sao-paulo',
    order: 4,
    title: 'Fotografia de Rua em São Paulo (A Pé e de Bike)',
    subtitle: 'Snap Focus, pescar a luz e drama noturno paulistano',
    level: 'intermediario',
    levelLabel: 'Intermediário → Avançado',
    summary:
      'Técnicas de saque rápido para fotografar a cidade em movimento sem perder o instante decisivo — do sol forte no Minhocão à garoa com neon na Paulista.',
    lessonIds: [
      'l10-snap-focus-hiperfocal',
      'l11-pescar-a-luz',
      'l12-noite-dramatica-sp',
    ],
  },
  {
    id: 'mod-05-trilhas-praias',
    order: 5,
    title: 'Trilhas, Praias & Viagens com as 3 Lentes',
    subtitle: '13mm vs. 69mm, longa exposição e Bracketing AEB',
    level: 'avancado',
    levelLabel: 'Avançado',
    summary:
      'Tire o máximo das três lentes físicas do S24 fora da cidade: comprima cadeias de montanhas, suavize o mar ao entardecer e capture céus difíceis sem estourar.',
    lessonIds: [
      'l13-escolhendo-13mm-vs-69mm',
      'l14-longa-exposicao-sem-nd',
      'l15-bracketing-aeb-contraste',
    ],
  },
  {
    id: 'mod-06-raw-homelab',
    order: 6,
    title: 'RAW DNG, Câmeras Paralelas & Fluxo Homelab',
    subtitle: 'Captura 12/16-bit, Dual-Cam narrativa e curadoria privada',
    level: 'profissional',
    levelLabel: 'Profissional',
    summary:
      'Construa um fluxo autoral completo: negativos digitais limpos sem nitidez artificial, narrativa simultânea com duas lentes e arquivo sincronizado no seu Homelab.',
    lessonIds: [
      'l16-raw-dng-12-16bit',
      'l17-cameras-paralelas-dual-cam',
      'l18-fluxo-homelab-revela',
    ],
  },
];

export const LESSONS: Lesson[] = [
  // =========================================================================
  // MÓDULO 1 — Domando a Luz & o Triângulo no Galaxy S24
  // =========================================================================
  {
    id: 'l01-obturador-movimento',
    moduleId: 'mod-01-luz-triangulo',
    title: 'Velocidade do Obturador: Congelar vs. Borrar',
    level: 'iniciante',
    durationMin: 6,
    summary:
      'Como a abertura das lentes do Galaxy S24 é fixa (f/1.8 na 24mm), o obturador é seu principal pincel criativo para decidir se o movimento vira estátua ou energia.',
    keyConcepts: [
      '1/500s ou mais rápido congela ciclistas, passos rápidos e respingos d’água.',
      '1/60s a 1/125s segura caminhadas tranquilas com leve sensação de vida.',
      '1/15s a 1/30s cria arrasto intencional (panning) quando você acompanha o assunto.',
      'Regra recíproca: na mão livre, evite ir muito abaixo de 1/(distância focal) para evitar tremor.',
    ],
    s24Tip:
      'O OIS óptico existe na 24mm (1x) e na 69mm (3x), mas NÃO na 13mm (0.6x). Na 24mm com mão firme você consegue até ~1/20s em cenas estáticas; na 69mm, mire em 1/60s ou mais rápido.',
    practiceExercise:
      'Na ciclovia da Paulista ou Faria Lima, faça duas fotos do mesmo ciclista: a primeira em 1/1000s para congelar cada raio da roda e a segunda em 1/30s girando o corpo junto com a bike.',
    quiz: {
      question:
        'Você quer fotografar um ciclista passando no Minhocão com o fundo riscado de movimento e a bike nítida. Qual velocidade é o melhor ponto de partida?',
      options: ['1/2000s', '1/500s', '1/30s acompanhando o movimento', '2.0s na mão livre'],
      correctIndex: 2,
      explanation:
        '1/30s combinada com o movimento suave de acompanhar o ciclista (panning) borra o fundo estacionário enquanto mantém o assunto legível.',
    },
    recommendedPresetId: 'bike-panning',
    recommendedGuide: 'thirds',
  },
  {
    id: 'l02-iso-ruido-s24',
    moduleId: 'mod-01-luz-triangulo',
    title: 'ISO & Ruído Real no Sensor do Galaxy S24',
    level: 'iniciante',
    durationMin: 6,
    summary:
      'Entenda o que o ISO realmente faz no sensor do celular, onde está a zona limpa de qualidade do S24 e quando aceitar um pouco de grão para salvar a foto.',
    keyConcepts: [
      'ISO baixo (50–200) entrega máxima faixa dinâmica e cores limpas sob sol ou luz abundante.',
      'ISO médio (400–800) é o ponto doce para fim de tarde, interiores iluminados e rua noturna.',
      'ISO alto (1600–3200) amplia o sinal e traz ruído cromático — melhor capturar uma foto nítida com grão do que uma foto borrada em ISO 100.',
      'No RAW DNG o ruído parece grão fino de filme, sem o aspecto “aquarelado” do denoise agressivo do JPEG automático.',
    ],
    s24Tip:
      'Na lente principal 24mm do S24, o ISO 50 a 800 é surpreendentemente limpo em RAW DNG. Já na tele 69mm (sensor menor e f/2.4), tente ficar abaixo de ISO 800 à noite sempre que possível.',
    practiceExercise:
      'Ao anoitecer, fotografe uma vitrine ou café em ISO 100 (apoiando o celular numa mureta), depois em ISO 800 e em ISO 3200. Compare as sombras no Rolo do Obtura.',
    quiz: {
      question:
        'À noite na rua, você prefere evitar foto tremida sem apoio. Qual decisão faz mais sentido técnico?',
      options: [
        'Forçar ISO 50 e deixar o obturador cair para 1/4s na mão',
        'Subir o ISO para 800–1600 para manter o obturador em 1/60s',
        'Desligar o OIS para economizar luz',
        'Mudar para 50MP no escuro',
      ],
      correctIndex: 1,
      explanation:
        'Foto tremida não tem conserto na edição; ruído de ISO 800–1600 é controlável (especialmente em RAW DNG) e preserva a nitidez do momento.',
    },
    recommendedPresetId: 'sp-night-neon',
    recommendedGuide: 'thirds',
  },
  {
    id: 'l03-ev-histograma',
    moduleId: 'mod-01-luz-triangulo',
    title: 'Compensação EV & Leitura de Histograma',
    level: 'iniciante',
    durationMin: 7,
    summary:
      'A tela do celular engana sob sol forte ou à noite. O histograma diz a verdade matemática da sua exposição e evita céus e letreiros estourados.',
    keyConcepts: [
      'Esquerda do histograma = sombras/pretos; centro = tons médios; direita = altas luzes/brancos.',
      'Pico colado na parede direita significa clipping (branco puro sem detalhe irrecuperável).',
      'Em câmeras digitais e smartphones, expor protegendo as altas luzes (-0.3 a -1.0 EV) preserva céu, nuvens e neons.',
      'Sombras em RAW DNG podem ser levantadas depois; altas luzes estouradas morrem para sempre.',
    ],
    s24Tip:
      'Ative a Zebra 95% junto com o Histograma no Visor Pro do Obtura. Quando um prédio branco ou placa luminosa acender zebra, gire o EV para -0.7 e veja a textura voltar na hora.',
    practiceExercise:
      'Em um dia ensolarado no Centro ou parque, aponte para uma cena com sol forte e sombra. Tire uma foto em 0 EV e outra em -0.7 EV observando o lado direito do histograma.',
    quiz: {
      question:
        'O que significa um pico alto encostado totalmente na borda direita do histograma?',
      options: [
        'A imagem está perfeitamente nítida',
        'Há altas luzes estouradas (clipping) com perda definitiva de detalhe',
        'O balanço de branco está muito frio',
        'O ISO está baixo demais',
      ],
      correctIndex: 1,
      explanation:
        'A borda direita representa o branco absoluto (255). Quando há acúmulo ali, o sensor saturou e não há mais informação de textura para recuperar.',
    },
    recommendedPresetId: 'architecture-bw',
    recommendedGuide: 'none',
  },

  // =========================================================================
  // MÓDULO 2 — Composição, Geometria & Olhar
  // =========================================================================
  {
    id: 'l04-tercos-espiral-simetria',
    moduleId: 'mod-02-composicao-olhar',
    title: 'Regra dos Terços, Espiral Áurea & Simetria Dinâmica',
    level: 'iniciante',
    durationMin: 7,
    summary:
      'Guias de composição não são prisões — são mapas de tensão visual que ajudam o olho de quem vê a percorrer sua fotografia sem esforço.',
    keyConcepts: [
      'Regra dos Terços: ponto de partida versátil para horizontes de praia e sujeitos caminhando na rua.',
      'Espiral Áurea: conduz o olhar de forma orgânica até o ponto focal — ótima para trilhas, ondas e escadarias.',
      'Simetria Dinâmica: diagonais cruzadas usadas por mestres como Cartier-Bresson para criar energia em cenas urbanas.',
      'Deixe “espaço de respiro” na direção para onde a pessoa ou a bike está olhando/se movendo.',
    ],
    s24Tip:
      'Alterne a grade direto no Visor Pro do Obtura conforme a cena: Terços para rua rápida, Simetria Dinâmica para viadutos e arquitetura, Espiral Áurea para mirantes.',
    practiceExercise:
      'Escolha um cruzamento movimentado e faça 3 fotos usando uma grade diferente em cada uma (Terços, Espiral Áurea e Simetria Dinâmica), comparando qual transmite mais energia.',
    quiz: {
      question:
        'Qual guia de composição funciona melhor para organizar diagonais arquitetônicas fortes e criar tensão dinâmica na rua?',
      options: [
        'Simetria Dinâmica',
        'Grade desligada sempre',
        'Apenas recorte quadrado 1:1',
        'Foco central travado',
      ],
      correctIndex: 0,
      explanation:
        'A Simetria Dinâmica alinha diagonais estruturais e seus pontos perpendiculares, trazendo ritmo e energia a fachadas, escadas e cruzamentos.',
    },
    recommendedPresetId: 'architecture-bw',
    recommendedGuide: 'dynamic-symmetry',
  },
  {
    id: 'l05-linhas-guias-enquadramento',
    moduleId: 'mod-02-composicao-olhar',
    title: 'Linhas Guias & Enquadramento Natural na Arquitetura',
    level: 'iniciante',
    durationMin: 7,
    summary:
      'Use viadutos, faixas de pedestres, trilhos, janelas e copas de árvores como molduras naturais que apontam direto para o protagonista da imagem.',
    keyConcepts: [
      'Linhas convergentes criam sensação imediata de profundidade em uma foto 2D.',
      'Enquadramento dentro do enquadramento (arcos, pilastras, galhos, retrovisores) isola o assunto em ruas caóticas.',
      'Abaixe o ponto de vista: descer 40cm transforma uma calçada comum em uma rampa dramática.',
      'Fique atento às bordas do quadro para não cortar cabeças ou deixar postes “saindo” do assunto.',
    ],
    s24Tip:
      'A lente 13mm (0.6x) exagera a convergência de linhas próximas ao chão; já a 24mm (1x) mantém verticais mais naturais se você mantiver o S24 nivelado pelo horizonte eletrônico.',
    practiceExercise:
      'No vão do MASP, no Viaduto do Chá ou numa passagem subterrânea, encontre uma moldura arquitetônica fixa e aguarde um pedestre entrar no ponto exato de luz.',
    quiz: {
      question:
        'Por que o “enquadramento natural” (como fotografar através de um arco ou entre dois pilares) é tão útil na fotografia de rua?',
      options: [
        'Porque aumenta automaticamente o ISO',
        'Porque organiza o caos do ambiente e direciona o olhar para o assunto principal',
        'Porque substitui o uso do obturador',
        'Porque elimina a necessidade de foco',
      ],
      correctIndex: 1,
      explanation:
        'Molduras naturais simplificam bordas distraídas e criam profundidade entre primeiro plano e assunto principal.',
    },
    recommendedPresetId: 'street-snap-day',
    recommendedGuide: 'dynamic-symmetry',
  },
  {
    id: 'l06-camadas-espaco-negativo',
    moduleId: 'mod-02-composicao-olhar',
    title: 'Camadas (1º Plano, Assunto e Fundo) & Espaço Negativo',
    level: 'intermediario',
    durationMin: 8,
    summary:
      'O que separa uma foto “bonitinha” de uma fotografia memorável é o equilíbrio entre profundidade em camadas e coragem de deixar áreas vazias respirarem.',
    keyConcepts: [
      'Três camadas (primeiro plano próximo, assunto no plano médio, contexto no fundo) fazem o espectador “entrar” na cena.',
      'Espaço negativo (céu, parede de concreto, sombra densa ou mar aberto) dá escala e silêncio visual ao protagonista.',
      'Separação figura-fundo: contraste claro-escuro (pessoa iluminada contra sombra escura, ou silhueta contra parede clara).',
      'Um passo para o lado limpa sobreposições indesejadas entre camadas.',
    ],
    s24Tip:
      'Como sensores de celular têm grande profundidade de campo natural, você tem uma vantagem incrível em camadas: tudo pode contar história ao mesmo tempo na 24mm, sem depender de desfoque artificial.',
    practiceExercise:
      'Fotografe uma única pessoa caminhando contra uma grande fachada lisa ou paredão de sombra, deixando pelo menos 65% do quadro como espaço negativo.',
    quiz: {
      question:
        'Qual recurso visual melhor separa o protagonista do fundo em uma rua cheia de placas e carros?',
      options: [
        'Colocar um assunto escuro sobre um fundo escuro',
        'Usar contraste claro-escuro (figura iluminada em fundo escuro ou silhueta em fundo claro)',
        'Aumentar a saturação ao máximo',
        'Fotografar sempre com a câmera frontal',
      ],
      correctIndex: 1,
      explanation:
        'A separação tonal figura-fundo garante leitura instantânea do assunto mesmo em cenários urbanos complexos.',
    },
    recommendedPresetId: 'architecture-bw',
    recommendedGuide: 'thirds',
  },

  // =========================================================================
  // MÓDULO 3 — Cor, Kelvin & Narrativa Visual
  // =========================================================================
  {
    id: 'l07-kelvin-criativo',
    moduleId: 'mod-03-cor-narrativa',
    title: 'Balanço de Branco Criativo em Kelvin',
    level: 'intermediario',
    durationMin: 7,
    summary:
      'O Auto WB tenta deixar toda cena “neutra” — e muitas vezes mata a magia do pôr do sol ou do neon noturno. Travar o Kelvin devolve a emoção da luz.',
    keyConcepts: [
      'Kelvin mais baixo (3000K–3800K) esfria a imagem para azul/ciano — perfeito para noite urbana cinematográfica.',
      'Kelvin neutro (5200K–5600K) preserva a cor verdadeira da luz solar e respeita o calor natural de lâmpadas.',
      'Kelvin mais alto (6200K–7500K) aquece a imagem para dourado/âmbar — realça fins de tarde e sombras frias.',
      'O controle Tint (Verde ↔ Magenta) corrige lâmpadas fluorescentes esverdeadas de metrô e túneis.',
    ],
    s24Tip:
      'Em São Paulo à noite, experimente travar 3500K com o LUT SP Neon 800T: o asfalto e as sombras ganham tom cinematográfico azulado enquanto faróis e letreiros explodem em âmbar e vermelho.',
    practiceExercise:
      'Ao entardecer, fotografe a mesma esquina em Auto WB, em 3500K e em 6800K. Observe como apenas a temperatura de cor muda completamente a narrativa emocional.',
    quiz: {
      question:
        'Se você fotografar um pôr do sol dourado e aumentar o Balanço de Branco manual de 5200K para 7000K, o que acontece na imagem?',
      options: [
        'A cena fica mais fria e azulada',
        'A cena fica mais quente e dourada/âmbar',
        'A cena perde toda a cor e vira P&B',
        'A velocidade do obturador dobra',
      ],
      correctIndex: 1,
      explanation:
        'Valores mais altos de Kelvin instruem a câmera a compensar uma luz supostamente mais fria, adicionando calor (âmbar/dourado) à imagem.',
    },
    recommendedPresetId: 'sp-night-neon',
    recommendedGuide: 'thirds',
  },
  {
    id: 'l08-harmonias-de-cor',
    moduleId: 'mod-03-cor-narrativa',
    title: 'Harmonias de Cor: Complementares, Análogas & P&B',
    level: 'intermediario',
    durationMin: 8,
    summary:
      'Grandes fotógrafos de cor não fotografam “tudo colorido” — eles editam a cena com os pés para escolher duas ou três cores que conversam entre si.',
    keyConcepts: [
      'Complementares (opostas no círculo, como Azul/Ciano × Laranja/Âmbar): criam impacto cinematográfico imediato.',
      'Análogas (vizinhas, como verdes e turquesas na Mata Atlântica): transmitem calma, imersão e coesão.',
      'Tríade Urbana (ex.: Ciano + Magenta + Âmbar na Paulista): energia elétrica controlada por fundo escuro.',
      'Quando as cores competem sem propósito, converter para Concreto P&B salva a hierarquia da cena.',
    ],
    s24Tip:
      'Depois do clique, abra a Crítica Pós-Clique do Obtura: ela analisa automaticamente a paleta dominante da sua foto e mostra qual harmonia cromática você construiu.',
    practiceExercise:
      'Escolha uma cor dominante antes de sair (por exemplo, vermelho ou amarelo) e cace 5 cenas em que essa cor apareça em contraste com sombras frias ou neutras.',
    quiz: {
      question:
        'A clássica combinação de céu azul profundo da Hora Azul com janelas e postes alaranjados é um exemplo de qual harmonia de cor?',
      options: ['Análoga', 'Monocromática', 'Complementar', 'Acromática'],
      correctIndex: 2,
      explanation:
        'Azul e laranja ocupam lados opostos do círculo cromático (cerca de 180°), formando uma harmonia complementar de altíssimo apelo visual.',
    },
    recommendedPresetId: 'sp-night-neon',
    recommendedGuide: 'thirds',
  },
  {
    id: 'l09-luz-dura-difusa-horas',
    moduleId: 'mod-03-cor-narrativa',
    title: 'Luz Dura, Luz Difusa, Hora Dourada & Hora Azul',
    level: 'intermediario',
    durationMin: 7,
    summary:
      'Não existe “luz ruim” — existe luz usada para o assunto errado. Aprenda o que cada horário do dia favorece em São Paulo e na natureza.',
    keyConcepts: [
      'Luz dura (sol alto 10h–15h): cria sombras geométricas afiadas, perfeitas para Concreto P&B e arquitetura.',
      'Luz difusa (céu nublado/garoa paulistana): funciona como um softbox gigante, ideal para retratos, cores saturadas e mata fechada.',
      'Hora Dourada (45 min após nascer / antes do pôr do sol): luz lateral baixa que cria volume, brilho e calor.',
      'Hora Azul (20–30 min após o pôr do sol): o céu ainda tem cor azul profunda em vez de preto chapado, equilibrando luzes urbanas.',
    ],
    s24Tip:
      'Em dias nublados de garoa em SP, não guarde o celular! O asfalto molhado vira um espelho natural e o céu difuso entrega cores incrivelmente ricas sem sombras estouradas.',
    practiceExercise:
      'Fotografe o mesmo ponto da cidade em dois momentos: sob sol forte (com foco em sombras duras) e 15 minutos após o pôr do sol na Hora Azul.',
    quiz: {
      question:
        'Qual é a principal vantagem fotográfica da Hora Azul em comparação com a noite fechada (22h)?',
      options: [
        'As ruas ficam completamente vazias',
        'O céu ainda guarda um azul profundo que equilibra o contraste com as luzes artificiais da cidade',
        'Não é necessário cuidar da velocidade do obturador',
        'O sensor ganha abertura f/1.0',
      ],
      correctIndex: 1,
      explanation:
        'Na Hora Azul, a luminância do céu se aproxima das luzes dos prédios e postes, evitando céus pretos vazios e criando contraste azul × âmbar.',
    },
    recommendedPresetId: 'street-snap-day',
    recommendedGuide: 'thirds',
  },

  // =========================================================================
  // MÓDULO 4 — Fotografia de Rua em São Paulo (A Pé e de Bike)
  // =========================================================================
  {
    id: 'l10-snap-focus-hiperfocal',
    moduleId: 'mod-04-rua-sao-paulo',
    title: 'Snap Focus & Foco Hiperfocal (Estilo Ricoh GR)',
    level: 'intermediario',
    durationMin: 8,
    summary:
      'O segredo dos fotógrafos de rua mais rápidos do mundo: pré-focar na distância certa para clicar no instante em que a cena acontece, sem atraso de autofoco.',
    keyConcepts: [
      'Na lente 24mm f/1.8 do S24, a distância hiperfocal fica perto de 2,4 metros.',
      'Travando o foco manual (MF) em 2,5m, tudo entre ~1,2m e o infinito entra na zona aceitável de nitidez.',
      'Sem busca de foco (AF hunting), o disparo fica praticamente instantâneo — ideal parando a bike num semáforo.',
      'Com o tempo você decora a distância de 2,5m no olhar (cerca de 3 passos largos).',
    ],
    s24Tip:
      'Carregue o preset “Rua Snap 2.5m” no Visor Pro: ele já trava 24mm, MF em 2.5m, 1/500s e exibe a faixa de nitidez no Coach ao Vivo.',
    practiceExercise:
      'Caminhe 15 minutos por uma avenida movimentada com o foco travado em 2,5m e 1/500s, sem tocar na tela para focar — concentre 100% da atenção no gesto e no enquadramento.',
    quiz: {
      question:
        'Na lente principal 24mm do Galaxy S24, qual é o grande benefício de travar o foco manual em 2,5m (Snap Focus)?',
      options: [
        'Criar desfoque extremo de retrato',
        'Eliminar o atraso do autofoco mantendo nítida uma faixa ampla de cerca de 1,2m até o infinito',
        'Reduzir o tamanho do arquivo RAW pela metade',
        'Permitir fotografar estrelas sem tripé',
      ],
      correctIndex: 1,
      explanation:
        'Por causa do sensor compacto e da distância hiperfocal próxima de 2,4m na 24mm do S24, travar em 2,5m garante nitidez imediata do plano médio ao infinito.',
    },
    recommendedPresetId: 'street-snap-day',
    recommendedGuide: 'thirds',
  },
  {
    id: 'l11-pescar-a-luz',
    moduleId: 'mod-04-rua-sao-paulo',
    title: '“Pescar a Luz”: Encontre o Palco, Espere o Personagem',
    level: 'avancado',
    durationMin: 8,
    summary:
      'Em vez de correr atrás de pessoas aleatórias, escolha primeiro um raio de luz dramático, trave a exposição e deixe a cidade entrar no seu teatro.',
    keyConcepts: [
      'Primeiro procure a luz e o cenário (um facho de sol entre prédios, uma faixa de pedestres, um reflexo).',
      'Trave exposição para o ponto iluminado (-0.7 a -1.0 EV) para que o entorno mergulhe em sombra dramática.',
      'Permaneça parado 2 a 5 minutos: as pessoas passam a ignorar sua presença e agem naturalmente.',
      'Clique no momento em que o passo (pernas abertas em “V”) ou o gesto encontra exatamente o facho de luz.',
    ],
    s24Tip:
      'Se estiver de bike, estacione encostado na sombra fora do fluxo, ajuste EV e MF em 2,5m com uma mão e aguarde 3 ciclos de semáforo antes de seguir pedalando.',
    practiceExercise:
      'Encontre um facho de sol atravessando uma calçada sombreada. Monte o enquadramento, subexponha -1.0 EV e espere ao menos 5 pessoas cruzarem o ponto iluminado.',
    quiz: {
      question:
        'Na técnica de “pescar a luz” em fotografia de rua, qual é a ordem correta de decisões?',
      options: [
        'Correr atrás de alguém interessante e torcer para a luz melhorar',
        'Escolher o palco de luz e composição primeiro, travar a exposição e esperar o sujeito entrar no quadro',
        'Usar flash LED em todos os pedestres',
        'Fotografar somente em modo automático sem olhar o fundo',
      ],
      correctIndex: 1,
      explanation:
        'Construir o palco de luz e geometria antes garante que, quando o elemento humano surgir, o fundo, a exposição e o contraste já estejam perfeitos.',
    },
    recommendedPresetId: 'architecture-bw',
    recommendedGuide: 'thirds',
  },
  {
    id: 'l12-noite-dramatica-sp',
    moduleId: 'mod-04-rua-sao-paulo',
    title: 'Noite Dramática em SP: Chuva, Neon & Silhuetas',
    level: 'avancado',
    durationMin: 9,
    summary:
      'A noite paulistana tem cinema em cada esquina — mas o modo automático destrói o clima tentando transformar a noite em dia. Assuma o escuro.',
    keyConcepts: [
      'Não tente clarear tudo: sombras pretas profundas são o que faz o neon e o farol brilharem.',
      'Meça e proteja as luzes fortes (-0.7 EV) para que letreiros continuem legíveis e coloridos.',
      'Chuva e poças dobram a luz disponível no chão e criam simetrias espelhadas incríveis.',
      'Use silhuetas contra vitrines, faróis de ônibus ou abrigos iluminados para histórias cheias de mistério.',
    ],
    s24Tip:
      'Apoie os cotovelos no peito (ou o S24 no guidão/mureta) e use 1/60s com ISO 800 e RAW+JPEG na 24mm. Desligue o flash sempre.',
    practiceExercise:
      'Em uma noite úmida na Paulista, Augusta ou Liberdade, busque uma poça ou faixa molhada que reflita um letreiro e fotografe uma silhueta passando por cima do reflexo.',
    quiz: {
      question:
        'Por que fotos noturnas no modo automático do celular frequentemente perdem o clima dramático?',
      options: [
        'Porque o modo automático tenta iluminar todas as sombras como se fosse dia, lavando o contraste e estourando letreiros',
        'Porque o sensor não enxerga luz vermelha',
        'Porque o modo automático desliga a lente principal',
        'Porque RAW não funciona à noite',
      ],
      correctIndex: 0,
      explanation:
        'O algoritmo automático busca exposição média alta; assumir -0.7 EV manualmente devolve profundidade às sombras e preserva cores nos neons.',
    },
    recommendedPresetId: 'sp-night-neon',
    recommendedGuide: 'dynamic-symmetry',
  },

  // =========================================================================
  // MÓDULO 5 — Trilhas, Praias & Viagens com as 3 Lentes
  // =========================================================================
  {
    id: 'l13-escolhendo-13mm-vs-69mm',
    moduleId: 'mod-05-trilhas-praias',
    title: '13mm Ultrawide vs. 69mm Tele 3x na Natureza',
    level: 'avancado',
    durationMin: 8,
    summary:
      'Trocar de lente não é “dar zoom por preguiça” — é escolher como o espaço entre o primeiro plano e o horizonte vai se comportar.',
    keyConcepts: [
      '13mm (0.6x) amplia o primeiro plano e empurra o fundo para longe: exige um elemento forte bem perto da lente (rocha, flor, raiz, espuma).',
      '24mm (1x) é o ponto natural documental para trilhas, retratos ambientais e acampamentos.',
      '69mm (3x) comprime planos distantes, fazendo montanhas, nuvens, ilhas e o sol parecerem imensos e empilhados.',
      'Use a 69mm para isolar padrões na mata, surfistas distantes ou camadas de neblina na Serra do Mar.',
    ],
    s24Tip:
      'Nunca use zoom digital 2.9x antes de saltar para a 3x! Na 3x (69mm) você entra no sensor teleobjetivo óptico dedicado do S24 com nitidez real.',
    practiceExercise:
      'Em um mirante ou praia, faça duas fotos do mesmo horizonte: uma em 13mm agachado bem perto de uma pedra/vegetação e outra em 69mm isolando apenas as camadas distantes.',
    quiz: {
      question:
        'Você está em um mirante na Serra do Mar e quer que várias cadeias de montanhas e a neblina pareçam grandes e empilhadas umas sobre as outras. Qual lente escolher?',
      options: [
        '13mm Ultrawide (0.6x)',
        '69mm Teleobjetiva (3x) para compressão de perspectiva',
        'Câmera frontal (26mm)',
        'Zoom digital 1.5x na ultra-angular',
      ],
      correctIndex: 1,
      explanation:
        'Distâncias focais mais longas como a 69mm comprimem visualmente a distância entre planos, destacando camadas de serras, árvores e nuvens.',
    },
    recommendedPresetId: 'trail-tele-compression',
    recommendedGuide: 'golden-spiral',
  },
  {
    id: 'l14-longa-exposicao-sem-nd',
    moduleId: 'mod-05-trilhas-praias',
    title: 'Longa Exposição em Praias & Cachoeiras (Sem Filtro ND)',
    level: 'avancado',
    durationMin: 8,
    summary:
      'Transforme ondas agitadas e quedas d’água em véus de seda usando apenas o controle manual de ISO 50, o horário certo e apoio criativo.',
    keyConcepts: [
      'Sob sol do meio-dia não dá para expor 0,5s sem filtro ND (estoura o branco). Espere o crepúsculo ou sombra densa de mata fechada.',
      'Trave ISO no mínimo nativo (ISO 50) e ajuste o obturador entre 0,3s e 1,0s para ondas mantendo textura do movimento.',
      'A estabilidade é tudo: use um mini-tripé, apoie o S24 numa pedra firme ou encoste na mochila com temporizador.',
      'Na 13mm sem OIS, apoio rígido é obrigatório — qualquer micro-tremor aparece nas rochas fixas.',
    ],
    s24Tip:
      'No preset “Praia Longa Expo”, o Obtura já reduz o ISO para 50 e prepara 0,5s com EV -0.7. Se o histograma ainda encostar na direita, aguarde mais 10 minutos o sol baixar.',
    practiceExercise:
      'Ao entardecer na praia (ou em uma cachoeira sombreada), apoie o celular firmemente e teste 1/4s, 0.5s e 1.0s para descobrir qual textura de água você prefere.',
    quiz: {
      question:
        'Sem filtro ND físico, qual é o melhor momento do dia para conseguir 0,5s a 1,0s de exposição na praia sem estourar o branco?',
      options: [
        'Meio-dia sob sol a pino',
        'Logo após o pôr do sol ou antes do nascer do sol (crepúsculo) em ISO 50',
        'Às 14h com ISO 1600',
        'Qualquer horário usando 50MP',
      ],
      correctIndex: 1,
      explanation:
        'No crepúsculo a luz ambiente cai drasticamente, permitindo velocidades de 0,5s a 2s em ISO 50 sem saturar o sensor.',
    },
    recommendedPresetId: 'beach-long-exposure',
    recommendedGuide: 'thirds',
  },
  {
    id: 'l15-bracketing-aeb-contraste',
    moduleId: 'mod-05-trilhas-praias',
    title: 'Bracketing AEB ±2EV para Céus & Trilhas de Alto Contraste',
    level: 'avancado',
    durationMin: 7,
    summary:
      'Quando uma trilha sombreada encontra um céu brilhante, um único clique pode não bastar. O Auto Exposure Bracketing captura o melhor dos dois mundos.',
    keyConcepts: [
      'AEB (Auto Exposure Bracketing) dispara uma rajada rápida com 3 ou 5 exposições (ex.: -2 EV, 0 EV, +2 EV).',
      'O quadro escuro salva nuvens e sol; o quadro claro salva folhagens e pedras na sombra profunda.',
      'Ao contrário do HDR automático artificial do celular, você controla depois a fusão natural em RAW DNG.',
      'Segure firme durante a rajada para manter o alinhamento entre os quadros.',
    ],
    s24Tip:
      'Em trilhas fechadas da Mata Atlântica abrindo para um mirante ensolarado, ative `AEB 3 ±2EV` no Obtura em modo `RAW+JPEG` e combine no Darkroom Companion.',
    practiceExercise:
      'Encontre uma cena com céu muito claro e primeiro plano na sombra. Dispare uma sequência `aeb3_2ev` e inspecione o histograma de cada um dos 3 arquivos.',
    quiz: {
      question:
        'Quando vale ativar o Bracketing AEB (±1EV ou ±2EV) em vez de fazer apenas um clique?',
      options: [
        'Quando a cena tem contraste extremo onde nem um único RAW consegue segurar simultaneamente o céu claro e as sombras densas',
        'Quando você está fotografando esportes muito rápidos',
        'Apenas em fotos P&B de estúdio',
        'Quando a bateria está em 2%',
      ],
      correctIndex: 0,
      explanation:
        'Cenas de grande faixa dinâmica (trilha sombreada + céu brilhante ou nascer do sol na praia) se beneficiam de múltiplas exposições para preservar extremos.',
    },
    recommendedPresetId: 'trail-tele-compression',
    recommendedGuide: 'thirds',
  },

  // =========================================================================
  // MÓDULO 6 — RAW DNG, Câmeras Paralelas & Fluxo Homelab
  // =========================================================================
  {
    id: 'l16-raw-dng-12-16bit',
    moduleId: 'mod-06-raw-homelab',
    title: 'Por que Fotografar em RAW DNG 12/16-bit',
    level: 'profissional',
    durationMin: 8,
    summary:
      'O JPEG do smartphone aplica nitidez excessiva, reduz textura de pele e comprime cores em 8-bit. O RAW DNG entrega o negativo real do sensor do S24.',
    keyConcepts: [
      'JPEG guarda 8 bits por canal (256 níveis); RAW DNG 12-bit guarda 4.096 níveis (e 16-bit até 65.536).',
      'Permite mudar o Balanço de Branco em Kelvin depois do clique sem degradar as cores.',
      'Elimina halos de over-sharpening em folhas de árvores, fios elétricos e fachadas de prédios.',
      'O modo `RAW+JPEG` dá preview instantâneo rápido enquanto preserva o negativo `.dng` para o Homelab.',
    ],
    s24Tip:
      'Use o LUT “Flat / DNG Lab” no Visor Pro quando quiser enxergar no preview onde realmente estão as altas luzes e sombras puras do arquivo DNG.',
    practiceExercise:
      'Fotografe uma cena de pôr do sol em `RAW+JPEG`, depois ajuste exposição e Kelvin no arquivo `.dng` versus no `.jpg` e compare a transição suave do céu.',
    quiz: {
      question:
        'Qual é uma vantagem exclusiva do arquivo RAW DNG em relação ao JPEG tradicional?',
      options: [
        'Ocupar menos espaço em disco',
        'Guardar muito mais níveis tonais por canal e permitir ajustar balanço de branco e sombras sem destruir a imagem',
        'Aplicar automaticamente filtro P&B irreversível',
        'Dispensar qualquer cuidado com o foco',
      ],
      correctIndex: 1,
      explanation:
        'O RAW DNG armazena os dados lineares do sensor com alta profundidade de bits, dando margem real para recuperação tonal e cor orgânica.',
    },
    recommendedPresetId: 'architecture-bw',
    recommendedGuide: 'none',
  },
  {
    id: 'l17-cameras-paralelas-dual-cam',
    moduleId: 'mod-06-raw-homelab',
    title: 'Narrativa com Câmeras Paralelas (Dual-Cam Concorrente)',
    level: 'profissional',
    durationMin: 8,
    summary:
      'Usando a Android Camera2 Concurrent API no Galaxy S24, você captura duas perspectivas no mesmo milissegundo — criando dípticos impossíveis de reproduzir depois.',
    keyConcepts: [
      'Contexto + Detalhe: 13mm mostra o ambiente inteiro da trilha ou praça enquanto a 24mm/69mm isola o gesto principal.',
      'Cena + Reação: câmera traseira captura a paisagem ou rua enquanto a frontal registra sua reação no pedal ou viagem.',
      'Pense no par como um díptico editorial: as duas imagens devem se complementar, não repetir a mesma informação.',
      'Fique atento à luz diferente entre a cena à frente e o rosto na câmera frontal.',
    ],
    s24Tip:
      'Ative o modo `DUAL` no seletor de lentes do Obtura. Os dois arquivos são gravados e sincronizados juntos como um par vinculado no Darkroom Companion.',
    practiceExercise:
      'No próximo pedal ou trilha, ative Dual-Cam (24mm + 13mm ou 24mm + Frontal) e conte uma mini-história em 3 dípticos: saída, ápice da luz e pausa para café.',
    quiz: {
      question:
        'Qual é o melhor uso criativo do modo Dual-Cam (câmeras paralelas) em viagens e fotografia de rua?',
      options: [
        'Tirar duas fotos idênticas com a mesma lente',
        'Criar dípticos sincronizados que unem contexto amplo + detalhe fechado (ou cena + reação) no mesmo instante',
        'Aumentar a velocidade do Wi-Fi',
        'Substituir o tripé em longa exposição',
      ],
      correctIndex: 1,
      explanation:
        'A captura simultânea registra o mesmo instante decisivo sob duas narrativas complementares, ideal para diários visuais e fotojornalismo.',
    },
    recommendedPresetId: 'street-snap-day',
    recommendedGuide: 'thirds',
  },
  {
    id: 'l18-fluxo-homelab-revela',
    moduleId: 'mod-06-raw-homelab',
    title: 'Curadoria no Obtura Companion & Redundância Privada',
    level: 'profissional',
    durationMin: 6,
    summary:
      'Fotografar bem também é editar com critério e nunca perder seus arquivos. Feche o ciclo sincronizando automaticamente do S24 para o seu Homelab via Tailscale.',
    keyConcepts: [
      'Captura no S24 → sync automático pela malha Tailscale/Headscale → mesa de luz em tempo real no Obtura Companion.',
      'Faça curadoria impiedosa: de 40 cliques de um pedal, selecione as 3 a 5 imagens que realmente sustentam uma história.',
      'Arquive originais `.dng` no Homelab (`SUITE_DATA_ROOT/obtura`) e envie as selecionadas para Revela Photos ou Google Fotos.',
      'Revise seu EXIF e a Crítica Pós-Clique toda semana para enxergar padrões de evolução no seu olhar.',
    ],
    s24Tip:
      'Pareie o S24 uma única vez pelo QR v2 (ou via SSO do Lobby). Ao chegar em casa no Wi-Fi ou na Tailnet, seus RAWs DNG já aparecem na mesa de luz do computador.',
    practiceExercise:
      'Selecione suas 5 melhores fotos da semana no Obtura Companion, analise o histograma e os presets usados em cada uma e marque as 3 finalistas para o seu acervo.',
    quiz: {
      question:
        'Por que manter um fluxo de curadoria no Homelab + ponte seletiva para Revela/Google Fotos melhora sua fotografia?',
      options: [
        'Porque guarda todos os cliques borrados para sempre sem revisão',
        'Porque protege os negativos RAW DNG com privacidade e treina seu olho crítico ao escolher apenas as fotos mais fortes',
        'Porque apaga os metadados EXIF das imagens',
        'Porque converte RAW em GIF automaticamente',
      ],
      correctIndex: 1,
      explanation:
        'Curadoria disciplinada acelera a evolução do olhar autoral, enquanto o Homelab garante posse e redundância real dos seus arquivos DNG.',
    },
    recommendedPresetId: 'street-snap-day',
    recommendedGuide: 'none',
  },
];

export function getLessonById(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id);
}

export function getModuleById(id: string): CurriculumModule | undefined {
  return CURRICULUM_MODULES.find((mod) => mod.id === id);
}

export function getLessonsForModule(moduleId: string): Lesson[] {
  return LESSONS.filter((lesson) => lesson.moduleId === moduleId);
}

export interface CurriculumProgress {
  completedCount: number;
  totalCount: number;
  percent: number;
  currentLevel: SkillLevel;
  nextLesson: Lesson | null;
}

export function getCurriculumProgress(
  completedLessonIds: readonly string[],
): CurriculumProgress {
  const completedSet = new Set(completedLessonIds);
  const validCompleted = LESSONS.filter((lesson) => completedSet.has(lesson.id));
  const completedCount = validCompleted.length;
  const totalCount = LESSONS.length;
  const percent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  const nextLesson = LESSONS.find((lesson) => !completedSet.has(lesson.id)) ?? null;

  let currentLevel: SkillLevel = 'iniciante';
  if (completedCount >= 15) {
    currentLevel = 'profissional';
  } else if (completedCount >= 10) {
    currentLevel = 'avancado';
  } else if (completedCount >= 5) {
    currentLevel = 'intermediario';
  }

  return {
    completedCount,
    totalCount,
    percent,
    currentLevel,
    nextLesson,
  };
}
