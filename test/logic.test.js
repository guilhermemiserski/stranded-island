import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';
import * as W from '../src/world.js';

const seq = vals => { let i = 0; return () => vals[i++ % vals.length]; };

test('inventário: empilha, recursos vão para a mochila, ferramentas para a hotbar', () => {
  const inv = new L.Inventory();
  assert.equal(inv.add('wood', 60), 0);
  assert.equal(inv.slots[6].qty, 50); assert.equal(inv.slots[7].qty, 10);
  inv.add('axe'); assert.equal(inv.slots[0].id, 'axe'); assert.equal(inv.slots[0].dur, 40);
  assert.ok(inv.remove('wood', 55)); assert.equal(inv.count('wood'), 5);
  assert.equal(inv.remove('stone', 1), false);
});

test('fabricação consome materiais e falha sem eles', () => {
  const inv = new L.Inventory();
  const axe = L.RECIPES.find(r => r.id === 'axe');
  assert.equal(L.craft(inv, axe).ok, false);
  inv.add('wood', 2); inv.add('stone', 2); inv.add('fiber', 2);
  assert.ok(L.craft(inv, axe).ok);
  assert.equal(inv.count('axe'), 1); assert.equal(inv.count('wood'), 0);
});

test('coleta: árvore exige machado, rende por golpe, esgota e não dá recurso infinito', () => {
  const inv = new L.Inventory(), stats = L.newStats();
  const tree = { type: 'tree', hp: null, dep: null };
  assert.match(L.hitNode(tree, inv, 0, stats, 10).msg, /Machado/);
  inv.add('axe');
  let r;
  for (let i = 0; i < 4; i++) { r = L.hitNode(tree, inv, 0, stats, 10); assert.ok(r.ok); }
  assert.deepEqual(r.drops, { wood: 6 }); assert.equal(inv.count('wood'), 0, 'toras caem no chão, não vão direto'); assert.equal(tree.dep, 10);
  assert.equal(L.hitNode(tree, inv, 0, stats, 10).ok, false);
  assert.equal(inv.slots[0].dur, 36);
  assert.equal(stats.stamina, 100 - 4 * L.NODES.tree.stamina);
});

test('coleta: sem energia não golpeia; ferramenta quebra no fim da durabilidade', () => {
  const inv = new L.Inventory(), stats = L.newStats();
  inv.add('pickaxe'); inv.slots[0].dur = 1;
  stats.stamina = 2;
  const rock = { type: 'rock', hp: null, dep: null };
  assert.match(L.hitNode(rock, inv, 0, stats, 0).msg, /energia/);
  stats.stamina = 100;
  const r = L.hitNode(rock, inv, 0, stats, 0);
  assert.ok(r.broke); assert.equal(inv.slots[0], null);
});

test('plantas à mão e reaparecimento só após o prazo documentado', () => {
  const inv = new L.Inventory(), stats = L.newStats();
  const bush = { type: 'bush', hp: null, dep: null };
  assert.deepEqual(L.hitNode(bush, inv, 0, stats, 30).gained, { fiber: 2 });
  assert.equal(L.refreshNode(bush, 30 + 23), false);
  assert.equal(L.refreshNode(bush, 30 + 24), true);
  assert.equal(bush.dep, null);
});

test('sobrevivência: correr gasta energia, fome zero tira vida, comida cru é recusada', () => {
  const s = L.newStats();
  L.tickStats(s, 1, { sprinting: true }); assert.equal(s.stamina, 86);
  s.food = 0; const hp = s.hp; L.tickStats(s, 1); assert.ok(s.hp < hp);
  const inv = new L.Inventory(); inv.add('sardine_raw');
  assert.equal(L.eatSlot(inv, 0, s).ok, false);
  assert.equal(L.cookOne(inv), 'sardine_cooked');
  s.food = 10; assert.ok(L.eatSlot(inv, 0, s).ok); assert.equal(s.food, 26); assert.equal(inv.count('sardine_cooked'), 0);
});

test('peixes: tipo depende do local e da hora', () => {
  for (let r = 0; r < 1; r += 0.05) {
    assert.ok(['tilapia', 'catfish'].includes(L.pickFish('fresh', 2, () => r).id));
    assert.equal(L.pickFish('fresh', 12, () => r).id, 'tilapia');
    assert.ok(['sardine', 'snapper'].includes(L.pickFish('ocean', 12, () => r).id));
  }
});

function reelLoop(f, smart) {
  let ev = null, t = 0, holding = true;
  while (!ev && t < 60) {
    if (smart) { if (f.tension > 0.7) holding = false; else if (f.tension < 0.3) holding = true; }
    ev = f.update(0.05, holding, 12); t += 0.05;
  }
  return ev;
}

test('pesca: lançamento inválido volta a idle sem estado órfão', () => {
  const f = new L.Fishing(seq([0.5]));
  f.beginCharge(); f.update(0.5, true);
  assert.equal(f.release(null).event, 'invalid'); assert.equal(f.state, 'idle');
  f.beginCharge(); assert.equal(f.release({ kind: 'ocean', depth: 0.2 }).event, 'invalid');
});

test('pesca: ciclo completo lançar → mordida → fisgar → puxar → capturar', () => {
  const f = new L.Fishing(seq([0, 0.1, 0.5]));
  f.beginCharge(); f.update(1, true);
  assert.equal(f.power, 1);
  assert.equal(f.release({ kind: 'ocean', depth: 3, x: 0, z: 0 }, 12).event, 'cast');
  assert.equal(f.update(0.7, false).event, 'landed');
  assert.ok(f.waitTime >= 5 && f.waitTime <= 12);
  assert.equal(f.update(f.waitTime, false).event, 'bite'); // nunca é imediato: só após waitTime
  assert.equal(f.press().event, 'hooked');
  const ev = reelLoop(f, true);
  assert.equal(ev.event, 'caught'); assert.equal(f.state, 'idle');
});

test('pesca: segurar direto arrebenta a linha; não fisgar deixa o peixe fugir', () => {
  const f = new L.Fishing(seq([0.5]));
  f.beginCharge(); f.release({ kind: 'reef', depth: 3 }); f.update(0.7); f.update(99);
  f.press();
  assert.equal(reelLoop(f, false).event, 'snap');
  f.beginCharge(); f.release({ kind: 'fresh', depth: 2 }); f.update(0.7); f.update(99);
  assert.equal(f.update(L.FISH_CFG.biteWindow + 0.01).event, 'missed'); assert.equal(f.state, 'idle');
});

test('pesca: cancelar em qualquer estado sempre volta a idle', () => {
  for (const steps of [0, 1, 2, 3]) {
    const f = new L.Fishing(seq([0.5]));
    f.beginCharge();
    if (steps > 0) f.release({ kind: 'ocean', depth: 3 });
    if (steps > 1) f.update(0.7);
    if (steps > 2) { f.update(99); f.press(); }
    assert.equal(f.cancel().event, 'cancel'); assert.equal(f.state, 'idle'); assert.equal(f.active, false);
  }
});

test('mundo: início em terra, lago é água doce, enseada é água salgada, determinístico', () => {
  assert.ok(W.heightAt(W.SPAWN.x, W.SPAWN.z) > W.SEA);
  assert.equal(W.waterAt(W.LAKE.x, W.LAKE.z).kind, 'fresh');
  const cove = W.landmarks().find(l => l.id === 'cove');
  assert.ok(['ocean', 'reef'].includes(W.waterAt(cove.x, cove.z)?.kind));
  const a = W.genNodes(), b = W.genNodes();
  assert.equal(a.length, b.length); assert.deepEqual(a[100], b[100]);
  const near = (t, r) => a.filter(n => n.type === t && Math.hypot(n.x - W.SPAWN.x, n.z - W.SPAWN.z) < r).length;
  assert.ok(near('stick', 30) >= 5 && near('pebble', 30) >= 5 && near('bush', 32) >= 3, 'kit inicial perto do naufrágio');
});

test('nível: XP acumula e sobe de nível com sobra', () => {
  const p = L.newProgress();
  assert.equal(L.addXp(p, 79), 0); assert.equal(p.level, 1);
  assert.equal(L.addXp(p, 1 + 120 + 5), 2); assert.equal(p.level, 3); assert.equal(p.xp, 5);
});

test('fabricação respeita o nível da receita', () => {
  const inv = new L.Inventory(); inv.add('wood', 20); inv.add('fiber', 20); inv.add('stone', 5);
  const hoe = L.RECIPES.find(r => r.id === 'hoe');
  assert.match(L.craft(inv, hoe, 1).msg, /nível 2/); assert.equal(inv.count('wood'), 20);
  assert.ok(L.craft(inv, hoe, 2).ok);
});

test('plantação: nível, crescimento por tempo e colheita com sementes', () => {
  const inv = new L.Inventory(), plot = {};
  inv.add('seed_banana', 2);
  const i = inv.slots.findIndex(s => s?.id === 'seed_banana');
  assert.match(L.plant(plot, inv, i, 2, 0).msg, /nível 3/);
  assert.ok(L.plant(plot, inv, i, 3, 100).ok); assert.equal(inv.count('seed_banana'), 1);
  assert.equal(L.plant(plot, inv, i, 3, 100).ok, false, 'canteiro ocupado');
  assert.equal(L.growth(plot, 112), 0.5);
  assert.match(L.harvestPlot(plot, inv, 112).msg, /crescendo/);
  const r = L.harvestPlot(plot, inv, 124, () => 0);
  assert.ok(r.ok); assert.deepEqual(r.gained, { banana: 3, seed_banana: 1 }); assert.equal(plot.crop, null);
});

test('mundo: frutas silvestres existem e não mexem nos índices antigos', () => {
  const n = W.genNodes();
  for (const t of ['wild_pineapple', 'wild_banana', 'wild_mango', 'wild_watermelon']) assert.ok(n.filter(x => x.type === t).length >= 5, t);
  const firstWild = n.findIndex(x => x.type.startsWith('wild_'));
  assert.ok(n.slice(firstWild).every(x => x.type.startsWith('wild_')), 'silvestres só no fim da lista');
});

test('ferramentas de ferro: golpe vale 2, minério exige picareta', () => {
  const inv = new L.Inventory(), stats = L.newStats();
  const ore = { type: 'ore_iron', hp: null, dep: null };
  inv.add('iron_axe');
  assert.match(L.hitNode(ore, inv, 0, stats, 0).msg, /Picareta/);
  inv.slots[0] = null; inv.add('iron_pickaxe');
  let hits = 0;
  while (ore.dep == null && hits < 10) { assert.ok(L.hitNode(ore, inv, 0, stats, 0).ok); hits++; }
  assert.equal(hits, 3, '5 de vida com força 2 = 3 golpes'); assert.equal(inv.count('iron_ore'), 3);
});

test('caverna: entrada caminhável, paredes fechadas, lago e baú acessíveis', () => {
  assert.ok(W.caveWalkable(W.CAVE_ENTRY.x, W.CAVE_ENTRY.z));
  assert.ok(!W.caveWalkable(W.CAVE.ox + 40, W.CAVE.oz - 20), 'fora das câmaras é parede');
  assert.equal(W.caveWater(W.CAVE_POOL.x, W.CAVE_POOL.z).kind, 'fresh');
  // teto sempre acima do piso dentro da área caminhável
  for (let x = -20; x <= 20; x += 2) for (let z = -50; z <= 4; z += 2) {
    const wx = W.CAVE.ox + x, wz = W.CAVE.oz + z;
    if (W.caveWalkable(wx, wz)) assert.ok(W.caveCeil(wx, wz) - W.caveFloor(wx, wz) > 2.2, `teto baixo em ${x},${z}`);
  }
  const n = W.caveNodes();
  assert.equal(n.filter(o => o.type === 'chest').length, 1);
  assert.ok(n.filter(o => o.type === 'ore_iron').length >= 6 && n.filter(o => o.type === 'crystal').length >= 6);
  assert.ok(n.every(o => W.caveSdf(o.x, o.z) < 0), 'recursos dentro da caverna');
});

test('habilidades: XP sobe de nível, para no máximo e bloqueia receitas', () => {
  const sk = L.newSkills();
  assert.equal(L.addSkillXp(sk, 'fishing', L.skillXpToNext(1) + L.skillXpToNext(2)), 2);
  assert.equal(sk.fishing.lv, 3); assert.equal(sk.fishing.xp, 0);
  for (let i = 0; i < 50; i++) L.addSkillXp(sk, 'fishing', 1000);
  assert.equal(sk.fishing.lv, L.SKILL_MAX); assert.equal(sk.fishing.xp, 0);
  const inv = new L.Inventory(), mask = L.RECIPES.find(r => r.id === 'mask');
  inv.add('shell', 4); inv.add('coral', 2); inv.add('fiber', 4); inv.add('crystal', 1);
  assert.match(L.craft(inv, mask, 9, sk).msg, /Natação 3/);
  sk.swimming.lv = 3; assert.ok(L.craft(inv, mask, 9, sk).ok);
});

test('habilidades: bônus de coleta, pérola por chance, atum só com pesca 5', () => {
  const inv = new L.Inventory(), stats = L.newStats();
  const bush = { type: 'bush', hp: null, dep: null };
  assert.deepEqual(L.hitNode(bush, inv, 0, stats, 0, { extra: 1, rng: () => 0 }).gained, { fiber: 3 });
  const oy = { type: 'oyster', hp: null, dep: null };
  assert.deepEqual(L.hitNode(oy, inv, 0, stats, 0, { rng: () => 0.1 }).gained, { shell: 2, pearl: 1 });
  const all = r => new Set(Array.from({ length: 200 }, (_, i) => L.pickFish('ocean', 12, () => (i + 0.5) / 200, r).id));
  assert.ok(!all(1).has('tuna')); assert.ok(all(5).has('tuna'));
});

test('Farol: etapas em ordem, cada uma pede habilidade e materiais', () => {
  const inv = new L.Inventory(), sk = L.newSkills();
  inv.add('wood', 30); inv.add('stone', 20); inv.add('fiber', 15);
  assert.match(L.repairBeacon(0, inv, sk).msg, /Construção 2/);
  sk.building.lv = 2;
  assert.deepEqual(L.repairBeacon(0, inv, sk), { ok: true, stage: 1 });
  assert.equal(inv.count('wood'), 0);
  assert.equal(L.repairBeacon(1, inv, sk).ok, false);
  assert.equal(L.repairBeacon(4, inv, sk).ok, false);
  assert.equal(L.chapterOf(0), 0); assert.equal(L.chapterOf(L.OBJECTIVES.length - 1), L.CHAPTERS.length - 1);
});

test('plantio: velocidade do canteiro acelera o crescimento', () => {
  const inv = new L.Inventory(), plot = { crop: null };
  inv.add('seed_berries', 1);
  L.plant(plot, inv, inv.slots.findIndex(s => s), 1, 0, 1.5);
  assert.equal(L.growth(plot, 8), 1); // 12 h / 1,5
});

test('receitas: todo ingrediente existe e a cozinha tem pratos', () => {
  for (const r of L.RECIPES) { assert.ok(L.ITEMS[r.id], r.id); for (const id of Object.keys(r.needs)) assert.ok(L.ITEMS[id], `${r.id} pede ${id}`); }
  assert.ok(L.RECIPES.filter(r => r.station === 'fire').length >= 6);
});

test('combate: golpes tiram vida, morte dá o saque uma vez, colete reduz dano', () => {
  const a = { type: 'stag', hp: L.SPECIES.stag.hp };
  assert.equal(L.weaponDmg(L.ITEMS.spear), 24); assert.equal(L.weaponDmg(null), 5);
  assert.ok(L.weaponDmg(L.ITEMS.spear, 5) > 24, 'Caça aumenta o dano');
  assert.deepEqual(L.hitAnimal(a, 40), { killed: false, loot: null }); assert.equal(a.angry, 12);
  const r = L.hitAnimal(a, 40); assert.ok(r.killed); assert.deepEqual(r.loot, { meat_raw: 3, hide: 2 });
  assert.equal(L.hitAnimal(a, 30).loot, null);
  const inv = new L.Inventory(); assert.equal(L.damageTaken(16, inv), 16); inv.add('leather', 1); assert.equal(L.damageTaken(16, inv), 10);
});

test('base: encaixe na grade, paredes bloqueiam, porta aberta deixa passar, piso dá altura', () => {
  assert.deepEqual(L.snapPiece('floor', 3.1, -0.8), { x: 4, z: 0, rot: 0 });
  assert.deepEqual(L.snapPiece('wall', 4.2, 1.1), { x: 4, z: 1, rot: 0 });            // borda horizontal (z = 1)
  assert.deepEqual(L.snapPiece('wall', 4.9, 0.3), { x: 5, z: 0, rot: Math.PI / 2 });  // borda vertical (x = 5)
  const wall = { type: 'wall', x: 4, z: 1, rot: 0 }, door = { type: 'doorway', x: 5, z: 0, rot: Math.PI / 2, open: false };
  assert.equal(L.blockingPiece([wall], 4.3, 1.4, 0.4), wall);
  assert.equal(L.blockingPiece([wall], 4.3, 2.0, 0.4), null);
  assert.equal(L.blockingPiece([door], 5.3, 0, 0.4), door, 'porta fechada bloqueia');
  door.open = true; assert.equal(L.blockingPiece([door], 5.3, 0, 0.4), null, 'aberta: passa pelo meio');
  assert.equal(L.floorTop([{ type: 'floor', x: 4, z: 0, y: 7.5 }], 4.9, -0.9), 7.5);
  assert.equal(L.floorTop([{ type: 'floor', x: 4, z: 0, y: 7.5 }], 5.2, 0), null);
});

test('buffs: prato dá efeito, renova pelo maior tempo e acaba; regeneração e menos sede', () => {
  const inv = new L.Inventory(), stats = { ...L.newStats(), hp: 50, water: 50 }, buffs = {};
  inv.add('meat_stew', 1); const r = L.eatSlot(inv, inv.slots.findIndex(s => s?.id === 'meat_stew'), stats);
  assert.deepEqual(r.buff, ['hardy', 300]); L.addBuff(buffs, r.buff); L.addBuff(buffs, ['hardy', 10]); assert.equal(buffs.hardy, 300);
  assert.equal(L.damageTaken(20, inv, buffs), 14);
  L.tickBuffs(buffs, 301); assert.equal(buffs.hardy, undefined);
  const a = { ...stats }, b = { ...stats }; L.tickStats(a, 10); L.tickStats(b, 10, { buffs: { regen: 5, fresh: 5 } });
  assert.ok(b.hp > a.hp && b.water > a.water);
  assert.match(L.DESC.skewer, /Força/);
});

test('receitas: aparecem ao descobrir um ingrediente', () => {
  const known = new Set();
  assert.ok(!L.recipeKnown(L.RECIPES.find(r => r.id === 'axe'), known));
  const rev = L.revealedBy('wood', known).map(r => r.id); assert.ok(rev.includes('axe') && rev.includes('torch'));
  known.add('wood'); assert.ok(L.recipeKnown(L.RECIPES.find(r => r.id === 'axe'), known));
  assert.ok(!L.revealedBy('stone', known).some(r => r.id === 'axe'), 'machado já tinha aparecido pela madeira');
});
