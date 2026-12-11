// QA de ponta a ponta no navegador. Abra http://localhost:5173/?debug e rode no console:
//   (await import('/qa/playthrough.browser.js')).run()
// Usa a mira/alvo real do jogo (findTarget), não atalhos de inventário.
const g = window.game;
const step = (n = 1, dt = 0.016) => { for (let i = 0; i < n; i++) g.update(dt); };
const assert = (c, msg) => { if (!c) throw new Error('FALHOU: ' + msg); };
const FOCUS = { tree: 1.3, palm: 1.3, rock: 0.5, bush: 0.5, berry: 0.6, stick: 0.1, pebble: 0.1 };

function face(n, dist = 1.6) {
  g.P.x = n.x + dist; g.P.z = n.z; g.P.y = n.y; g.P.vy = 0;
  g.P.yaw = Math.atan2(-(n.x - g.P.x), -(n.z - g.P.z)); step(3);
  g.P.pitch = Math.atan2(n.y + FOCUS[n.type] * n.s - (g.P.y + 1.65), dist); step(1);
  return g.target?.node === n;
}
const nearest = (type, from) => g.nodes.filter(n => n.type === type && n.dep == null)
  .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
const craft = id => { g.togglePanel('inv'); document.querySelector(`[data-rsel="${id}"]`).click(); document.querySelector(`[data-craft="${id}"]`).click(); g.togglePanel('inv'); }; // seleciona a receita, depois fabrica
const slotOf = id => g.inv.slots.findIndex(s => s && s.id === id);

async function fish() {
  g.lmb = true; g.lmbPress(); step(60); g.lmb = false; g.lmbRelease();
  for (let t = 0; g.fishing.state !== 'bite' && g.fishing.state !== 'idle' && t < 40; t += 0.05) step(1, 0.05);
  if (g.fishing.state !== 'bite') return 'sem mordida';
  g.lmbPress();
  let hold = true;
  for (let n = 0; g.fishing.state === 'reeling' && n < 3000; n++) {
    if (g.fishing.tension > 0.7) hold = false; else if (g.fishing.tension < 0.3) hold = true;
    g.lmb = hold; step(1, 0.02);
  }
  g.lmb = false; step(2);
  return 'ok';
}

export async function run() {
  const log = [];
  const sp = { x: g.P.x, z: g.P.z };
  // 1. recursos soltos
  for (const [t, k] of [['stick', 5], ['pebble', 7], ['bush', 4]]) for (const n of nearest(t, sp).slice(0, k)) { assert(face(n), 'mirar ' + t); g.interactPress(); }
  step(20); assert(g.objIndex >= 1, 'objetivo coletar'); log.push(`coleta: madeira ${g.inv.count('wood')} pedra ${g.inv.count('stone')} fibra ${g.inv.count('fiber')}`);
  // 2. machado + árvore
  craft('axe'); assert(slotOf('axe') >= 0, 'machado'); g.selectSlot(slotOf('axe'));
  const tree = nearest('tree', g.P)[0]; assert(face(tree, 1.5), 'mirar árvore');
  const w0 = g.inv.count('wood'); g.lmb = true; for (let i = 0; i < 200 && tree.dep == null; i++) step(); g.lmb = false;
  assert(tree.dep != null, 'árvore esgotada');
  step(160); // árvore tomba e solta as toras
  assert(g.drops.length >= 3, 'toras no chão');
  for (const d of [...g.drops]) {
    g.P.x = d.x + 1.2; g.P.z = d.z; g.P.y = d.obj.position.y; g.P.yaw = Math.atan2(1.2, 0); step(2);
    g.P.pitch = Math.atan2(d.obj.position.y + 0.1 - (g.P.y + 1.65), 1.2); step(1);
    assert(g.target?.kind === 'drop', 'mirar tora'); g.interactPress();
  }
  log.push(`árvore caiu: +${g.inv.count('wood') - w0} madeira em toras, machado ${g.inv.slots[slotOf('axe')].dur}/40, nível ${g.prog.level} (${g.prog.xp} XP)`);
  g.lmb = true; step(60); g.lmb = false; assert(tree.dep != null, 'nó esgotado não rende');
  // 3. fogueira + vara
  craft('campfire'); craft('rod'); assert(slotOf('rod') >= 0 && slotOf('campfire') >= 0, 'fogueira e vara');
  const n0 = g.structs.length; g.selectSlot(slotOf('campfire'));
  for (const [x, z] of [[6, 160], [12, 150], [-8, 152], [18, 100], [0, 140]]) {
    if (g.structs.length > n0) break;
    Object.assign(g.P, { x, z, yaw: 0, pitch: -0.3 }); step(2); g.lmbPress(); step(5);
  }
  assert(g.structs.length > n0 && g.flags.has('place_campfire'), 'fogueira posicionada pelo jogador');
  const fire = g.structs[g.structs.length - 1];
  // 4. pesca na praia sul
  g.selectSlot(slotOf('rod')); Object.assign(g.P, { x: 0, z: 166, yaw: Math.PI, pitch: -0.1 }); step(2);
  let caught = 0;
  for (let i = 0; i < 4 && caught === 0; i++) { await fish(); caught = g.inv.slots.filter(s => s && s.id.endsWith('_raw')).length; }
  assert(caught > 0, 'pegou um peixe'); log.push('pesca: ' + g.inv.slots.filter(s => s && s.id.endsWith('_raw')).map(s => s.id).join(','));
  // 5. assar e comer
  Object.assign(g.P, { x: fire.x + 1.6, z: fire.z, y: fire.obj.position.y, yaw: Math.PI / 2, pitch: -0.55 }); step(3);
  assert(g.target?.kind === 'struct', 'mirar fogueira');
  g.press('KeyE'); step(140); g.release('KeyE');
  const cookedId = g.inv.slots.find(s => s && s.id.endsWith('_cooked'))?.id; assert(cookedId, 'peixe assado');
  g.stats.food = 30; g.selectSlot(slotOf(cookedId)); g.lmbPress(); step(20);
  assert(g.stats.food > 40, 'fome subiu'); log.push(`comeu ${cookedId}: fome 30 → ${Math.round(g.stats.food)}`);
  // 6. salvar → mexer → carregar
  g.save(); const snap = { wood: g.inv.count('wood'), x: g.P.x, dep: tree.dep, structs: g.structs.length, obj: g.objIndex };
  g.inv.remove('wood', snap.wood); g.P.x += 50; tree.dep = null; g.load(); step(2);
  assert(g.inv.count('wood') === snap.wood && Math.abs(g.P.x - snap.x) < 1 && tree.dep === snap.dep && g.structs.length === snap.structs && g.objIndex === snap.obj, 'save/load');
  log.push(`save/load ok (madeira ${snap.wood}, árvore cortada continua cortada, ${snap.structs} construção, objetivo ${snap.obj})`);
  return log;
}
