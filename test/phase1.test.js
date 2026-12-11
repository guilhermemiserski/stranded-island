import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';
import * as W from '../src/world.js';

test('clima: determinístico, 1º dia limpo, todos os estados aparecem', () => {
  assert.equal(L.weatherAt(5), 'clear'); assert.equal(L.weatherAt(20), 'clear');
  assert.equal(L.weatherAt(100), L.weatherAt(100));
  const seen = new Set(); for (let h = 24; h < 24 * 60; h += 6) seen.add(L.weatherAt(h));
  for (const w of ['clear', 'cloudy', 'rain', 'storm']) assert.ok(seen.has(w), w);
  assert.ok(L.biteMul('storm') < L.biteMul('clear'));
});

test('ninho dá ovo cru que assa; esconderijo dá itens uma vez só', () => {
  const inv = new L.Inventory(), stats = L.newStats();
  const nest = { type: 'nest', hp: null, dep: null };
  assert.equal(L.hitNode(nest, inv, 0, stats, 0, { rng: () => 0.9 }).gained.egg_raw, 2);
  assert.equal(L.cookOne(inv), 'egg_cooked');
  const st = { type: 'stash_camp', hp: null, dep: null };
  assert.equal(L.hitNode(st, inv, 0, stats, 0).gained.rope, 4);
  assert.equal(L.refreshNode(st, 24 * 365), false);
  assert.ok(L.JOURNAL[L.NODES.stash_falls.page].text.includes('cachoeira'));
});

test('locais novos ficam em terra e não mexem nos nós antigos', () => {
  const base = [...W.genNodes(), ...W.caveNodes(), ...W.extraNodes()];
  const before = JSON.stringify(base.slice(-3));
  const poi = W.poiNodes();
  assert.equal(JSON.stringify([...W.genNodes(), ...W.caveNodes(), ...W.extraNodes()].slice(-3)), before);
  assert.ok(poi.filter(n => n.type === 'nest').length >= 8);
  for (const n of poi.filter(n => n.type.startsWith('stash'))) assert.ok(!W.waterAt(n.x, n.z), n.type);
  assert.ok(W.SUMMIT.y > 55);
  const wf = W.WATERFALL.pts; assert.ok(wf[0].y - wf[wf.length - 1].y > 8, 'cachoeira tem queda');
  const ids = W.landmarks().map(l => l.id);
  for (const id of ['waterfall', 'summit', 'camp', 'mangrove']) assert.ok(ids.includes(id));
});
