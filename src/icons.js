// Ícones dos itens: silhuetas do game-icons.net (CC BY 3.0, créditos em assets/icons/CREDITS.md), todas no mesmo traço,
// coloridas com a paleta do jogo por CSS (mask). Antes eram emoji: cada sistema desenha de um jeito e vários itens se repetiam.
// id -> [arquivo em assets/icons, cor]; variantes (cozido, ferro, semente) mudam a cor e ganham um selo.
const C = { wood: '#c08a55', stone: '#a9a9a2', plant: '#7cc251', food: '#e6b441', red: '#d0584a', fish: '#7cc7d6', cooked: '#d9894a', iron: '#9fb3c8', cloth: '#eeeae2', water: '#6fc3e0', gold: '#e6cf98', purple: '#b58ad6' };
const FISH = { sardine: '#a9c4d6', snapper: '#e07a6a', grouper: '#9b8a6a', tilapia: '#9fb0a0', catfish: '#8a8f7a', tuna: '#6a8fc0', parrotfish: '#5fc7b0', barracuda: '#b0bcc8', mahi: '#d6c34a' };
const SEED = { berries: '#6a7fd6', pineapple: '#e6b441', banana: '#f0d060', mango: '#e8963a', watermelon: '#d0584a', herb: '#7cc251' };
export const ICONS = {
  wood: ['log', C.wood], stone: ['stone-pile', C.stone], fiber: ['leaf-swirl', C.plant], berries: ['raspberry', '#6a7fd6'],
  axe: ['stone-axe', C.wood], pickaxe: ['mining', C.wood], rod: ['fishing-pole', C.wood], campfire: ['campfire', '#f0a040'], shelter: ['camping-tent', C.gold],
  pineapple: ['pineapple', C.food], banana: ['banana', '#f0d060'], mango: ['apple-seeds', '#e8963a'], watermelon: ['watermelon', C.red], plot: ['plant-roots', C.wood],
  crab_raw: ['crab', C.red], crab_cooked: ['crab', C.cooked], iron_ore: ['ore', '#b07a5a'], crystal: ['crystal-growth', '#8fd6f0'], mushroom: ['mushrooms', '#d8a070'],
  iron_axe: ['wood-axe', C.iron], iron_pickaxe: ['war-pick', C.iron], coconut: ['coconuts', '#b08050'], shell: ['spiral-shell', '#f0d8c0'], hammock: ['sleeping-bag', C.cloth],
  pearl: ['oyster-pearl', '#f4f1ea'], coral: ['coral', '#f08a8a'], mask: ['snorkel', C.water], egg_raw: ['egg-clutch', '#f0e6d0'], egg_cooked: ['fried-eggs', C.food],
  rope: ['rope-coil', '#d6b47a'], cloth: ['rolled-cloth', C.cloth], scrap: ['gears', C.iron], hook: ['grapple', C.iron], paddle: ['paddles', C.wood],
  foundation: ['planks', C.wood], sail: ['sail', C.cloth], anchor: ['anchor', C.iron], raft_chest: ['chest', C.wood], bait: ['worms', '#e0909a'],
  herb: ['herbs-bundle', C.plant], medkit: ['medical-pack', C.red], fish_stew: ['cooking-pot', C.cooked], station_part: ['pocket-radio', C.iron], purifier: ['water-flask', C.water],
  rod2: ['fishing-pole', '#b7c25e'], fish_trap: ['basket', C.wood], bamboo: ['bamboo', '#b7c25e'], sail2: ['sail', '#b7c25e'], net: ['fishing-net', C.cloth],
  lobster_raw: ['crab-claw', C.red], lobster_cooked: ['crab-claw', C.cooked],
  meat_raw: ['meat', '#e07a7a'], meat_cooked: ['steak', C.cooked], hide: ['animal-hide', '#b08050'], spear: ['stone-spear', C.wood], hoe: ['rake', C.wood], leather: ['animal-hide', '#d6a070'],
  torch: ['torch', '#f0a040'], floor: ['planks', '#d6a070'], wall: ['palisade', C.wood], wall_stone: ['stone-wall', C.stone], doorway: ['door', C.wood], spikes: ['spiked-fence', C.wood],
  skewer: ['kebab-spit', C.cooked], meat_stew: ['hot-meal', C.cooked], fruit_salad: ['raspberry', '#f0a050'], omelet: ['fried-eggs', '#f0d060'], coco_fish: ['fish-cooked', '#b08050'], juice: ['round-bottom-flask', C.red],
};
for (const [k, c] of Object.entries(SEED)) ICONS['seed_' + k] = ['plant-seed', c];
for (const [k, c] of Object.entries(FISH)) { ICONS[k + '_raw'] = ['tropical-fish', c]; ICONS[k + '_cooked'] = ['fish-cooked', C.cooked]; }
// selo no canto: o que distingue variantes que dividem a mesma silhueta
const BADGE = id => /_cooked$/.test(id) || ['egg_cooked', 'fish_stew', 'skewer', 'meat_stew', 'omelet', 'coco_fish'].includes(id) ? 'cooked' : /^iron_/.test(id) ? 'iron' : /^seed_/.test(id) ? 'seed' : '';

// HTML do ícone; `fallback` (emoji) só se o item não tiver mapa
export function itemIcon(id, fallback = '') {
  const e = ICONS[id];
  if (!e) return fallback;
  const b = BADGE(id);
  const i = `<i class="ic" style="--m:url(assets/icons/${e[0]}.svg);--c:${e[1]}" aria-hidden="true"></i>`;
  return b ? `<span class="ic-wrap">${i}<i class="ic-b ${b}"></i></span>` : i;
}
export const ICON_FILES = [...new Set(Object.values(ICONS).map(e => e[0]))];
