// Dez cenários de fantasia cotidiana e lazer; cada um ocupa dez waves.
export const SCENARIOS = [
  {
    id: 'sunny_village', name: 'Vila do Sol', concept: 'Ruas charmosas, fachadas claras e vasos de flores sob luz dourada.',
    palette: { floorA: '#f6e7c8', floorB: '#ecd8b5', grout: '#cba97d', wall: '#805b4b', wood: '#bd845d', accent: '#f2a85c', dark: '#4a3540' },
    obstacleKinds: ['desk', 'counter', 'cabinet', 'printer'], props: ['lamp', 'plant', 'paperStack', 'trash', 'noticeboard', 'chair'],
  },
  {
    id: 'lantern_garden', name: 'Jardim das Lanternas', concept: 'Canteiros floridos e lanternas coloridas em um jardim iluminado.',
    palette: { floorA: '#dff1dc', floorB: '#cbe5ca', grout: '#a8c9aa', wall: '#55765f', wood: '#b8845d', accent: '#f0b35b', dark: '#304c48' },
    obstacleKinds: ['reception', 'clinicBed', 'medicalCabinet', 'partition'], props: ['crossSign', 'sanitiser', 'clinicPoster', 'plant', 'trash', 'light'],
  },
  {
    id: 'flower_square', name: 'Praça das Flores', concept: 'Fonte tranquila, bancos de madeira e canteiros em tons pastel.',
    palette: { floorA: '#f3ddc7', floorB: '#e8c9bd', grout: '#c79d98', wall: '#765c68', wood: '#b47c62', accent: '#e88988', dark: '#493b50' },
    obstacleKinds: ['counter', 'hallColumn', 'desk', 'cabinet'], props: ['flag', 'plant', 'clock', 'noticeboard', 'light', 'seal'],
  },
  {
    id: 'corner_cafe', name: 'Café da Esquina', concept: 'Mesinhas, balcões e placas de café em uma rua acolhedora.',
    palette: { floorA: '#f1e4cf', floorB: '#e5d3b8', grout: '#c4ae8d', wall: '#80634c', wood: '#bd8e60', accent: '#d77d58', dark: '#4a3a35' },
    obstacleKinds: ['studentDesk', 'bookcase', 'teacherDesk', 'counter'], props: ['chalkboard', 'mural', 'clock', 'plant', 'bookStack', 'light'],
  },
  {
    id: 'enchanted_woods', name: 'Bosque Encantado', concept: 'Trilhas verdes, árvores antigas e pequenos pontos de luz entre as folhas.',
    palette: { floorA: '#cfe7c2', floorB: '#b9d8b0', grout: '#91b68d', wall: '#486856', wood: '#986b4f', accent: '#83c77b', dark: '#2f493c' },
    obstacleKinds: ['planter', 'treeBase', 'fountain', 'kiosk'], props: ['bench', 'trash', 'lampPost', 'sign', 'flowerBed', 'banner'],
  },
  {
    id: 'sunset_fair', name: 'Feira do Pôr do Sol', concept: 'Barracas coloridas, caixas de madeira e luzes quentes de fim de tarde.',
    palette: { floorA: '#f2cda9', floorB: '#e5b68f', grout: '#c58d70', wall: '#81535a', wood: '#b4774e', accent: '#ed955c', dark: '#4e3545' },
    obstacleKinds: ['shelf', 'workbench', 'locker', 'crateStack'], props: ['pallet', 'sectorSign', 'fireExtinguisher', 'inventory', 'industrialLight', 'cart'],
  },
  {
    id: 'quiet_beach', name: 'Praia Tranquila', concept: 'Calçadão claro, quiosques e brisa de mar em uma tarde azul.',
    palette: { floorA: '#dff2ee', floorB: '#c6e5e6', grout: '#9fc9ce', wall: '#4c7782', wood: '#c49365', accent: '#6fc5c2', dark: '#2e4f5b' },
    obstacleKinds: ['serviceCounter', 'serviceDesk', 'fileCabinet', 'pillar'], props: ['serviceSign', 'clock', 'noticeboard', 'plant', 'formStack', 'queueMark'],
  },
  {
    id: 'golden_lookout', name: 'Mirante Dourado', concept: 'Terraços altos, guarda-sóis e uma vista banhada por luz dourada.',
    palette: { floorA: '#f4e1b2', floorB: '#e7cb91', grout: '#c4a766', wall: '#6d6571', wood: '#b48759', accent: '#f0b94d', dark: '#423c50' },
    obstacleKinds: ['workbench', 'projectIsland', 'toolCabinet', 'pillar'], props: ['roadMap', 'worksBoard', 'cone', 'plant', 'industrialLight', 'projectStack'],
  },
  {
    id: 'starlit_garden', name: 'Jardim das Estrelas', concept: 'Alamedas azuladas, bancos floridos e pontos de luz sob o céu noturno.',
    palette: { floorA: '#cbd8e8', floorB: '#b8c9df', grout: '#94a9c3', wall: '#4c5a78', wood: '#896b62', accent: '#b39be8', dark: '#2b3555' },
    obstacleKinds: ['archiveDesk', 'fileCabinet', 'archiveShelf', 'counter'], props: ['archiveBox', 'sectorSign', 'plant', 'calendar', 'light', 'paperStack'],
  },
  {
    id: 'cozy_rooftop', name: 'Rooftop Aconchegante', concept: 'Terraço com tapetes, luzinhas, vasos e cantos confortáveis para descansar.',
    palette: { floorA: '#d8c9c5', floorB: '#c5b5b8', grout: '#a3929c', wall: '#594e62', wood: '#9e765f', accent: '#e5a46d', dark: '#342e45' },
    obstacleKinds: ['councilTable', 'podium', 'cabinet', 'column'], props: ['flag', 'emblem', 'clock', 'plant', 'carpet', 'lamp'],
  },
];

export function scenarioForWave(wave) {
  const index = Math.min(SCENARIOS.length - 1, Math.max(0, Math.floor((Math.max(1, Number(wave) || 1) - 1) / 10)));
  return SCENARIOS[index];
}
