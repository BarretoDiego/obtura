/**
 * Obtura — Missões Práticas de Campo (São Paulo Rua/Bike + Trilhas, Praias & Viagens).
 *
 * 8 missões prontas para ir a campo, cada uma com briefing autoral, checklist executável,
 * segredo de pro e preset 1-toque que carrega direto no Visor Pro.
 */

import type { CompositionGuide, ManualCameraSettings } from '../camera/presets.ts';

export type MissionCategory =
  | 'street'
  | 'night'
  | 'architecture'
  | 'trail'
  | 'beach'
  | 'travel';

export type MissionDifficulty = 'iniciante' | 'intermediario' | 'avancado';

export interface FieldMission {
  id: string;
  title: string;
  location: string;
  category: MissionCategory;
  tags: MissionCategory[];
  difficulty: MissionDifficulty;
  timeOfDay: string;
  bikeFriendly: boolean;
  brief: string;
  checklist: string[];
  proSecret: string;
  recommendedGuide: CompositionGuide;
  sceneId: string;
  cameraPreset: Partial<ManualCameraSettings>;
}

export const FIELD_MISSIONS: FieldMission[] = [
  {
    id: 'sp-paulista-neon',
    title: 'Noite na Paulista — Neon & Chuva',
    location: 'Av. Paulista · Consolação → Paraíso, São Paulo',
    category: 'night',
    tags: ['night', 'street'],
    difficulty: 'intermediario',
    timeOfDay: '19h00 – 22h30 (ideal pós-chuva ou garoa)',
    bikeFriendly: true,
    brief:
      'Capture o pulsar cinematográfico da Paulista à noite usando reflexos no asfalto molhado, letreiros luminosos e silhuetas de pedestres sem lavar as sombras.',
    checklist: [
      'Abaixe o celular próximo ao asfalto ou poça para espelhar letreiros e faróis.',
      'Trave o EV em -0.7 para manter placas legíveis e pretos profundos.',
      'Use o LUT SP Neon 800T com Kelvin em 3500K para contraste ciano × âmbar.',
      'Espere uma silhueta cruzar exatamente na frente de um ponto de luz quente.',
    ],
    proSecret:
      'Encoste os cotovelos nas costelas ou apoie o S24 na mureta do metrô para segurar 1/60s nítido em ISO 800; se chover fino, mire contra os faróis dos ônibus para revelar os pingos iluminados.',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'paulista-neon',
    cameraPreset: {
      lensId: 'wide',
      dualCamEnabled: false,
      iso: 800,
      shutterSpeedSec: 1 / 60,
      evCompensation: -0.7,
      focusDistanceMeters: 'auto',
      whiteBalanceKelvin: 3500,
      whiteBalanceTint: -4,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'sp-neon-night',
      aspectRatio: '16:9',
    },
  },
  {
    id: 'sp-minhocao-bike',
    title: 'Pedal no Minhocão — Panning & Velocidade',
    location: 'Elevado João Goulart (Minhocão), São Paulo',
    category: 'street',
    tags: ['street'],
    difficulty: 'intermediario',
    timeOfDay: '16h30 – 18h15 (fim de semana ou noite fechada)',
    bikeFriendly: true,
    brief:
      'Transforme o fluxo de bikes, skates e corredores no Minhocão em cenas cheias de energia cinética sob a luz dourada rasante entre os edifícios.',
    checklist: [
      'Escolha um trecho com fachadas coloridas ou grafites no fundo para criar riscas vivas.',
      'Pré-foque em 3,0 metros na faixa onde os ciclistas passam.',
      'Ajuste o obturador para 1/30s e acompanhe o ciclista girando o tronco suavemente.',
      'Continue o movimento por meio segundo depois do clique (follow-through).',
    ],
    proSecret:
      'Não desanime se só 2 em cada 10 cliques ficarem cravados — panning é ritmo muscular! Mire na roda dianteira ou no ombro do ciclista usando a linha central da grade.',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
    cameraPreset: {
      lensId: 'wide',
      dualCamEnabled: false,
      iso: 100,
      shutterSpeedSec: 1 / 30,
      evCompensation: -0.3,
      focusDistanceMeters: 3.0,
      whiteBalanceKelvin: 4800,
      whiteBalanceTint: 0,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'portra-warm',
      aspectRatio: '16:9',
    },
  },
  {
    id: 'sp-centro-concreto',
    title: 'Centro Histórico — Sombras & Concreto P&B',
    location: 'Viaduto do Chá · Vale do Anhangabaú · Galeria do Rock',
    category: 'architecture',
    tags: ['architecture', 'street'],
    difficulty: 'iniciante',
    timeOfDay: '11h00 – 15h00 (sol duro e sombras gráficas)',
    bikeFriendly: true,
    brief:
      'Abrace o sol forte que todo mundo evita e use os paredões de concreto e viadutos do Centro para esculpir composições geométricas em preto e branco de alto contraste.',
    checklist: [
      'Ative o LUT Concreto P&B para enxergar o mundo em luz, sombra e forma pura.',
      'Subexponha para -1.0 EV até que as áreas de sombra virem preto sólido.',
      'Alinhe diagonais de escadas, pilares ou viadutos com a grade de Simetria Dinâmica.',
      'Inclua uma figura humana pequena em um facho de sol para dar escala monumental.',
    ],
    proSecret:
      'Ative o modo 50MP no S24 quando houver sol pleno em ISO 50: a textura do concreto paulistano e as linhas dos edifícios ficam dignas de impressão grande.',
    recommendedGuide: 'dynamic-symmetry',
    sceneId: 'centro-shadows',
    cameraPreset: {
      lensId: 'wide',
      dualCamEnabled: false,
      iso: 50,
      shutterSpeedSec: 1 / 1000,
      evCompensation: -1.0,
      focusDistanceMeters: 'auto',
      whiteBalanceKelvin: 5600,
      whiteBalanceTint: 0,
      captureFormat: 'raw+jpeg',
      resolutionMode: '50mp',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'concreto-bw',
      aspectRatio: '4:3',
    },
  },
  {
    id: 'sp-snap-bike',
    title: 'Bike Snap Focus — Olho Rápido (2.5m)',
    location: 'Ciclovias Faria Lima · Paulista · Vila Madalena',
    category: 'street',
    tags: ['street'],
    difficulty: 'iniciante',
    timeOfDay: '08h00 – 17h30 (luz do dia)',
    bikeFriendly: true,
    brief:
      'Treine o saque rápido estilo Ricoh GR durante o pedal: pare com segurança, saque o S24 com uma mão e clique sem nunca tocar na tela para focar.',
    checklist: [
      'Trave o foco manual em 2,5m na 24mm (zona nítida ~1,2m → ∞).',
      'Mantenha o obturador em 1/500s para congelar gestos e movimentos espontâneos.',
      'Observe gestos, sombras e encontros inesperados a cerca de 3 passos de distância.',
      'Faça ao menos 6 cliques espontâneos sem revisar a tela entre eles — só olhe no café.',
    ],
    proSecret:
      'Regra de ouro de segurança no pedal: só fotografe com a bike parada no recuo ou semáforo. Com Snap Focus pronto, você precisa de menos de 2 segundos para clicar antes do farol abrir.',
    recommendedGuide: 'thirds',
    sceneId: 'minhocao-sunset',
    cameraPreset: {
      lensId: 'wide',
      dualCamEnabled: false,
      iso: 'auto',
      shutterSpeedSec: 1 / 500,
      evCompensation: -0.3,
      focusDistanceMeters: 2.5,
      whiteBalanceKelvin: 5400,
      whiteBalanceTint: 0,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'portra-warm',
      aspectRatio: '3:2',
    },
  },
  {
    id: 'sp-liberdade-azul',
    title: 'Liberdade na Hora Azul — Cores Complementares',
    location: 'Bairro da Liberdade · Rua Galvão Bueno, São Paulo',
    category: 'night',
    tags: ['night', 'street'],
    difficulty: 'intermediario',
    timeOfDay: '17h45 – 18h35 (25 minutos após o pôr do sol)',
    bikeFriendly: true,
    brief:
      'Aproveite a janela mágica da Hora Azul para equilibrar o céu cobalto com as lanternas suzurantô vermelhas e amarelas da Liberdade em pura harmonia complementar.',
    checklist: [
      'Chegue 15 minutos antes do pôr do sol para escolher o ponto com lanternas + céu visível.',
      'Trave Kelvin em 3800K com LUT Hora Azul SP para aprofundar o azul do crepúsculo.',
      'Equilibre o obturador perto de 1/60s e ISO 400–800 para manter textura nas lanternas.',
      'Enquadre o arco torii ou fileira de lanternas levando o olhar em direção ao centro da rua.',
    ],
    proSecret:
      'A Hora Azul dura menos de 25 minutos e muda a cada 3 minutos. Faça uma sequência progressiva do início ao fim da janela e descubra o minuto exato em que o céu e as lanternas brilham na mesma intensidade.',
    recommendedGuide: 'golden-spiral',
    sceneId: 'paulista-neon',
    cameraPreset: {
      lensId: 'wide',
      dualCamEnabled: false,
      iso: 640,
      shutterSpeedSec: 1 / 60,
      evCompensation: -0.5,
      focusDistanceMeters: 'auto',
      whiteBalanceKelvin: 3800,
      whiteBalanceTint: -2,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'blue-hour-cinema',
      aspectRatio: '3:2',
    },
  },
  {
    id: 'outdoor-trilha-tele',
    title: 'Trilha & Mirante — Compressão 69mm (3x)',
    location: 'Serra do Mar · Pico do Jaraguá · Mantiqueira',
    category: 'trail',
    tags: ['trail', 'travel'],
    difficulty: 'intermediario',
    timeOfDay: '06h30 – 09h30 ou 15h30 – 17h30 (luz lateral + neblina)',
    bikeFriendly: false,
    brief:
      'Saia do clichê da foto aberta no mirante: use a teleobjetiva óptica 69mm do S24 para empilhar cristas da Serra, copas da Mata Atlântica e bancos de névoa.',
    checklist: [
      'Mude direto para a lente 3x (69mm) e busque pelo menos 3 planos de montanhas/árvores.',
      'Ative AEB ±1EV para garantir detalhe tanto nas nuvens claras quanto na mata fechada.',
      'Mantenha o obturador em 1/250s ou mais rápido para compensar o vento no mirante.',
      'Posicione a crista principal ou o ponto de luz seguindo a Espiral Áurea.',
    ],
    proSecret:
      'A neblina da manhã cria degradê natural entre os morros (perspectiva atmosférica). Com a 69mm + LUT Trilha & Mar, até uma serra modesta vira pintura japonesa em camadas.',
    recommendedGuide: 'golden-spiral',
    sceneId: 'serra-trilha',
    cameraPreset: {
      lensId: 'tele3x',
      dualCamEnabled: false,
      iso: 100,
      shutterSpeedSec: 1 / 250,
      evCompensation: -0.3,
      focusDistanceMeters: 'auto',
      whiteBalanceKelvin: 6000,
      whiteBalanceTint: 2,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'aeb3_1ev',
      oisEnabled: true,
      lutId: 'velvia-trilha',
      aspectRatio: '3:2',
    },
  },
  {
    id: 'outdoor-praia-longa',
    title: 'Praia ao Entardecer — Mar Sedoso',
    location: 'Litoral Norte SP · Ubatuba · São Sebastião · Ilhabela',
    category: 'beach',
    tags: ['beach', 'travel'],
    difficulty: 'avancado',
    timeOfDay: '17h40 – 18h30 (crepúsculo pós-pôr do sol)',
    bikeFriendly: false,
    brief:
      'Crie uma paisagem panorâmica contemplativa transformando o recuo das ondas ao redor das pedras em um véu sedoso, sem precisar carregar filtros ND.',
    checklist: [
      'Encontre uma pedra ou costão firme para apoiar o S24 (ou use um mini-tripé).',
      'Trave ISO 50 e obturador em 0.5s na lente 13mm ultra-angular com formato 65:24.',
      'Nivele rigorosamente o horizonte do oceano (erro abaixo de 1° no indicador do Visor).',
      'Dispare no momento exato em que a onda recua, criando linhas brancas de espuma sobre as pedras.',
    ],
    proSecret:
      'O melhor desenho da água não acontece quando a onda quebra, mas sim 1 segundo depois, quando a espuma escorre de volta para o mar desenhando linhas guias em direção ao horizonte.',
    recommendedGuide: 'thirds',
    sceneId: 'praia-entardecer',
    cameraPreset: {
      lensId: 'ultrawide',
      dualCamEnabled: false,
      iso: 50,
      shutterSpeedSec: 0.5,
      evCompensation: -0.7,
      focusDistanceMeters: 4.0,
      whiteBalanceKelvin: 4500,
      whiteBalanceTint: 0,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: false,
      lutId: 'velvia-trilha',
      aspectRatio: '65:24',
    },
  },
  {
    id: 'outdoor-dual-diario',
    title: 'Diário de Viagem Dual-Cam — Plano & Detalhe',
    location: 'Estrada · Trilha · Parada de Café · Litoral',
    category: 'travel',
    tags: ['travel', 'trail', 'street'],
    difficulty: 'avancado',
    timeOfDay: 'Qualquer horário de luz boa',
    bikeFriendly: true,
    brief:
      'Conte a história completa da sua viagem ou pedal em um único clique usando câmeras paralelas: o cenário aberto na secundária e o detalhe humano na principal.',
    checklist: [
      'Ative Dual-Cam com Principal 24mm + Ultra-Angular 13mm (ou Frontal para cena + reação).',
      'Componha pensando no díptico: a 13mm mostra onde você está, a 24mm foca no objeto/gesto.',
      'Capture 3 momentos da jornada: partida, paisagem marcante e pausa de descanso.',
      'Revise os pares sincronizados lado a lado no Obtura Companion.',
    ],
    proSecret:
      'Ao combinar 24mm + 13mm, chegue bem perto de um detalhe (guia da trilha, roda da bike, xícara de café) para a 24mm preencher o quadro enquanto a 13mm revela toda a paisagem atrás.',
    recommendedGuide: 'thirds',
    sceneId: 'serra-trilha',
    cameraPreset: {
      lensId: 'wide',
      dualCamEnabled: true,
      secondaryLensId: 'ultrawide',
      iso: 'auto',
      shutterSpeedSec: 1 / 250,
      evCompensation: -0.3,
      focusDistanceMeters: 'auto',
      whiteBalanceKelvin: 5400,
      whiteBalanceTint: 0,
      captureFormat: 'raw+jpeg',
      resolutionMode: 'standard',
      bracketingMode: 'off',
      oisEnabled: true,
      lutId: 'portra-warm',
      aspectRatio: '4:3',
    },
  },
];

export function getMissionById(id: string): FieldMission | undefined {
  return FIELD_MISSIONS.find((mission) => mission.id === id);
}

export interface MissionFilterOptions {
  category?: MissionCategory | 'all';
  difficulty?: MissionDifficulty | 'all';
  bikeFriendlyOnly?: boolean;
}

export function filterMissions(options: MissionFilterOptions = {}): FieldMission[] {
  return FIELD_MISSIONS.filter((mission) => {
    if (
      options.category &&
      options.category !== 'all' &&
      mission.category !== options.category &&
      !mission.tags.includes(options.category)
    ) {
      return false;
    }
    if (
      options.difficulty &&
      options.difficulty !== 'all' &&
      mission.difficulty !== options.difficulty
    ) {
      return false;
    }
    if (options.bikeFriendlyOnly && !mission.bikeFriendly) {
      return false;
    }
    return true;
  });
}
