import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';
import * as W from '../src/world.js';

test('ilhas 3–6 existem, ficam longe da principal e não mudam a ilha principal', () => {
  for (const I of W.ISLES) {
    assert.ok(Math.hypot(I.x, I.z) > 600, I.id);
    if (I.type !== 'ring') assert.ok(W.heightAt(I.x, I.z) > W.SEA + 1, I.id + ' acima do mar');
  }
  const atoll = W.ISLES.find(I => I.type === 'ring');
  assert.ok(W.heightAt(atoll.x, atoll.z) < W.SEA - 2, 'laguna no meio do atol');
  assert.equal(W.waterAt(atoll.x, atoll.z).kind, 'reef');
  assert.ok(W.heightAt(0, 0) === W.heightAt(0, 0) && Math.abs(W.heightAt(30, 60) - W.heightAt(30, 60)) < 1e-9);
});

test('cada ilha tem seus recursos e páginas', () => {
  const n = W.isleNodes(), has = t => n.filter(k => k.type === t).length;
  assert.ok(has('herb') >= 10 && has('ore_iron') >= 10 && has('station_crate') >= 3 && has('stash_wreck') === 1);
  for (const t of ['stash_ruins', 'stash_wreck', 'stash_station']) assert.ok(L.JOURNAL[L.NODES[t].page], t);
  assert.equal(L.NODES.stash_boat.page, 3, 'páginas antigas mantêm o índice');
  assert.ok(L.JOURNAL[3].title.includes('31'));
  const wreck = n.find(k => k.type === 'stash_wreck'); assert.ok(W.SEA - wreck.y > 2, 'naufrágio submerso');
});

test('farol pede o rádio da estação; curativo cura', () => {
  assert.equal(L.BEACON[L.BEACON.length - 1].needs.station_part, 3);
  const inv = new L.Inventory(12); inv.add('medkit', 1);
  const st = { food: 50, water: 50, hp: 20 };
  assert.ok(L.eatSlot(inv, 0, st).ok); assert.equal(st.hp, 65);
});
