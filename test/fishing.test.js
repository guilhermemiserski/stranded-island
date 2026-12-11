import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';

const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test('peixes de mar fundo só com isca e profundidade', () => {
  const ids = (o) => new Set(Array.from({ length: 400 }, (_, k) => L.pickFish('ocean', 12, seq(k / 400), 5, o).id));
  assert.ok(!ids({ depth: 20 }).has('barracuda'), 'sem isca');
  assert.ok(!ids({ depth: 3, bait: true }).has('barracuda'), 'raso');
  assert.ok(ids({ depth: 20, bait: true }).has('barracuda'));
  assert.ok(![...ids({ depth: 20, bait: true })].includes('lobster'), 'lagosta só na armadilha');
  assert.equal(L.pickFish('ocean', 12, () => 0.5).where.includes('ocean'), true); // chamada antiga continua valendo
});

test('isca acelera a mordida e é lembrada pela sessão', () => {
  const a = new L.Fishing(() => 0.5), b = new L.Fishing(() => 0.5);
  a.beginCharge(); b.beginCharge();
  a.release({ kind: 'ocean', depth: 10 }, 12); b.release({ kind: 'ocean', depth: 10 }, 12, 1, true);
  assert.ok(b.waitTime < a.waitTime * 0.7 && b.bait === true);
});

test('armadilha enche com o tempo até o limite', () => {
  const t = {}; L.trapTick(t, 10, 'reef', () => 0.1);
  assert.equal(t.catch.length, 0, 'primeira chamada só marca o relógio');
  L.trapTick(t, 20, 'reef', () => 0.1);
  assert.equal(t.catch.length, L.TRAP_CAP);
  assert.equal(L.trapTick(t, 30, 'reef', () => 0.1), 0, 'cheia');
});

test('diário de peixes: primeira captura e recorde', () => {
  const log = {};
  assert.deepEqual(L.recordCatch(log, 'snapper', 1.5), { first: true, record: false });
  assert.deepEqual(L.recordCatch(log, 'snapper', 1.2), { first: false, record: false });
  assert.deepEqual(L.recordCatch(log, 'snapper', 2.9), { first: false, record: true });
  assert.equal(log.snapper.n, 3); assert.equal(log.snapper.best, 2.9);
  for (let i = 0; i < 50; i++) { const kg = L.rollKg('tuna', Math.random); assert.ok(kg >= 15 && kg <= 47.5); }
});

test('receita com quantidade (isca rende 3)', () => {
  const inv = new L.Inventory(12); inv.add('berries', 1); inv.add('fiber', 1);
  assert.ok(L.craft(inv, L.RECIPES.find(r => r.id === 'bait')).ok);
  assert.equal(inv.count('bait'), 3);
});
