import test from 'node:test';
import assert from 'node:assert/strict';
import { heightAt, slopeAt, TRAIL, SUMMIT, trailDist, mountainNodes } from '../src/world.js';

test('trilha da serra sobe sempre e é andável do pé ao mirante', () => {
  let prev = -1e9;
  for (let i = 0; i < TRAIL.length - 1; i++) {
    const [ax, az] = TRAIL[i], [bx, bz] = TRAIL[i + 1], L = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s < L; s += 1) {
      const t0 = s / L, t1 = Math.min(1, (s + 1) / L);
      const h0 = heightAt(ax + (bx - ax) * t0, az + (bz - az) * t0), h1 = heightAt(ax + (bx - ax) * t1, az + (bz - az) * t1);
      assert.ok((h1 - h0) / ((t1 - t0) * L) < 0.75, `trecho ${i} íngreme demais em s=${s}`); // abaixo do limite em que o passo fica lento
      assert.ok(h0 > prev - 1.5, `trecho ${i} desce em s=${s}`);
      prev = Math.max(prev, h0);
    }
  }
  assert.ok(SUMMIT.y > 55, 'pico alto');
  assert.ok(slopeAt(SUMMIT.x, SUMMIT.z) < 0.25, 'topo plano (mirante)');
});

test('recursos da serra ficam fora da trilha e perto do topo há ferro e cristal', () => {
  const ns = mountainNodes();
  assert.ok(ns.every(n => trailDist(n.x, n.z) >= 4));
  assert.ok(ns.filter(n => n.type === 'ore_iron').length >= 4);
  assert.ok(ns.some(n => n.type === 'crystal'));
  assert.ok(slopeAt(-42, -96) < 1, 'boca da caverna em chão firme');
});
