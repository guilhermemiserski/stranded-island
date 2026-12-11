// Regras puras do jogo (sem three.js) — testadas em test/logic.test.js

export const FISH = [
  { id: 'sardine', name: 'Sardinha', g: 'f', where: ['ocean'], weight: 6, strength: 0.3, food: 16 },
  { id: 'snapper', name: 'Pargo', g: 'm', where: ['ocean', 'reef'], weight: 3, strength: 0.55, food: 26 },
  { id: 'grouper', name: 'Garoupa', g: 'f', where: ['reef'], weight: 2, strength: 0.8, food: 40, rare: true },
  { id: 'tilapia', name: 'Tilápia', g: 'f', where: ['fresh'], weight: 5, strength: 0.4, food: 22 },
  { id: 'catfish', name: 'Bagre', g: 'm', where: ['fresh'], weight: 3, strength: 0.65, food: 30, night: true },
  { id: 'tuna', name: 'Atum', g: 'm', where: ['ocean'], weight: 2, strength: 0.95, food: 48, rare: true, skill: 5 }, // skill: nível de Pesca
  { id: 'parrotfish', name: 'Peixe-papagaio', g: 'm', where: ['reef'], weight: 3, strength: 0.5, food: 28 },
  { id: 'barracuda', name: 'Barracuda', g: 'f', where: ['ocean'], weight: 2, strength: 0.85, food: 42, deep: true, bait: true },
  { id: 'mahi', name: 'Dourado', g: 'm', where: ['ocean'], weight: 1, strength: 0.9, food: 46, rare: true, deep: true, bait: true, skill: 3 },
  { id: 'lobster', name: 'Lagosta', g: 'f', where: ['reef', 'ocean'], weight: 0, strength: 0.3, food: 34, trap: true },
];
const KG = { sardine: 0.15, snapper: 1.8, grouper: 9, tilapia: 0.8, catfish: 2.5, tuna: 25, parrotfish: 2, barracuda: 6, mahi: 12, lobster: 0.9 };
// tamanho do peixe: maioria perto da média, alguns troféus
export const rollKg = (id, rng = Math.random) => +(KG[id] * (0.6 + rng() ** 2 * 1.3)).toFixed(2);

export const ITEMS = {
  wood: { name: 'Madeira', icon: '🪵', kind: 'resource', stack: 50 },
  stone: { name: 'Pedra', icon: '🪨', kind: 'resource', stack: 50 },
  fiber: { name: 'Fibra', icon: '🌿', kind: 'resource', stack: 50 },
  berries: { name: 'Frutinhas', icon: '🫐', kind: 'food', stack: 20, food: 8, water: 3 },
  axe: { name: 'Machado de pedra', icon: '🪓', kind: 'tool', tool: 'axe', stack: 1, dur: 40 },
  pickaxe: { name: 'Picareta de pedra', icon: '⛏️', kind: 'tool', tool: 'pickaxe', stack: 1, dur: 40 },
  rod: { name: 'Vara de pesca', icon: '🎣', kind: 'tool', tool: 'rod', stack: 1, dur: 20 },
  campfire: { name: 'Fogueira', icon: '🔥', kind: 'place', stack: 5 },
  shelter: { name: 'Abrigo', icon: '⛺', kind: 'place', stack: 2 },
};
// ---------- frutas / plantação ----------
// level: nível mínimo para plantar; hours: horas de jogo até a colheita; wild: planta silvestre que dá fruta + semente
export const CROPS = {
  berries: { name: 'Frutinhas', icon: '🫐', level: 1, hours: 12, yield: [3, 4], seeds: [1, 2], wild: 'berry' },
  pineapple: { name: 'Abacaxi', icon: '🍍', level: 2, hours: 18, yield: [1, 2], seeds: [1, 2], wild: 'wild_pineapple' },
  banana: { name: 'Banana', icon: '🍌', level: 3, hours: 24, yield: [3, 5], seeds: [1, 2], wild: 'wild_banana' },
  mango: { name: 'Manga', icon: '🥭', level: 4, hours: 30, yield: [2, 4], seeds: [1, 2], wild: 'wild_mango' },
  watermelon: { name: 'Melancia', icon: '🍉', level: 5, hours: 36, yield: [1, 2], seeds: [1, 3], wild: 'wild_watermelon' },
  herb: { name: 'Erva medicinal', icon: '🌿', level: 3, hours: 20, yield: [2, 3], seeds: [1, 2], wild: 'herb' },
};
Object.assign(ITEMS, {
  pineapple: { name: 'Abacaxi', icon: '🍍', kind: 'food', stack: 10, food: 18, water: 10 },
  banana: { name: 'Banana', icon: '🍌', kind: 'food', stack: 20, food: 14, water: 2 },
  mango: { name: 'Manga', icon: '🥭', kind: 'food', stack: 15, food: 16, water: 8 },
  watermelon: { name: 'Melancia', icon: '🍉', kind: 'food', stack: 5, food: 22, water: 35 },
  plot: { name: 'Canteiro', icon: '🟫', kind: 'place', stack: 5 },
  crab_raw: { name: 'Caranguejo cru', icon: '🦀', kind: 'food', stack: 10, raw: true, cooksTo: 'crab_cooked', food: 0 },
  crab_cooked: { name: 'Caranguejo assado', icon: '🦀', kind: 'food', stack: 10, food: 20, water: 2 },
  iron_ore: { name: 'Minério de ferro', icon: '🟤', kind: 'resource', stack: 50 },
  crystal: { name: 'Cristal', icon: '💎', kind: 'resource', stack: 50 },
  mushroom: { name: 'Cogumelo', icon: '🍄', kind: 'food', stack: 20, food: 9, water: 2 },
  // power = quanto de "vida" do recurso cada golpe tira
  iron_axe: { name: 'Machado de ferro', icon: '🪓', kind: 'tool', tool: 'axe', stack: 1, dur: 120, power: 2 },
  iron_pickaxe: { name: 'Picareta de ferro', icon: '⛏️', kind: 'tool', tool: 'pickaxe', stack: 1, dur: 120, power: 2 },
  coconut: { name: 'Coco', icon: '🥥', kind: 'food', stack: 10, food: 6, water: 22 },
  shell: { name: 'Concha', icon: '🐚', kind: 'resource', stack: 50 },
  hammock: { name: 'Rede', icon: '🏝️', kind: 'place', stack: 2 },
  pearl: { name: 'Pérola', icon: '⚪', kind: 'resource', stack: 20 },
  coral: { name: 'Coral', icon: '🪸', kind: 'resource', stack: 30 },
  mask: { name: 'Máscara de mergulho', icon: '🤿', kind: 'gear', stack: 1 },
  egg_raw: { name: 'Ovo de galinha-do-mato', icon: '🥚', kind: 'food', stack: 12, raw: true, cooksTo: 'egg_cooked', food: 0 },
  egg_cooked: { name: 'Ovo assado', icon: '🍳', kind: 'food', stack: 12, food: 14, water: 1 },
  rope: { name: 'Corda', icon: '🪢', kind: 'resource', stack: 30 },
  cloth: { name: 'Pano', icon: '🧵', kind: 'resource', stack: 30 },
  scrap: { name: 'Sucata', icon: '🔩', kind: 'resource', stack: 30 },
  hook: { name: 'Gancho de coleta', icon: '🪝', kind: 'tool', tool: 'hook', stack: 1, dur: 60 },
  paddle: { name: 'Remo', icon: '🛶', kind: 'tool', tool: 'paddle', stack: 1, dur: 120 },
  foundation: { name: 'Fundação de jangada', icon: '🟫', kind: 'raft', stack: 20 },
  sail: { name: 'Vela', icon: '⛵', kind: 'raft', stack: 1 },
  anchor: { name: 'Âncora', icon: '⚓', kind: 'raft', stack: 1 },
  raft_chest: { name: 'Baú da jangada', icon: '🧰', kind: 'raft', stack: 4 },
  bait: { name: 'Isca', icon: '🪱', kind: 'resource', stack: 30 },
  herb: { name: 'Erva medicinal', icon: '🌿', kind: 'resource', stack: 30 },
  medkit: { name: 'Curativo de ervas', icon: '🩹', kind: 'food', stack: 5, food: 0, water: 0, hp: 45 },
  fish_stew: { name: 'Caldeirada', icon: '🍲', kind: 'food', stack: 5, food: 60, water: 25, hp: 10 },
  station_part: { name: 'Peça da estação', icon: '📻', kind: 'resource', stack: 10 },
  purifier: { name: 'Purificador de água', icon: '💧', kind: 'raft', stack: 1 },
  rod2: { name: 'Vara de bambu', icon: '🎣', kind: 'tool', tool: 'rod', stack: 1, dur: 60, tier: 2 },
  fish_trap: { name: 'Armadilha de peixe', icon: '🧺', kind: 'place', stack: 3 },
  bamboo: { name: 'Bambu', icon: '🎋', kind: 'resource', stack: 50 },
  sail2: { name: 'Vela de bambu', icon: '⛵', kind: 'raft', stack: 1 },
  net: { name: 'Rede de coleta', icon: '🕸️', kind: 'raft', stack: 4 },
  // caça e plantio no chão
  meat_raw: { name: 'Carne crua', icon: '🥩', kind: 'food', stack: 10, raw: true, cooksTo: 'meat_cooked', food: 0 },
  meat_cooked: { name: 'Carne assada', icon: '🍖', kind: 'food', stack: 10, food: 26, water: 0 },
  hide: { name: 'Couro', icon: '🟫', kind: 'resource', stack: 30 },
  spear: { name: 'Lança de pedra', icon: '🗡️', kind: 'tool', tool: 'spear', stack: 1, dur: 60 },
  hoe: { name: 'Enxada', icon: '⛏️', kind: 'tool', tool: 'hoe', stack: 1, dur: 80 },
  leather: { name: 'Colete de couro', icon: '🦺', kind: 'gear', stack: 1 },
  // pratos (receitas na fogueira)
  skewer: { name: 'Espetinho tropical', icon: '🍢', kind: 'food', stack: 10, food: 42, water: 10 },
  meat_stew: { name: 'Ensopado de carne', icon: '🍲', kind: 'food', stack: 5, food: 70, water: 25, hp: 15 },
  fruit_salad: { name: 'Salada de frutas', icon: '🥗', kind: 'food', stack: 5, food: 38, water: 18 },
  omelet: { name: 'Omelete de ervas', icon: '🍳', kind: 'food', stack: 5, food: 34, water: 2, hp: 10 },
  coco_fish: { name: 'Peixe no coco', icon: '🥥', kind: 'food', stack: 5, food: 36, water: 20 },
  juice: { name: 'Suco de melancia', icon: '🧃', kind: 'food', stack: 10, food: 6, water: 40 },
  // base (grade de 2 m): piso na célula, paredes/porta/estacas na borda
  floor: { name: 'Piso de madeira', icon: '🟫', kind: 'place', stack: 20 },
  wall: { name: 'Parede de madeira', icon: '🧱', kind: 'place', stack: 20 },
  wall_stone: { name: 'Parede de pedra', icon: '🧱', kind: 'place', stack: 20 },
  doorway: { name: 'Parede com porta', icon: '🚪', kind: 'place', stack: 10 },
  spikes: { name: 'Estacas', icon: '🪵', kind: 'place', stack: 20 },
  torch: { name: 'Tocha de parede', icon: '🔥', kind: 'place', stack: 20 },
});
// texto curto para a dica do inventário
export const DESC = {
  wood: 'Base de quase tudo: ferramentas, fogueiras e o Farol.', stone: 'Ferramentas, fogueira e a base do Farol.', fiber: 'Cordas e amarras. Vem de arbustos e palmeiras.',
  axe: 'Corta árvores e palmeiras.', pickaxe: 'Quebra rochas, minério e cristais.', rod: 'Segure para lançar; solte quando a linha esticar.',
  campfire: 'Assa peixe e caranguejo. Ilumina a noite.', shelter: 'Durma à noite e renasça aqui.', plot: 'Plante sementes de frutas.', hammock: 'Descanse olhando o mar: recupera energia.',
  coconut: 'Mata bem a sede.', shell: 'Achada na areia molhada e nas ostras.', pearl: 'Rara: dentro de ostras no fundo da lagoa e do recife.',
  coral: 'Cresce no fundo do recife. Usado na máscara de mergulho.', mask: 'Na mochila: +60% de fôlego e visão clara debaixo d\'água.',
  iron_ore: 'Veios na caverna. Ferramentas de ferro e o mecanismo do Farol.', crystal: 'Brilha sozinho. Vira a lente do Farol.',
  egg_raw: 'Ninhos na borda da mata. Asse na fogueira.',
  hook: 'Segure LMB para mirar e solte para lançar. Segure de novo para puxar o que fisgou.', paddle: 'Em cima da jangada: LMB rema para onde você olha.',
  foundation: 'A primeira vai na água rasa; as outras encostam nas que já existem.', sail: 'E abre ou recolhe. R aponta a vela para onde você olha. Vento a favor ajuda.',
  anchor: 'E lança ou recolhe. Segura a jangada contra vento e correnteza.',
  bait: 'Gasta uma por lançamento: mordida mais rápida, mais peixes raros e barracuda/dourado no mar fundo.', rod2: 'Linha mais forte (tensão 25% menor) e lançamento mais longo.', herb: 'Cresce na Ilha Selvagem. Base de curativos.', medkit: 'Recupera 45 de vida.', fish_stew: 'Prato forte: mata a fome e a sede.',
  station_part: 'Peças de rádio da estação abandonada. O Farol precisa de 3.', purifier: 'Na jangada: destila água do mar. Enche 1 copo a cada 1h30 (até 3).', fish_trap: 'Coloque na água rasa. Enche sozinha com o tempo; E para recolher.',
  bamboo: 'Só cresce na Ilha das Palmeiras. Leve e resistente.', sail2: 'Vela maior com armação de bambu: 60% mais rápida.', net: 'Presa na borda da jangada: pega sozinha o que flutua perto.', raft_chest: '12 espaços que viajam com a jangada.',
  meat_raw: 'De cervos, veados e lobos. Asse na fogueira.', meat_cooked: 'Sustenta bem. Base de vários pratos.', hide: 'Couro de animal. Vira colete.',
  spear: 'Arma de caça: golpe forte e alcance maior que o machado.', hoe: 'LMB no chão de terra ou grama: ara um quadrado para plantar sementes.',
  leather: 'Na mochila: animais causam 35% menos dano.',
  skewer: 'Carne com abacaxi no espeto.', meat_stew: 'Prato forte: fome, sede e um pouco de vida.', fruit_salad: 'Fresca: fome e sede.', omelet: 'Ovos com erva medicinal: recupera um pouco de vida.',
  coco_fish: 'Tilápia do rio assada no coco.', juice: 'Rende 2 copos. Mata a sede.',
  floor: 'Encaixa numa grade de 2 m. Piso elevado: dá para nivelar a base no morro.', wall: 'Encaixa na borda da grade. Lobos mordem até quebrar (250 de vida). E conserta, X desmonta.',
  wall_stone: 'Bem mais resistente (600 de vida). Conserta com pedra.', doorway: 'E abre e fecha. Fechada segura os bichos como uma parede.',
  spikes: 'Barreira de estacas: quem morde se fere. Ponha do lado de fora das paredes.',
  torch: 'Mire numa parede para pendurar. Ilumina a base à noite.', scrap: 'Metal de naufrágios. Usado na âncora.', rope: 'Corda trançada por outro náufrago. Útil para amarrar troncos.', cloth: 'Lona velha e resistente. Serve de vela.',
};
for (const [k, c] of Object.entries(CROPS)) ITEMS['seed_' + k] = { name: `Semente de ${c.name}`, icon: '🌱', kind: 'seed', stack: 30, crop: k };

for (const f of FISH) {
  const a = f.g === 'f' ? 'a' : 'o';
  ITEMS[f.id + '_raw'] = { name: `${f.name} cru${f.g === 'f' ? 'a' : ''}`, icon: f.id === 'lobster' ? '🦞' : '🐟', kind: 'food', stack: 10, raw: true, cooksTo: f.id + '_cooked', food: 0 };
  ITEMS[f.id + '_cooked'] = { name: `${f.name} assad${a}`, icon: '🍢', kind: 'food', stack: 10, food: f.food, water: 0 };
}

export const RECIPES = [
  { id: 'axe', level: 1, needs: { wood: 2, stone: 2, fiber: 2 } },
  { id: 'rope', level: 1, needs: { fiber: 4 } },
  { id: 'hook', level: 1, needs: { wood: 3, rope: 2, stone: 2 } },
  { id: 'foundation', level: 1, needs: { wood: 6, rope: 2 } },
  { id: 'paddle', level: 1, needs: { wood: 4, rope: 1 } },
  { id: 'raft_chest', level: 1, needs: { wood: 8, rope: 2 } },
  { id: 'sail', level: 2, needs: { wood: 6, cloth: 4, rope: 3 }, skill: { building: 2 } },
  { id: 'anchor', level: 2, needs: { stone: 6, rope: 4, scrap: 2 }, skill: { building: 2 } },
  { id: 'net', level: 2, needs: { bamboo: 6, rope: 4, fiber: 6 }, skill: { building: 2 } },
  { id: 'sail2', level: 3, needs: { bamboo: 8, cloth: 6, rope: 4 }, skill: { building: 3 } },
  { id: 'rod', level: 1, needs: { wood: 3, fiber: 4 } },
  { id: 'medkit', level: 3, needs: { herb: 3, cloth: 1 } },
  { id: 'fish_stew', level: 3, needs: { sardine_cooked: 2, herb: 1, coconut: 1 }, station: 'fire' },
  // cozinha: só perto de uma fogueira (station: 'fire')
  { id: 'skewer', level: 1, needs: { meat_cooked: 1, pineapple: 1 }, station: 'fire' },
  { id: 'juice', level: 1, needs: { watermelon: 1 }, qty: 2, station: 'fire' },
  { id: 'fruit_salad', level: 2, needs: { banana: 1, mango: 1, berries: 3 }, station: 'fire' },
  { id: 'omelet', level: 2, needs: { egg_raw: 2, herb: 1 }, station: 'fire' },
  { id: 'coco_fish', level: 2, needs: { tilapia_cooked: 1, coconut: 1 }, station: 'fire' },
  { id: 'meat_stew', level: 3, needs: { meat_cooked: 2, mushroom: 2, coconut: 1 }, station: 'fire', skill: { cooking: 2 } },
  { id: 'spear', level: 1, needs: { wood: 3, stone: 2, fiber: 2 } },
  { id: 'leather', level: 2, needs: { hide: 4, fiber: 4 } },
  { id: 'purifier', level: 3, needs: { scrap: 4, cloth: 2, stone: 4 }, skill: { building: 3 } },
  { id: 'bait', level: 1, needs: { berries: 1, fiber: 1 }, qty: 3 },
  { id: 'rod2', level: 2, needs: { bamboo: 3, rope: 2, scrap: 1 }, skill: { fishing: 2 } },
  { id: 'fish_trap', level: 2, needs: { bamboo: 4, rope: 3, bait: 2 }, skill: { fishing: 2 } },
  { id: 'campfire', level: 1, needs: { wood: 5, stone: 4 } },
  { id: 'pickaxe', level: 2, needs: { wood: 2, stone: 3, fiber: 2 } },
  { id: 'shelter', level: 2, needs: { wood: 12, fiber: 8 } },
  { id: 'floor', level: 2, needs: { wood: 4 }, qty: 2 },
  { id: 'wall', level: 2, needs: { wood: 5, fiber: 2 } },
  { id: 'doorway', level: 2, needs: { wood: 6, fiber: 2 } },
  { id: 'spikes', level: 2, needs: { wood: 4, stone: 1 } },
  { id: 'torch', level: 2, needs: { wood: 2, fiber: 2 }, qty: 2 },
  { id: 'wall_stone', level: 3, needs: { stone: 8, wood: 2 }, skill: { building: 2 } },
  { id: 'hoe', level: 2, needs: { wood: 3, stone: 2, fiber: 2 } }, // planta-se no chão arado (o Canteiro antigo segue valendo em saves)
  { id: 'hammock', level: 3, needs: { wood: 4, fiber: 10, shell: 2 }, skill: { building: 2 } },
  { id: 'mask', level: 3, needs: { shell: 4, coral: 2, fiber: 4, crystal: 1 }, skill: { swimming: 3 } },
  { id: 'iron_axe', level: 4, needs: { iron_ore: 3, wood: 2, fiber: 2 } },
  { id: 'iron_pickaxe', level: 4, needs: { iron_ore: 4, wood: 2, fiber: 2 } },
];

// Nós de coleta. respawnDays: dias de jogo até reaparecer (regra explícita, persiste no save).
export const NODES = {
  tree: { name: 'Árvore', verb: 'Cortar', tool: 'axe', hits: 4, perHit: {}, final: { wood: 6 }, drops: true, stamina: 6, respawnDays: 2 },
  palm: { name: 'Palmeira', verb: 'Cortar', tool: 'axe', hits: 3, perHit: {}, final: { wood: 3, fiber: 2 }, drops: true, stamina: 6, respawnDays: 2 },
  rock: { name: 'Rocha', verb: 'Quebrar', tool: 'pickaxe', hits: 4, perHit: { stone: 1 }, final: { stone: 2 }, stamina: 7, respawnDays: 3 },
  bush: { name: 'Arbusto de fibra', verb: 'Colher', tool: null, hits: 1, perHit: {}, final: { fiber: 2 }, stamina: 1, respawnDays: 1 },
  berry: { name: 'Arbusto de frutinhas', verb: 'Colher', tool: null, hits: 1, perHit: {}, final: { berries: 3, seed_berries: 1 }, stamina: 1, respawnDays: 1 },
  wild_pineapple: { name: 'Abacaxi silvestre', verb: 'Colher', tool: null, hits: 1, perHit: {}, final: { pineapple: 1, seed_pineapple: 1 }, stamina: 1, respawnDays: 2 },
  wild_banana: { name: 'Bananeira', verb: 'Colher', tool: null, hits: 1, perHit: {}, final: { banana: 3, seed_banana: 1 }, stamina: 1, respawnDays: 2 },
  wild_mango: { name: 'Mangueira', verb: 'Colher', tool: null, hits: 1, perHit: {}, final: { mango: 2, seed_mango: 1 }, stamina: 1, respawnDays: 3 },
  jungle: { name: 'Árvore da mata', verb: 'Cortar', tool: 'axe', hits: 6, perHit: {}, final: { wood: 9 }, drops: true, stamina: 7, respawnDays: 3 },
  bottle: { name: 'Garrafa com mensagem', verb: 'Pegar', tool: null, hits: 1, perHit: {}, final: {}, stamina: 0, respawnDays: 99999 },
  ore_iron: { name: 'Veio de ferro', verb: 'Minerar', tool: 'pickaxe', hits: 5, perHit: { stone: 1 }, final: { iron_ore: 3 }, stamina: 8, respawnDays: 4 },
  crystal: { name: 'Cristal', verb: 'Minerar', tool: 'pickaxe', hits: 3, perHit: {}, final: { crystal: 2 }, stamina: 6, respawnDays: 5 },
  mushroom: { name: 'Cogumelos', verb: 'Colher', tool: null, hits: 1, perHit: {}, final: { mushroom: 2 }, stamina: 1, respawnDays: 1 },
  chest: { name: 'Baú antigo', verb: 'Abrir', tool: null, hits: 1, perHit: {}, final: { seed_mango: 2, seed_watermelon: 2, crystal: 3, iron_ore: 2 }, stamina: 0, respawnDays: 99999 },
  wild_watermelon: { name: 'Melancia silvestre', verb: 'Colher', tool: null, hits: 1, perHit: {}, final: { watermelon: 1, seed_watermelon: 1 }, stamina: 1, respawnDays: 3 },
  stick: { name: 'Graveto', verb: 'Pegar', tool: null, hits: 1, perHit: {}, final: { wood: 1 }, stamina: 0, respawnDays: 3 },
  pebble: { name: 'Pedra solta', verb: 'Pegar', tool: null, hits: 1, perHit: {}, final: { stone: 1 }, stamina: 0, respawnDays: 3 },
  palm_lean: { name: 'Palmeira', verb: 'Cortar', tool: 'axe', hits: 3, perHit: {}, final: { wood: 3, fiber: 2 }, drops: true, stamina: 6, respawnDays: 2 },
  coconut: { name: 'Coco', verb: 'Pegar', tool: null, hits: 1, perHit: {}, final: { coconut: 1 }, stamina: 0, respawnDays: 2 },
  shell: { name: 'Concha', verb: 'Pegar', tool: null, hits: 1, perHit: {}, final: { shell: 1 }, stamina: 0, respawnDays: 2 },
  // fundo do mar (mergulho). chance: item extra sorteado
  oyster: { name: 'Ostra', verb: 'Abrir', tool: null, hits: 1, perHit: {}, final: { shell: 2 }, chance: { pearl: 0.35 }, stamina: 2, respawnDays: 3, skill: 'swimming' },
  coral: { name: 'Coral', verb: 'Quebrar', tool: 'pickaxe', hits: 2, perHit: {}, final: { coral: 2 }, stamina: 4, respawnDays: 4 },
  nest: { name: 'Ninho', verb: 'Pegar ovos', tool: null, hits: 1, perHit: {}, final: { egg_raw: 2 }, chance: { egg_raw: 0.4 }, stamina: 0, respawnDays: 1 },
  // esconderijos: aparecem uma vez e trazem uma página do diário do faroleiro (page = índice em JOURNAL)
  stash_camp: { name: 'Caixote do acampamento', verb: 'Abrir', tool: null, hits: 1, perHit: {}, final: { rope: 4, cloth: 2, seed_banana: 2, fiber: 6 }, stamina: 0, respawnDays: 99999, page: 0 },
  stash_falls: { name: 'Bolsa impermeável', verb: 'Abrir', tool: null, hits: 1, perHit: {}, final: { cloth: 3, pearl: 1, crystal: 1, seed_mango: 1 }, stamina: 0, respawnDays: 99999, page: 1 },
  bamboo: { name: 'Bambu', verb: 'Cortar', tool: 'axe', hits: 2, perHit: {}, final: { bamboo: 4 }, stamina: 4, respawnDays: 2 },
  stash_boat: { name: 'Barco afundado', verb: 'Vasculhar', tool: null, hits: 1, perHit: {}, final: { scrap: 4, cloth: 3, rope: 3, seed_pineapple: 2 }, stamina: 0, respawnDays: 99999, page: 3 },
  sunk_crate: { name: 'Caixote afundado', verb: 'Abrir', tool: null, hits: 1, perHit: {}, final: { scrap: 2, rope: 2, bait: 4 }, chance: { cloth: 0.5 }, stamina: 2, respawnDays: 4, skill: 'swimming' },
  herb: { name: 'Erva medicinal', verb: 'Colher', tool: null, hits: 1, perHit: {}, final: { herb: 2 }, chance: { seed_herb: 0.5 }, stamina: 1, respawnDays: 2 },
  stash_ruins: { name: 'Altar em ruínas', verb: 'Vasculhar', tool: null, hits: 1, perHit: {}, final: { crystal: 2, seed_herb: 2, rope: 2 }, stamina: 0, respawnDays: 99999, page: 4 },
  stash_wreck: { name: 'Naufrágio da laguna', verb: 'Vasculhar', tool: null, hits: 1, perHit: {}, final: { pearl: 2, scrap: 4, cloth: 2 }, stamina: 2, respawnDays: 99999, page: 5, skill: 'swimming' },
  station_crate: { name: 'Armário da estação', verb: 'Abrir', tool: null, hits: 1, perHit: {}, final: { station_part: 1, scrap: 2 }, stamina: 0, respawnDays: 99999 },
  stash_station: { name: 'Mesa do operador', verb: 'Ler', tool: null, hits: 1, perHit: {}, final: { station_part: 1 }, stamina: 0, respawnDays: 99999, page: 6 },
  stash_summit: { name: 'Lata enferrujada', verb: 'Abrir', tool: null, hits: 1, perHit: {}, final: { rope: 2, iron_ore: 2 }, stamina: 0, respawnDays: 99999, page: 2 },
};
// habilidade que ganha XP ao coletar cada tipo (padrão: coleta)
export const nodeSkill = type => NODES[type]?.skill ?? (type.startsWith('wild_') || type === 'berry' ? 'farming' : 'gather');

export const OBJECTIVES = [
  { text: 'Junte gravetos, pedras e fibras na praia', have: { wood: 3, stone: 3, fiber: 2 } },
  { text: 'Fabrique um Machado de pedra', flag: 'craft_axe' },
  { text: 'Derrube uma árvore', flag: 'fell_tree' },
  { text: 'Construa e posicione uma Fogueira', flag: 'place_campfire' },
  { text: 'Fabrique uma Vara de pesca', flag: 'craft_rod' },
  { text: 'Pesque um peixe', flag: 'catch' },
  { text: 'Asse o peixe na fogueira', flag: 'cook' },
  { text: 'Coma o peixe assado', flag: 'eat_cooked' },
  { text: 'Construa um Abrigo na clareira', flag: 'place_shelter' },
  { text: 'Encontre o lago de água doce', flag: 'discover_lake' },
  { text: 'Explore a Serra do Norte', flag: 'discover_ridge' },
  { text: 'Faça uma Enxada, are a terra e plante uma semente', flag: 'plant' },
  { text: 'Colha sua primeira plantação', flag: 'harvest_crop' },
  { text: 'Entre na caverna da Serra do Norte', flag: 'enter_cave' },
  { text: 'Encontre o baú no fundo da caverna', flag: 'cave_chest' },
  { text: 'Visite a Praia do Pôr do Sol', flag: 'discover_sunset' },
  { text: 'Pegue um caranguejo na praia', flag: 'crab' },
  { text: 'Encontre 5 mensagens em garrafas', flag: 'bottles5' },
  { text: 'Encontre a Lagoa Azul, no oeste da ilha', flag: 'discover_lagoon' },
  { text: 'Beba a água de um coco', flag: 'eat_coconut' },
  { text: 'Junte 8 conchas na areia', have: { shell: 8 } },
  { text: 'Descanse na rede da Lagoa Azul', flag: 'hammock' },
  { text: 'Nade até o recife no meio da Lagoa Azul', flag: 'swim_reef' },
  { text: 'Mergulhe e abra uma ostra', flag: 'oyster' },
  { text: 'Fabrique uma Máscara de mergulho (Natação 3)', flag: 'craft_mask' },
  { text: 'Trance uma Corda com fibras', flag: 'craft_rope' },
  { text: 'Fabrique um Gancho e puxe algo do mar', flag: 'hook_catch' },
  { text: 'Monte a primeira fundação de jangada na água', flag: 'raft_built' },
  { text: 'Instale uma vela e navegue 100 m', flag: 'sail_100' },
  { text: 'Lance a âncora em mar aberto', flag: 'anchor_sea' },
  { text: 'Navegue até a Ilha das Palmeiras, a oeste', flag: 'discover_palms' },
  { text: 'Corte bambu na Ilha das Palmeiras', flag: 'cut_bamboo' },
  { text: 'Vasculhe o barco afundado no banco de areia', flag: 'page:3' },
  { text: 'Instale uma Rede de coleta na jangada', flag: 'place_net' },
  { text: 'Faça Iscas e pesque usando uma', flag: 'bait_catch' },
  { text: 'Fabrique uma Vara de bambu', flag: 'craft_rod2' },
  { text: 'Coloque uma Armadilha de peixe na água', flag: 'place_fish_trap' },
  { text: 'Pesque um peixe de mar fundo (mais de 7 m)', flag: 'deep_catch' },
  { text: 'Registre 6 espécies no Diário de peixes', flag: 'species_6' },
  { text: 'Navegue até a Ilha Selvagem, a nordeste', flag: 'discover_wild' },
  { text: 'Colha uma Erva medicinal', flag: 'got_herb' },
  { text: 'Ache o Atol de Coral, a sudeste', flag: 'discover_atoll' },
  { text: 'Mergulhe no naufrágio da laguna', flag: 'page:5' },
  { text: 'Chegue à Ilha Rochosa, a noroeste', flag: 'discover_rocky' },
  { text: 'Encontre a Estação abandonada, ao sul', flag: 'discover_station' },
  { text: 'Leia o registro da estação', flag: 'page:6' },
  { text: 'Encontre o Farol em ruínas no cabo nordeste', flag: 'discover_lighthouse' },
  { text: 'Reconstrua a base do Farol', flag: 'beacon1' },
  { text: 'Instale a escada e o mecanismo de ferro', flag: 'beacon2' },
  { text: 'Monte a lente de cristal e pérolas', flag: 'beacon3' },
  { text: 'Abasteça o Farol', flag: 'beacon4' },
  { text: 'Instale o rádio da estação no Farol e acenda-o à noite', flag: 'rescue' },
];
// capítulos: índice do primeiro objetivo de cada um
export const CHAPTERS = [
  { from: 0, name: 'Náufrago', desc: 'Sobreviva aos primeiros dias na praia.' },
  { from: 8, name: 'Sobrevivente', desc: 'Faça da ilha sua casa.' },
  { from: 13, name: 'Explorador', desc: 'Desvende a serra, a caverna e as praias.' },
  { from: 18, name: 'Lagoa Azul', desc: 'O lado tranquilo da ilha.' },
  { from: 22, name: 'Mar Adentro', desc: 'Aprenda a mergulhar no recife.' },
  { from: 25, name: 'Jangada', desc: 'Puxe o que o mar traz e monte sua jangada.' },
  { from: 30, name: 'Ilha das Palmeiras', desc: 'A primeira travessia.' },
  { from: 34, name: 'Pescador', desc: 'Iscas, varas e o mar fundo.' },
  { from: 39, name: 'Arquipélago', desc: 'Mata, atol, penhascos e a estação.' },
  { from: 46, name: 'O Farol', desc: 'Reconstrua o farol e chame um navio.' },
];
export const chapterOf = i => CHAPTERS.reduce((c, ch, k) => (i >= ch.from ? k : c), 0);

// ---------- Farol: etapas de reconstrução (cada uma pede recursos de outra região da ilha) ----------
export const BEACON = [
  { name: 'Base de pedra e madeira', needs: { wood: 30, stone: 20, fiber: 15 }, skill: { building: 2 } },
  { name: 'Escada e mecanismo de ferro', needs: { iron_ore: 8, wood: 15, fiber: 10 }, skill: { building: 4 } },
  { name: 'Lente de cristal e pérolas', needs: { crystal: 6, pearl: 3, shell: 10 }, skill: { building: 5 } },
  { name: 'Combustível para a chama', needs: { wood: 25, coconut: 6 }, skill: { building: 6 } },
  { name: 'Rádio da estação', needs: { station_part: 3, crystal: 2 }, skill: { building: 6 } },
];
export function repairBeacon(stage, inv, skills) {
  const b = BEACON[stage];
  if (!b) return { ok: false, msg: 'O Farol já está pronto' };
  const miss = skillMissing(b.skill, skills);
  if (miss) return { ok: false, msg: miss };
  if (!inv.has(b.needs)) return { ok: false, msg: 'Faltam materiais' };
  for (const [id, q] of Object.entries(b.needs)) inv.remove(id, q);
  return { ok: true, stage: stage + 1 };
}
// diário do faroleiro: páginas achadas em esconderijos (história do farol e do arquipélago)
export const JOURNAL = [
  { title: 'Diário do faroleiro — pág. 12', text: 'O farol apagou na tempestade de março. Sem lente, nenhum navio vê esta costa. Deixei corda e lona aqui; volto quando o tempo abrir.' },
  { title: 'Diário do faroleiro — pág. 19', text: 'Atrás da cachoeira a pedra é oca. Guardei ali o que achei no recife: pérolas e um cristal da serra. A lente nova precisa dos dois.' },
  { title: 'Diário do faroleiro — pág. 27', text: 'Do pico dá para ver as outras ilhas: uma de palmeiras a oeste, uma de mata escura a nordeste e, longe ao sul, a antena da velha estação.' },
  { title: 'Diário do faroleiro — pág. 31', text: 'Meu bote encalhou no banco da ilha das palmeiras. O bambu daqui faz velas melhores. A estação ao sul ainda manda sinais à noite — alguém continua lá?' },
  { title: 'Diário do faroleiro — pág. 34', text: 'Na ilha da mata escura há um altar velho. As ervas de lá fecharam a ferida da minha perna em dois dias.' },
  { title: 'Diário do faroleiro — pág. 40', text: 'O navio de suprimentos afundou na laguna do atol. Pérolas por todo lado — e nenhum sobrevivente.' },
  { title: 'Registro da estação — último dia', text: 'Rádio desmontado e guardado nos armários. Quem achar: as peças cabem no farol do cabo. Ligue à noite e chame na frequência 7.' },
];

// mensagens das garrafas (uma por garrafa, na ordem em que forem achadas)
export const MESSAGES = [
  'Dia 3: o capitão jura que a ilha não está nos mapas. O mar está calmo demais.',
  'Escondi o baú na caverna da serra. Quem tiver picareta e coragem, que o encontre.',
  'As frutas silvestres dão sementes. Plante perto da clareira, a terra ali é boa.',
  'À noite, os bagres sobem no lago. De dia, só tilápia.',
  'Caranguejos fogem se você correr. Chegue devagar, pela areia.',
  'O pôr do sol na praia oeste é a coisa mais bonita que já vi. Construí uma cabana ali.',
  'O ferro da caverna faz ferramentas que não quebram tão fácil.',
  'Se a linha esticar demais, solte. Peixe grande cansa antes de você.',
  'Vi luz azul dentro da serra. Cristais, acho. Brilham sozinhos.',
  'Se alguém ler isto: não desista. A ilha cuida de quem cuida dela.',
];

export function objectiveDone(o, flags, inv) {
  if (o.have) return Object.entries(o.have).every(([id, q]) => inv.count(id) >= q) || flags.has('gathered');
  return flags.has(o.flag);
}

// ---------- Inventário: 24 slots, 0..5 = hotbar ----------
export const HOTBAR = 6;
export class Inventory {
  constructor(n = 24) { this.slots = Array.from({ length: n }, () => null); }
  order(id) {
    const n = this.slots.length, idx = [...Array(n).keys()];
    // recursos preferem a mochila; ferramentas/comida/construções preferem a hotbar
    return ITEMS[id].kind === 'resource' ? [...idx.slice(HOTBAR), ...idx.slice(0, HOTBAR)] : idx;
  }
  add(id, qty = 1) {
    const def = ITEMS[id];
    let left = qty;
    if (def.stack > 1) for (const s of this.slots) {
      if (s && s.id === id && s.qty < def.stack) { const k = Math.min(def.stack - s.qty, left); s.qty += k; left -= k; if (!left) return 0; }
    }
    for (const i of this.order(id)) {
      if (left <= 0) break;
      if (!this.slots[i]) { const k = Math.min(def.stack, left); this.slots[i] = def.dur ? { id, qty: k, dur: def.dur } : { id, qty: k }; left -= k; }
    }
    return left;
  }
  space(id, qty = 1) {
    const def = ITEMS[id];
    let cap = 0;
    for (const s of this.slots) cap += !s ? def.stack : (s.id === id && def.stack > 1 ? def.stack - s.qty : 0);
    return cap >= qty;
  }
  count(id) { let c = 0; for (const s of this.slots) if (s && s.id === id) c += s.qty; return c; }
  has(needs) { return Object.entries(needs).every(([id, q]) => this.count(id) >= q); }
  remove(id, qty = 1) {
    for (let i = this.slots.length - 1; i >= 0 && qty > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) { const k = Math.min(s.qty, qty); s.qty -= k; qty -= k; if (!s.qty) this.slots[i] = null; }
    }
    return qty === 0;
  }
  removeAt(i, qty = 1) { const s = this.slots[i]; if (!s) return; s.qty -= qty; if (s.qty <= 0) this.slots[i] = null; }
  swap(a, b) { [this.slots[a], this.slots[b]] = [this.slots[b], this.slots[a]]; }
}

export function craft(inv, recipe, level = 99, skills = null) {
  if (level < (recipe.level ?? 1)) return { ok: false, msg: `Requer nível ${recipe.level}` };
  const miss = skills && skillMissing(recipe.skill, skills);
  if (miss) return { ok: false, msg: miss };
  if (!inv.has(recipe.needs)) return { ok: false, msg: 'Faltam materiais' };
  for (const [id, q] of Object.entries(recipe.needs)) inv.remove(id, q);
  if (!inv.space(recipe.id)) { for (const [id, q] of Object.entries(recipe.needs)) inv.add(id, q); return { ok: false, msg: 'Inventário cheio' }; }
  inv.add(recipe.id, recipe.qty ?? 1);
  return { ok: true };
}

// ---------- Coleta ----------
export function canHarvest(def, slot) {
  if (!def.tool) return true;
  return !!(slot && ITEMS[slot.id].tool === def.tool);
}

// now = horas totais de jogo. Retorna {ok, msg?, gained, depleted, broke}
export function hitNode(node, inv, slotIndex, stats, now, { extra = 0, rng = Math.random } = {}) {
  const def = NODES[node.type];
  if (node.dep != null) return { ok: false, msg: 'Esgotado' };
  const slot = inv.slots[slotIndex];
  if (!canHarvest(def, slot)) return { ok: false, msg: `Precisa de ${ITEMS[def.tool].name}` };
  if (stats.stamina < def.stamina) return { ok: false, msg: 'Sem energia — descanse um pouco' };
  stats.stamina -= def.stamina;
  node.hp = (node.hp ?? def.hits) - (def.tool ? ITEMS[slot.id].power ?? 1 : 1);
  const gained = { ...def.perHit };
  let depleted = false;
  let drops = null;
  if (node.hp <= 0) {
    if (def.drops) drops = { ...def.final }; // cai no chão como toras, recolhidas depois
    else for (const [k, v] of Object.entries(def.final)) gained[k] = (gained[k] || 0) + v;
    for (const [k, p] of Object.entries(def.chance ?? {})) if (rng() < p) gained[k] = (gained[k] || 0) + 1;
    node.dep = now; node.hp = null; depleted = true;
  }
  // habilidade de coleta: chance de +1 do recurso principal
  if (extra > 0 && rng() < extra) { const k = Object.keys(drops ?? gained)[0]; if (k) (drops ?? gained)[k] += 1;
  }
  const added = {}, lost = {};
  for (const [id, q] of Object.entries(gained)) {
    const left = inv.add(id, q);
    if (q - left) added[id] = q - left;
    if (left) lost[id] = left;
  }
  let broke = false;
  if (def.tool) { slot.dur -= 1; if (slot.dur <= 0) { inv.slots[slotIndex] = null; broke = true; } }
  return { ok: true, gained: added, lost, depleted, broke, drops };
}

export function refreshNode(node, now) {
  const def = NODES[node.type];
  if (node.dep != null && now - node.dep >= def.respawnDays * 24) { node.dep = null; node.hp = null; return true; }
  return false;
}

// ---------- Sobrevivência ----------
export const newStats = () => ({ hp: 100, food: 85, water: 85, stamina: 100, rest: 0 });

export function tickStats(s, dt, { sprinting = false, exerted = false, buffs = {} } = {}) {
  s.food = Math.max(0, s.food - 0.1 * dt);
  s.water = Math.max(0, s.water - 0.14 * dt * (buffs.fresh ? 0.5 : 1));
  if (sprinting) { s.stamina = Math.max(0, s.stamina - 14 * dt); s.rest = 0; }
  else if (exerted) s.rest = 0;
  else { s.rest += dt; if (s.rest > 0.8) s.stamina = Math.min(100, s.stamina + 11 * dt * (buffs.well_fed ? 1.6 : 1)); }
  if (buffs.regen) s.hp = Math.min(100, s.hp + 0.8 * dt);
  if (s.food <= 0 || s.water <= 0) s.hp = Math.max(0, s.hp - 0.6 * dt);
  else if (s.food > 50 && s.water > 50) s.hp = Math.min(100, s.hp + 0.25 * dt);
}

export function eatSlot(inv, i, stats) {
  const s = inv.slots[i];
  const def = s && ITEMS[s.id];
  if (!def || def.kind !== 'food') return { ok: false };
  if (def.raw) return { ok: false, msg: 'Asse na fogueira antes de comer' };
  stats.food = Math.min(100, stats.food + def.food);
  if (def.hp) stats.hp = Math.min(100, stats.hp + def.hp);
  stats.water = Math.min(100, stats.water + (def.water || 0));
  inv.removeAt(i);
  return { ok: true, id: s.id, buff: def.buff ?? null };
}

export function cookOne(inv) {
  const i = inv.slots.findIndex(s => s && ITEMS[s.id].raw);
  if (i < 0) return null;
  const to = ITEMS[inv.slots[i].id].cooksTo;
  inv.removeAt(i);
  if (inv.add(to, 1)) return null; // não deve acontecer: removemos 1 antes
  return to;
}

// ---------- Pesca ----------
export const FISH_CFG = {
  chargeTime: 1.0, flight: 0.7, biteWindow: 1.5,
  wait: { ocean: [5, 12], reef: [7, 15], fresh: [4, 10] },
  tensionUp: 0.35, tensionDown: 0.75, reelSpeed: 0.24, slackLoss: 0.08, minDepth: 0.6,
};

export const isNight = h => { h %= 24; return h < 5.5 || h >= 19; };
const dawnDusk = h => { h %= 24; return (h >= 5 && h < 8) || (h >= 17 && h < 20); };

export const DEEP = 7; // m
export function pickFish(kind, hours, rng = Math.random, skill = 1, { depth = 0, bait = false } = {}) {
  const pool = FISH.filter(f => !f.trap && f.where.includes(kind) && (!f.night || isNight(hours)) && (f.skill ?? 1) <= skill && (!f.deep || depth >= DEEP) && (!f.bait || bait));
  const w = f => f.weight * (bait && f.rare ? 2.5 : 1);
  let r = rng() * pool.reduce((a, f) => a + w(f), 0);
  for (const f of pool) { r -= w(f); if (r <= 0) return f; }
  return pool[pool.length - 1];
}

export class Fishing {
  constructor(rng = Math.random) { this.rng = rng; this.tensionMul = 1; this.skill = 1; this.reset(); }
  reset() { this.state = 'idle'; this.t = 0; this.power = 0; this.fish = null; this.tension = 0; this.progress = 0; this.spot = null; this.waitTime = 0; }
  get active() { return this.state !== 'idle'; }
  beginCharge() { if (this.state === 'idle') { this.state = 'charging'; this.power = 0; } }
  // spot: {kind, depth, x, z} vindo do mundo, ou null para lance inválido
  release(spot, hours = 12, bonus = 1, bait = false) {
    if (this.state !== 'charging') return null;
    if (!spot || spot.depth < FISH_CFG.minDepth) { this.reset(); return { event: 'invalid' }; }
    const [a, b] = FISH_CFG.wait[spot.kind];
    this.waitTime = (a + (b - a) * this.rng()) * (dawnDusk(hours) ? 0.7 : 1) * bonus;
    if (bait) this.waitTime *= 0.6;
    this.state = 'flying'; this.t = 0; this.spot = spot; this.bait = bait;
    return { event: 'cast' };
  }
  press() {
    if (this.state === 'bite') { this.state = 'reeling'; this.t = 0; this.tension = 0.3; this.progress = 0.25; this.phase = this.rng() * 6; return { event: 'hooked', fish: this.fish }; }
    if (this.state === 'flying' || this.state === 'waiting') { this.reset(); return { event: 'early' }; }
    return null;
  }
  cancel() { const was = this.state; this.reset(); return was !== 'idle' ? { event: 'cancel' } : null; }
  update(dt, holding, hours = 12) {
    const C = FISH_CFG;
    switch (this.state) {
      case 'charging': this.power = Math.min(1, this.power + dt / C.chargeTime); break;
      case 'flying': this.t += dt; if (this.t >= C.flight) { this.state = 'waiting'; this.t = 0; return { event: 'landed' }; } break;
      case 'waiting': this.t += dt; if (this.t >= this.waitTime) { this.state = 'bite'; this.t = 0; this.fish = pickFish(this.spot.kind, hours, this.rng, this.skill, { depth: this.spot.depth, bait: this.bait }); return { event: 'bite', fish: this.fish }; } break;
      case 'bite': this.t += dt; if (this.t >= C.biteWindow) { const fish = this.fish; this.reset(); return { event: 'missed', fish }; } break;
      case 'reeling': {
        this.t += dt;
        const s = this.fish.strength;
        const pull = s * (0.55 + 0.45 * Math.sin(this.t * (2 + s * 3) + this.phase));
        if (holding) { this.tension += (C.tensionUp + pull * 0.6) * this.tensionMul * dt; this.progress += C.reelSpeed * (1 - 0.4 * s) * dt; }
        else { this.tension = Math.max(0, this.tension - C.tensionDown * dt); this.progress -= C.slackLoss * (0.5 + s) * dt; }
        const fish = this.fish;
        if (this.tension >= 1) { this.reset(); return { event: 'snap', fish }; }
        if (this.progress <= 0) { this.reset(); return { event: 'escaped', fish }; }
        if (this.progress >= 1) { this.reset(); return { event: 'caught', fish }; }
      }
    }
    return null;
  }
}

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- nível / XP ----------
export const XP = { hunt: 20, gather: 2, hit: 2, fell: 12, craft: 6, catch: 15, rare: 30, cook: 5, plant: 6, harvest: 14, discover: 25 };
export const xpToNext = level => 40 + level * 40;
export const newProgress = () => ({ level: 1, xp: 0 });
// soma XP e devolve quantos níveis subiu
export function addXp(p, amount) {
  p.xp += amount;
  let ups = 0;
  while (p.xp >= xpToNext(p.level)) { p.xp -= xpToNext(p.level); p.level++; ups++; }
  return ups;
}

// ---------- canteiros ----------
const randInt = ([a, b], rng) => a + Math.floor(rng() * (b - a + 1));
export const growth = (plot, now) => plot.crop ? Math.min(1, (now - plot.at) * (plot.speed ?? 1) / CROPS[plot.crop].hours) : 0;
export function plant(plot, inv, slotIndex, level, now, speed = 1) {
  const s = inv.slots[slotIndex], crop = s && ITEMS[s.id].crop;
  if (!crop) return { ok: false, msg: 'Equipe uma semente' };
  if (plot.crop) return { ok: false, msg: 'Canteiro ocupado' };
  if (level < CROPS[crop].level) return { ok: false, msg: `Requer nível ${CROPS[crop].level} para plantar ${CROPS[crop].name}` };
  inv.removeAt(slotIndex);
  plot.crop = crop; plot.at = now; plot.speed = speed;
  return { ok: true, crop };
}
export function harvestPlot(plot, inv, now, rng = Math.random) {
  if (!plot.crop) return { ok: false, msg: 'Canteiro vazio' };
  if (growth(plot, now) < 1) return { ok: false, msg: 'Ainda crescendo' };
  const c = CROPS[plot.crop], gained = {}, lost = {};
  for (const [id, q] of [[plot.crop, randInt(c.yield, rng)], ['seed_' + plot.crop, randInt(c.seeds, rng)]]) {
    const left = inv.add(id, q);
    if (q - left) gained[id] = q - left;
    if (left) lost[id] = left;
  }
  const crop = plot.crop; plot.crop = null; plot.at = 0;
  return { ok: true, crop, gained, lost };
}

// ---------- habilidades ----------
// perk(lv): texto do bônus no nível lv
export const SKILLS = {
  gather: { name: 'Coleta', icon: '🪓', color: '#c98a4b', perk: lv => `${Math.round(PERK.gatherExtra(lv) * 100)}% de chance de recurso extra` },
  fishing: { name: 'Pesca', icon: '🎣', color: '#4aa8e8', perk: lv => `Tensão ${Math.round((1 - PERK.fishTension(lv)) * 100)}% menor${lv >= 5 ? ' · atum no mar aberto' : ' · atum no nível 5'}` },
  building: { name: 'Construção', icon: '🔨', color: '#e2b872', perk: lv => `Etapas do Farol: nível 2, 4, 5 e 6 · ${lv >= 2 ? 'Rede liberada' : 'Rede no nível 2'}` },
  farming: { name: 'Plantio', icon: '🌱', color: '#8fd14f', perk: lv => `Plantas crescem ${Math.round((PERK.growSpeed(lv) - 1) * 100)}% mais rápido` },
  cooking: { name: 'Culinária', icon: '🍳', color: '#e9733b', perk: lv => `Assa ${Math.round((PERK.cookSpeed(lv) - 1) * 100)}% mais rápido · comida rende ${Math.round((PERK.foodMul(lv) - 1) * 100)}% a mais` },
  hunting: { name: 'Caça', icon: '🗡️', color: '#d0584a', perk: lv => `Golpes ${Math.round((PERK.huntDmg(lv) - 1) * 100)}% mais fortes nos animais` },
  swimming: { name: 'Natação', icon: '🏊', color: '#3fd0c2', perk: lv => `${PERK.breath(lv)} s de fôlego · nado ${Math.round((PERK.swimSpeed(lv) - 1) * 100)}% mais rápido` },
};
export const PERK = {
  gatherExtra: lv => (lv - 1) * 0.06, fishTension: lv => 1 - (lv - 1) * 0.05, growSpeed: lv => 1 + (lv - 1) * 0.06,
  cookSpeed: lv => 1 + (lv - 1) * 0.1, foodMul: lv => 1 + (lv - 1) * 0.03, breath: lv => 15 + (lv - 1) * 3, swimSpeed: lv => 1 + (lv - 1) * 0.05, huntDmg: lv => 1 + (lv - 1) * 0.08,
};
export const SKILL_MAX = 10;
export const SKILL_XP = { hit: 3, gather: 3, fell: 10, catch: 14, rare: 28, craft: 6, place: 12, beacon: 60, plant: 8, harvest: 16, cook: 9, swim: 2, oyster: 10, hunt: 4, kill: 18 };
export const skillXpToNext = lv => 25 + lv * 25;
export const newSkills = () => Object.fromEntries(Object.keys(SKILLS).map(k => [k, { lv: 1, xp: 0 }]));
// soma XP numa habilidade e devolve quantos níveis subiu
export function addSkillXp(skills, id, amount) {
  const s = (skills[id] ??= { lv: 1, xp: 0 });
  if (s.lv >= SKILL_MAX) return 0;
  s.xp += amount;
  let ups = 0;
  while (s.lv < SKILL_MAX && s.xp >= skillXpToNext(s.lv)) { s.xp -= skillXpToNext(s.lv); s.lv++; ups++; }
  if (s.lv >= SKILL_MAX) s.xp = 0;
  return ups;
}
// mensagem do primeiro requisito de habilidade que falta (ou null)
export function skillMissing(req, skills) {
  for (const [id, lv] of Object.entries(req ?? {})) if ((skills[id]?.lv ?? 1) < lv) return `Requer ${SKILLS[id].name} ${lv}`;
  return null;
}

// ---------- clima ----------
// determinístico por dia e período de 6 h: o mesmo jogo/save tem o mesmo tempo
const h01 = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const WEATHER = {
  clear: { name: 'Ensolarado', icon: '☀️', rain: 0, dark: 0 },
  cloudy: { name: 'Nublado', icon: '☁️', rain: 0, dark: 0.45 },
  rain: { name: 'Chuva', icon: '🌧️', rain: 0.7, dark: 0.65 },
  storm: { name: 'Tempestade', icon: '⛈️', rain: 1, dark: 0.85 },
};
export function weatherAt(hours) {
  const day = Math.floor(hours / 24), block = Math.floor((hours % 24) / 6);
  if (day === 0) return 'clear'; // o primeiro dia é sempre limpo: tempo de aprender
  const d = h01(day, 7), b = h01(day * 4 + block, 13);
  if (d < 0.18) return b < 0.45 ? 'storm' : 'rain'; // dia de tempestade
  if (d < 0.42) return b < 0.35 ? 'rain' : 'cloudy';
  return b < 0.08 ? 'rain' : 'clear';
}
// chuva deixa os peixes mais ativos
export const biteMul = w => ({ clear: 1, cloudy: 0.85, rain: 0.7, storm: 0.6 }[w] ?? 1);

// saves anteriores à jangada: os objetivos do Farol andaram 5 posições
// v2: capítulo Jangada (+5 a partir do 25); v3: Ilha das Palmeiras (+4 a partir do 30); v4: Pescador (+5 a partir do 34)
export const OBJ_VERSION = 5;
export function migrateObjIndex(i, ver = 1) {
  if (ver < 2 && i >= 25) i += 5;
  if (ver < 3 && i >= 30) i += 4;
  if (ver < 4 && i >= 34) i += 5;
  if (ver < 5 && i >= 39) i += 7;   // v5: capítulo Arquipélago
  if (ver < 5 && i >= 50) i += 1;   // v5: "Abasteça o Farol" virou objetivo próprio antes do último
  return i;
}

// ---------- destroços flutuantes ----------
// kind = visual; items = o que entra no inventário ao puxar
export const FLOAT_LOOT = [
  { kind: 'plank', w: 34, items: { wood: 2 } },
  { kind: 'leaves', w: 28, items: { fiber: 3 } },
  { kind: 'rope', w: 10, items: { rope: 1 } },
  { kind: 'cloth', w: 9, items: { cloth: 1 } },
  { kind: 'scrap', w: 9, items: { scrap: 1 } },
  { kind: 'barrel', w: 7, items: null },  // barril: sorteia 3 itens
  { kind: 'crate', w: 3, items: null },   // caixote raro
];
const BARREL = [['wood', 2], ['fiber', 3], ['rope', 1], ['cloth', 1], ['scrap', 1], ['coconut', 1], ['seed_berries', 1], ['shell', 2]];
const CRATE = [['iron_ore', 2], ['cloth', 3], ['rope', 3], ['scrap', 3], ['seed_pineapple', 2], ['crystal', 1]];
export function rollFloat(rng = Math.random) {
  let r = rng() * FLOAT_LOOT.reduce((a, f) => a + f.w, 0), f = FLOAT_LOOT[0];
  for (const e of FLOAT_LOOT) { r -= e.w; if (r <= 0) { f = e; break; } }
  if (f.items) return { kind: f.kind, items: { ...f.items } };
  const table = f.kind === 'barrel' ? BARREL : CRATE, items = {};
  for (let k = 0; k < 3; k++) { const [id, q] = table[Math.floor(rng() * table.length)]; items[id] = (items[id] || 0) + q; }
  return { kind: f.kind, items };
}

// ---------- Armadilha de peixe: enche sozinha (1 chance por hora de jogo, até 3) ----------
export const TRAP_CAP = 3;
export function trapTick(trap, hours, kind = 'ocean', rng = Math.random) {
  trap.t ??= hours; trap.catch ??= [];
  let got = 0;
  while (hours - trap.t >= 1) {
    trap.t += 1;
    if (trap.catch.length >= TRAP_CAP || rng() > 0.35) continue;
    const r = rng(), id = r < 0.4 ? 'lobster' : r < 0.75 ? 'sardine' : kind === 'reef' ? 'parrotfish' : kind === 'fresh' ? 'tilapia' : 'snapper';
    trap.catch.push(id); got++;
  }
  return got;
}

// ---------- Diário de peixes ----------
export function recordCatch(log, id, kg) {
  const e = log[id] ??= { n: 0, best: 0 }, first = e.n === 0, record = !first && kg > e.best;
  e.n++; e.best = Math.max(e.best, kg);
  return { first, record };
}

// ---------- Animais e combate ----------
// temper: shy = foge sempre · defend = revida e defende o território · hunt = caça o jogador (raio maior à noite)
// modelos: assets/animals/<id>.glb (Quaternius, CC0); len = comprimento do corpo em metros
export const SPECIES = {
  deer: { name: 'Cervo', hp: 35, walk: 1.0, run: 6.0, dmg: 0, temper: 'shy', r: 0.5, len: 1.5, loot: { meat_raw: 2, hide: 1 } },
  stag: { name: 'Veado-galheiro', hp: 65, walk: 1.0, run: 5.6, dmg: 12, temper: 'defend', aggro: 4, r: 0.6, len: 1.9, loot: { meat_raw: 3, hide: 2 } },
  wolf: { name: 'Lobo', hp: 60, walk: 1.2, run: 6.4, dmg: 12, temper: 'hunt', aggro: 8, aggroNight: 16, r: 0.5, len: 1.5, loot: { meat_raw: 1, hide: 2 } },
};
// dano do golpe do jogador por ferramenta na mão (sem ferramenta = soco)
export const WEAPON_DMG = { spear: 24, axe: 14, pickaxe: 11, hoe: 8, none: 5 };
export const weaponDmg = (item, huntLv = 1, buffs = {}) => Math.round((WEAPON_DMG[item?.tool] ?? WEAPON_DMG.none) * (item?.power ?? 1) ** 0.5 * PERK.huntDmg(huntLv) * (buffs.strong ? 1.25 : 1));
// aplica um golpe; devolve { killed, loot } (loot só na morte, uma vez)
export function hitAnimal(a, dmg) {
  if (a.hp <= 0) return { killed: false, loot: null };
  a.hp = Math.max(0, a.hp - dmg); a.angry = 12;
  return a.hp > 0 ? { killed: false, loot: null } : { killed: true, loot: { ...SPECIES[a.type].loot } };
}
// dano que o jogador recebe (colete de couro na mochila reduz 35%)
export const damageTaken = (dmg, inv, buffs = {}) => Math.round(dmg * (inv.count('leather') ? 0.65 : 1) * (buffs.hardy ? 0.7 : 1));

// ---------- Base: peças na grade ----------
// edge: peça de borda (parede/porta/estacas, 2 m de comprimento); hp: vida (lobos mordem); repair: o que gasta 1 para +60 de vida
export const PIECES = {
  floor: { edge: false, hp: null },
  wall: { edge: true, hp: 250, repair: 'wood' },
  wall_stone: { edge: true, hp: 600, repair: 'stone' },
  doorway: { edge: true, hp: 200, repair: 'wood' },
  spikes: { edge: true, hp: 120, repair: 'wood', thorns: 8 },
};
export const GRID = 2;
// encaixa (x, z) na grade: célula (piso) ou borda mais próxima (rot 0 = ao longo de x, PI/2 = ao longo de z)
export function snapPiece(type, x, z) {
  const c = v => Math.round(v / GRID) * GRID + 0, e = v => Math.round((v - GRID / 2) / GRID) * GRID + GRID / 2; // + 0: sem -0
  if (!PIECES[type]?.edge) return { x: c(x), z: c(z), rot: 0 };
  const a = { x: c(x), z: e(z), rot: 0 }, b = { x: e(x), z: c(z), rot: Math.PI / 2 };
  return Math.abs(z - a.z) <= Math.abs(x - b.x) ? a : b;
}
// segmento de uma peça de borda: [x1, z1, x2, z2]
export function pieceSeg(s) {
  const h = GRID / 2, ax = Math.round(Math.cos(s.rot)) * h, az = -Math.round(Math.sin(s.rot)) * h;
  return [s.x - ax, s.z - az, s.x + ax, s.z + az];
}
// distância de (x, z) ao segmento
export function segDist([x1, z1, x2, z2], x, z) {
  const dx = x2 - x1, dz = z2 - z1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - x1 - dx * t, z - z1 - dz * t);
}
// peça que bloqueia um corpo de raio r em (x, z): paredes, estacas, porta fechada (aberta: só os batentes)
export function blockingPiece(structs, x, z, r) {
  for (const s of structs) {
    if (!PIECES[s.type]?.edge || Math.abs(s.x - x) > 2.5 || Math.abs(s.z - z) > 2.5) continue;
    const seg = pieceSeg(s);
    if (s.type === 'doorway' && s.open) { if (Math.hypot(x - seg[0], z - seg[1]) < r + 0.2 || Math.hypot(x - seg[2], z - seg[3]) < r + 0.2) return s; continue; }
    if (segDist(seg, x, z) < r + 0.12) return s;
  }
  return null;
}
// altura do piso em (x, z), ou null
export function floorTop(structs, x, z) {
  let y = null;
  for (const s of structs) if (s.type === 'floor' && Math.abs(s.x - x) <= GRID / 2 && Math.abs(s.z - z) <= GRID / 2) y = Math.max(y ?? -1e9, s.y);
  return y;
}

// ---------- Buffs de comida ----------
// pratos (e algumas frutas) deixam um efeito por um tempo; id -> [buff, segundos]. Efeitos aplicados no main (velocidade, fôlego) e aqui (tickStats, dano)
export const BUFFS = {
  well_fed: { name: 'Bem alimentado', icon: '🍖', desc: 'energia volta 60% mais rápido' },
  strong: { name: 'Força', icon: '💪', desc: 'golpes 25% mais fortes' },
  hardy: { name: 'Resistente', icon: '🛡️', desc: 'recebe 30% menos dano' },
  diver: { name: 'Fôlego', icon: '🫧', desc: '50% mais fôlego debaixo da água' },
  swift: { name: 'Ligeiro', icon: '💨', desc: 'anda e nada 15% mais rápido' },
  regen: { name: 'Regeneração', icon: '💚', desc: 'recupera vida aos poucos' },
  fresh: { name: 'Refrescado', icon: '💧', desc: 'a sede aumenta pela metade' },
};
const FOOD_BUFF = { meat_cooked: ['well_fed', 120], skewer: ['strong', 240], meat_stew: ['hardy', 300], fish_stew: ['diver', 300], coco_fish: ['diver', 240], fruit_salad: ['swift', 240],
  omelet: ['regen', 180], juice: ['fresh', 300], coconut: ['fresh', 90], watermelon: ['fresh', 120], mango: ['swift', 60], banana: ['well_fed', 60], pineapple: ['regen', 45],
  crab_cooked: ['hardy', 60], egg_cooked: ['regen', 45], medkit: ['regen', 60] };
for (const f of FISH) FOOD_BUFF[f.id + '_cooked'] ??= ['well_fed', 60];
for (const [id, b] of Object.entries(FOOD_BUFF)) if (ITEMS[id]) { ITEMS[id].buff = b; DESC[id] = `${DESC[id] ?? ''} Efeito: ${BUFFS[b[0]].name} por ${Math.round(b[1] / 60 * 10) / 10} min (${BUFFS[b[0]].desc}).`.trim(); }
// soma o buff (renova se já tiver: fica o maior tempo)
export function addBuff(buffs, [id, sec]) { buffs[id] = Math.max(buffs[id] ?? 0, sec); }
export function tickBuffs(buffs, dt) { for (const k in buffs) if ((buffs[k] -= dt) <= 0) delete buffs[k]; }

// ---------- Receitas por descoberta ----------
// a receita aparece quando você já teve na mochila algum item que ela pede
export const recipeKnown = (r, known) => Object.keys(r.needs).some(id => known.has(id));
// receitas que passam a aparecer ao descobrir `id`
export const revealedBy = (id, known) => RECIPES.filter(r => r.needs[id] && !Object.keys(r.needs).some(n => n !== id && known.has(n)));
