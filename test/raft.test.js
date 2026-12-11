import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/raft.js';
import * as L from '../src/logic.js';

test('jangada: fundações encostam, não partem a jangada, peças ficam sobre fundação', () => {
  const r = R.newRaft(0, 0);
  assert.equal(R.addTile(r, 2, 0).ok, false, 'sem encostar');
  assert.ok(R.addTile(r, 1, 0).ok); assert.ok(R.addTile(r, 2, 0).ok);
  assert.match(R.canRemoveTile(r, 1, 0).msg, /Partiria/);
  assert.ok(R.placePart(r, 'sail', 2, 0).ok);
  assert.equal(R.placePart(r, 'sail', 0, 0).ok, false, 'uma vela só');
  assert.match(R.canRemoveTile(r, 2, 0).msg, /peça/);
  assert.equal(R.removePart(r, 2, 0).type, 'sail');
  assert.ok(R.removeTile(r, 2, 0).ok);
  assert.ok(R.removeTile(r, 0, 0).ok, 'sobra a (1,0), ainda inteira');
  assert.match(R.removeTile(r, 1, 0).msg, /última/);
});

test('jangada: local <-> mundo e fundação sob um ponto', () => {
  const r = R.newRaft(10, 5, 0.7); R.addTile(r, 1, 0);
  const w = R.toWorld(r, R.TILE, 0), l = R.toLocal(r, w.x, w.z);
  assert.ok(Math.abs(l.x - R.TILE) < 1e-9 && Math.abs(l.z) < 1e-9);
  assert.deepEqual(R.tileAt(r, w.x, w.z), [1, 0]);
  assert.equal(R.tileAt(r, w.x + 20, w.z), null);
});

test('jangada: vela anda a favor do vento, âncora segura, encalha em terra', () => {
  const wind = { angle: 0, strength: 1.2 }; // vento para -z
  const a = R.newRaft(0, 0); R.placePart(a, 'sail', 0, 0); a.sail.open = true; a.sail.angle = 0;
  for (let i = 0; i < 300; i++) R.step(a, 1 / 30, { wind });
  assert.ok(a.z < -5, 'andou para -z');
  const b = R.newRaft(0, 0); b.anchored = true; b.vx = 2;
  for (let i = 0; i < 120; i++) R.step(b, 1 / 30, { current: { x: 1, z: 0 } });
  assert.ok(Math.hypot(b.vx, b.vz) < 0.05, 'ancorada para');
  const c = R.newRaft(0, 0); c.vx = 3;
  let hit = false; for (let i = 0; i < 60; i++) hit = R.step(c, 1 / 30, { isLand: x => x > 2 }).grounded || hit;
  assert.ok(hit && c.x <= 2, 'encalhou antes da terra');
  assert.ok(Math.hypot(c.vx, c.vz) === 0);
});

test('destroços e objetivos da jangada', () => {
  let n = 0; const seq = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  const kinds = new Set(); for (let i = 0; i < 400; i++) { const f = L.rollFloat(seq); kinds.add(f.kind); assert.ok(Object.keys(f.items).every(id => L.ITEMS[id])); }
  assert.ok(kinds.has('barrel') && kinds.has('plank'));
  const LH = L.OBJECTIVES.findIndex(o => o.flag === 'discover_lighthouse');
  assert.equal(L.migrateObjIndex(25, 1), LH); assert.equal(L.migrateObjIndex(26, 1), LH + 1); assert.equal(L.migrateObjIndex(10, 1), 10); assert.equal(L.migrateObjIndex(26, 2), 26);
  assert.equal(L.migrateObjIndex(30, 2), LH); assert.equal(L.migrateObjIndex(30, 3), 30); assert.equal(L.migrateObjIndex(34, 3), LH);
  assert.equal(L.migrateObjIndex(39, 4), LH); assert.equal(L.migrateObjIndex(39, 5), 39);
  // o último objetivo ('rescue') de cada versão continua sendo o último
  for (const [ver, last] of [[1, 29], [2, 34], [3, 38], [4, 43]]) assert.equal(L.OBJECTIVES[L.migrateObjIndex(last, ver)].flag, 'rescue', 'v' + ver);
  assert.equal(L.OBJECTIVES[L.migrateObjIndex(42, 4)].flag, 'beacon3');
  const w = R.windAt(50); assert.ok(w.strength >= 0.6 && w.strength <= 1.5);
});

test('jangada: sai de um banco de areia remando para o mar', () => {
  const r = R.newRaft(0, 0); const isLand = x => x > -1; // já está "em terra"
  r.vx = -2; let moved = 0;
  for (let i = 0; i < 30; i++) moved += R.step(r, 1 / 30, { isLand }).moved;
  assert.ok(moved > 0.5 && r.x < -0.5);
});

test('vela de bambu é mais rápida; Ilha das Palmeiras tem bambu e o barco', async () => {
  const run = tier => { const r = R.newRaft(0, 0); R.placePart(r, 'sail', 0, 0, { tier }); r.sail.open = true; for (let i = 0; i < 300; i++) R.step(r, 1 / 30, { wind: { angle: 0, strength: 1 } }); return -r.z; };
  assert.ok(run(2) > run(1) * 1.3);
  const W = await import('../src/world.js');
  const n = W.palmNodes();
  assert.ok(n.filter(k => k.type === 'bamboo').length >= 12);
  assert.equal(n.filter(k => k.type === 'stash_boat').length, 1);
  for (const k of n.filter(k => k.type === 'bamboo')) assert.ok(W.heightAt(k.x, k.z) > W.SEA, 'bambu em terra');
  const boat = n.find(k => k.type === 'stash_boat'); assert.ok(W.SEA - W.heightAt(boat.x, boat.z) < 1.2, 'barco afundado no raso, dá para chegar andando');
  assert.ok(W.heightAt(W.PALMS.x, W.PALMS.z) > W.SEA + 4, 'ilha acima do mar');
  assert.ok(L.JOURNAL[L.NODES.stash_boat.page].text.includes('estação'));
});
