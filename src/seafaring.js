// Mar aberto (visual): jangada que boia nas ondas, destroços flutuando com a correnteza (pool fixo) e o gancho
// de coleta com corda. As regras da jangada ficam em raft.js; aqui só desenho, deriva e o voo do gancho.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as R from './raft.js';
import { rollFloat } from './logic.js';
import { SEA, heightAt, waterAt, coastDist } from './world.js';
import { waveHeight } from './visuals.js';

const M = {
  log: new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.9 }), dark: new THREE.MeshStandardMaterial({ color: 0x5e4630, roughness: 0.9 }),
  rope: new THREE.MeshStandardMaterial({ color: 0xcbb88a, roughness: 1 }), cloth: new THREE.MeshStandardMaterial({ color: 0xe9e1cc, roughness: 1, side: THREE.DoubleSide }),
  stone: new THREE.MeshStandardMaterial({ color: 0x7d7a73, roughness: 0.95 }), metal: new THREE.MeshStandardMaterial({ color: 0x6f747a, roughness: 0.6, metalness: 0.3 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x4f8f35, roughness: 0.9, side: THREE.DoubleSide }), barrel: new THREE.MeshStandardMaterial({ color: 0x7b5232, roughness: 0.85 }),
  flame: new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85 }), bamboo: new THREE.MeshStandardMaterial({ color: 0x9ab54e, roughness: 0.7 }),
};
const T = R.TILE;
// fundação: 4 toras lado a lado, 2 travessas e amarras
const tileGeo = (() => {
  const parts = [];
  for (let k = 0; k < 4; k++) parts.push(new THREE.CylinderGeometry(0.18, 0.18, T, 7).rotateZ(Math.PI / 2).translate(0, -0.1, -0.56 + k * 0.375));
  for (const x of [-0.5, 0.5]) parts.push(new THREE.BoxGeometry(0.14, 0.08, T * 0.98).translate(x, 0.1, 0));
  return mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g).map(g => { g.deleteAttribute('uv'); return g; }));
})();
const bindGeo = mergeGeometries([-0.5, 0.5].flatMap(x => [-0.56, 0.19].map(z => new THREE.TorusGeometry(0.2, 0.03, 4, 8).rotateY(Math.PI / 2).translate(x, -0.06, z + 0.19))));

function buildPart(p) {
  const g = new THREE.Group();
  if (p.type === 'sail') {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6).translate(0, 1.7, 0), M.dark);
    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5).rotateZ(Math.PI / 2).translate(0, 3.1, 0.05), M.dark);
    const sheet = new THREE.PlaneGeometry(2, 2.2, 6, 6).translate(0, 1.95, 0.1), sp = sheet.attributes.position;
    for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i) - 1.95; sp.setZ(i, 0.1 - 0.45 * (1 - (x / 1) ** 2) * (1 - (y / 1.1) ** 2)); } // barriga de vento para -z
    sheet.computeVertexNormals();
    const cloth = new THREE.Mesh(sheet, M.cloth); cloth.name = 'cloth';
    for (const m of [mast, yard, cloth]) { m.castShadow = true; g.add(m); }
    g.userData.cloth = cloth;
    if (p.tier === 2) { g.scale.set(1.25, 1.15, 1.25); mast.material = yard.material = M.bamboo; } // vela de bambu: maior
  } else if (p.type === 'anchor') {
    g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0).scale(1, 0.7, 1).translate(0, 0.2, 0), M.stone));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 5, 12).rotateX(Math.PI / 2).translate(0.45, 0.06, 0.2), M.rope));
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 4).translate(0, -0.5, 0), M.rope); line.name = 'line'; g.add(line); g.userData.line = line;
  } else if (p.type === 'purifier') { // barril com pano esticado e funil de sucata
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.7, 10).translate(0, 0.35, 0), new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.8 })));
    g.add(new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.3, 10, 1, true).rotateX(Math.PI).translate(0, 0.9, 0), new THREE.MeshStandardMaterial({ color: 0x9aa4aa, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide })));
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2).translate(0, 1.08, 0), new THREE.MeshStandardMaterial({ color: 0xe8e0c8, transparent: true, opacity: 0.8, side: THREE.DoubleSide })));
  } else if (p.type === 'net') { // armação de bambu na borda e rede pendurada para fora
    for (const x of [-0.6, 0.6]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 5).translate(x, 0.35, 0.7), M.bamboo));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 5).rotateZ(Math.PI / 2).translate(0, 0.88, 0.7), M.bamboo));
    g.add(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.2, 8, 8).rotateX(-0.9).translate(0, 0.1, 1.15), new THREE.MeshStandardMaterial({ color: 0xcbb88a, wireframe: true })));
  } else if (p.type === 'raft_chest') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6).translate(0, 0.25, 0), M.log), new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.1, 0.64).translate(0, 0.52, 0), M.dark));
  } else if (p.type === 'campfire') {
    for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283; g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0).translate(Math.cos(a) * 0.4, 0.07, Math.sin(a) * 0.4), M.stone)); }
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.9).translate(0, 0.01, 0), M.stone)); // laje: o fogo não queima a madeira
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 6).translate(0, 0.35, 0), M.flame); g.add(flame); g.userData.flame = flame;
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// destroços: um molde por tipo
const FLOATERS = {
  plank: () => new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.32), M.log),
  leaves: () => { const g = new THREE.Group(); for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.4).rotateX(-Math.PI / 2), M.leaf); m.rotation.y = k * 0.8; g.add(m); } return g; },
  rope: () => new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.07, 5, 12).rotateX(Math.PI / 2), M.rope),
  cloth: () => { const g = new THREE.PlaneGeometry(0.9, 0.7, 3, 3).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 6) * 0.04); return new THREE.Mesh(g, M.cloth); },
  scrap: () => new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.45).rotateY(0.4), M.metal),
  barrel: () => new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.8, 10).rotateZ(Math.PI / 2), M.barrel),
  crate: () => new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), M.dark),
};

export function createSeafaring(scene) {
  // ---------- jangada ----------
  const raftG = new THREE.Group(); scene.add(raftG);
  const tiles = new THREE.InstancedMesh(tileGeo, M.log, 48), binds = new THREE.InstancedMesh(bindGeo, new THREE.MeshStandardMaterial({ color: 0x8a7a55, roughness: 1 }), 48); // amarras mais escuras que a corda solta
  tiles.castShadow = tiles.receiveShadow = true; tiles.frustumCulled = binds.frustumCulled = false; raftG.add(tiles, binds);
  let partObjs = [], builtKey = '';
  const _m = new THREE.Matrix4();
  function rebuild(r) {
    tiles.count = binds.count = r.tiles.length;
    r.tiles.forEach(([i, j], k) => { _m.makeTranslation(i * T, 0, j * T); tiles.setMatrixAt(k, _m); binds.setMatrixAt(k, _m); });
    tiles.instanceMatrix.needsUpdate = binds.instanceMatrix.needsUpdate = true;
    for (const o of partObjs) raftG.remove(o.obj);
    partObjs = r.parts.map(p => { const obj = buildPart(p); obj.position.set(p.i * T, 0.1, p.j * T); raftG.add(obj); return { p, obj }; });
  }
  let deckY = SEA + R.DECK;
  function updateRaft(r, t, dt) {
    raftG.visible = !!r;
    if (!r) return null;
    const k = JSON.stringify([r.tiles, r.parts.map(p => [p.type, p.i, p.j])]);
    if (k !== builtKey) { builtKey = k; rebuild(r); }
    // boia nas ondas: altura e inclinação pela onda, suavizadas (o jogador usa só a altura, sem balanço)
    const h = waveHeight(r.x, r.z, t) * 0.6, hx = waveHeight(r.x + 1.5, r.z, t) * 0.6, hz = waveHeight(r.x, r.z + 1.5, t) * 0.6;
    deckY = SEA + R.DECK + h;
    raftG.position.set(r.x, deckY, r.z);
    raftG.rotation.set((hz - h) * 0.25, r.yaw, -(hx - h) * 0.25, 'YXZ');
    for (const { p, obj } of partObjs) {
      if (p.type === 'sail') { obj.rotation.y = r.sail.angle - r.yaw; const c = obj.userData.cloth; c.scale.y += ((r.sail.open ? 1 : 0.12) - c.scale.y) * Math.min(1, dt * 3); c.position.y = (1 - c.scale.y) * 3.05; }
      if (p.type === 'anchor') { const l = obj.userData.line; l.visible = r.anchored; if (r.anchored) l.scale.y = Math.max(0.5, deckY - Math.max(heightAt(r.x, r.z), SEA - 8)); }
      if (p.type === 'campfire') obj.userData.flame.scale.set(1, 0.85 + 0.2 * Math.sin(t * 11 + p.i), 1);
    }
    return deckY;
  }
  const partWorld = (r, p) => { const w = R.toWorld(r, p.i * T, p.j * T); return { x: w.x, y: deckY + 0.5, z: w.z }; };

  // ---------- destroços flutuantes (pool) ----------
  const MAX = 16, items = [];
  let spawnT = 2;
  const pool = Object.fromEntries(Object.keys(FLOATERS).map(k => [k, []]));
  const take = kind => { const o = pool[kind].pop() ?? FLOATERS[kind](); o.visible = true; scene.add(o); return o; };
  const give = it => { it.obj.visible = false; scene.remove(it.obj); pool[it.kind].push(it.obj); items.splice(items.indexOf(it), 1); };
  // current/wind: {x, z} m/s; around: posição do jogador
  function updateFloat(dt, t, around, drift) {
    if ((spawnT -= dt) <= 0) {
      spawnT = 2.5 + Math.random() * 2.5;
      if (items.length < MAX) for (let k = 0; k < 6; k++) { // nasce contra a correnteza, a 30-70 m, em água funda
        const a = Math.atan2(-drift.z, -drift.x) + (Math.random() - 0.5) * 2.2, d = 30 + Math.random() * 40, x = around.x + Math.cos(a) * d, z = around.z + Math.sin(a) * d;
        const w = waterAt(x, z);
        if (!w || w.kind === 'fresh' || w.depth < 1.5 || coastDist(x, z) > -6 || Math.hypot(x, z) > 280) continue;
        const loot = rollFloat(); items.push({ ...loot, obj: take(loot.kind), x, z, rot: Math.random() * 6.28, age: 0, hooked: false }); break;
      }
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]; it.age += dt;
      if (!it.hooked) {
        const nx = it.x + drift.x * dt, nz = it.z + drift.z * dt;
        if (heightAt(nx, nz) < SEA - 0.3) { it.x = nx; it.z = nz; } // não sobe na praia
        it.rot += dt * 0.15;
        if (Math.hypot(it.x - around.x, it.z - around.z) > 95 || it.age > 300) { give(it); continue; }
      }
      it.obj.position.set(it.x, SEA + waveHeight(it.x, it.z, t) * 0.8 + 0.05, it.z);
      it.obj.rotation.set(Math.sin(t * 1.3 + i) * 0.12, it.rot, Math.cos(t * 1.1 + i) * 0.12);
    }
  }

  // ---------- gancho ----------
  const hook = new THREE.Group();
  hook.add(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 4, 10, Math.PI * 1.3).rotateZ(Math.PI * 0.85), M.metal), new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 4).translate(0, 0.15, 0), M.metal));
  hook.visible = false; scene.add(hook);
  const LN = 16, lpos = new Float32Array(LN * 3), lgeo = new THREE.BufferGeometry(); lgeo.setAttribute('position', new THREE.BufferAttribute(lpos, 3));
  const line = new THREE.Line(lgeo, new THREE.LineBasicMaterial({ color: 0xcbb88a })); line.frustumCulled = false; line.visible = false; scene.add(line);
  const H = { state: 'idle', power: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), item: null };
  // devolve um evento: 'landed' | 'attached' | 'caught' (com o item) | 'back'
  function updateHook(dt, t, holding, hand) {
    let ev = null;
    if (H.state === 'charging') H.power = Math.min(1, H.power + dt / 0.9);
    if (H.state === 'flying') {
      H.v.y -= 14 * dt; H.p.addScaledVector(H.v, dt);
      const floor = Math.max(heightAt(H.p.x, H.p.z), SEA);
      if (H.p.y <= floor) {
        H.p.y = floor; H.state = 'water'; ev = 'landed';
        const near = items.filter(it => !it.hooked).sort((a, b) => Math.hypot(a.x - H.p.x, a.z - H.p.z) - Math.hypot(b.x - H.p.x, b.z - H.p.z))[0];
        if (near && Math.hypot(near.x - H.p.x, near.z - H.p.z) < 1.8) { H.item = near; near.hooked = true; H.state = 'hooked'; ev = 'attached'; }
      }
    }
    if ((H.state === 'water' || H.state === 'hooked') && holding) { // puxa em direção ao jogador
      const dx = hand.x - H.p.x, dz = hand.z - H.p.z, d = Math.hypot(dx, dz), sp = H.item ? 3.2 : 5;
      H.p.x += dx / d * sp * dt; H.p.z += dz / d * sp * dt;
      const w = waterAt(H.p.x, H.p.z); H.p.y = w ? SEA + waveHeight(H.p.x, H.p.z, t) * 0.8 : heightAt(H.p.x, H.p.z) + 0.05;
      if (H.item) { H.item.x = H.p.x; H.item.z = H.p.z; }
      if (d < 1.8) { ev = H.item ? 'caught' : 'back'; }
    }
    hook.visible = line.visible = H.state !== 'idle' && H.state !== 'charging';
    if (hook.visible) {
      hook.position.copy(H.p);
      for (let i = 0; i < LN; i++) { const k = i / (LN - 1); lpos[i * 3] = hand.x + (H.p.x - hand.x) * k; lpos[i * 3 + 1] = hand.y + (H.p.y - hand.y) * k - Math.sin(k * Math.PI) * (H.state === 'flying' ? 0.2 : 0.6); lpos[i * 3 + 2] = hand.z + (H.p.z - hand.z) * k; }
      lgeo.attributes.position.needsUpdate = true;
    }
    return ev;
  }
  const hookApi = {
    get state() { return H.state; }, get power() { return H.power; }, get item() { return H.item; },
    charge() { if (H.state === 'idle') { H.state = 'charging'; H.power = 0; } },
    throw(from, dir) { if (H.state !== 'charging') return; const sp = 6 + H.power * 12; H.p.copy(from); H.v.set(dir.x * sp, Math.max(0.2, dir.y + 0.35) * sp, dir.z * sp); H.state = 'flying'; },
    // termina o lançamento: entrega o item puxado (se houver) e volta ao estado inicial
    finish() { const it = H.item; if (it) give(it); H.item = null; H.state = 'idle'; return it; },
    collect: it => give(it), // a rede pegou
    cancel() { if (H.item) H.item.hooked = false; H.item = null; H.state = 'idle'; hook.visible = line.visible = false; },
  };
  return { updateRaft, partWorld, updateFloat, updateHook, hook: hookApi, items, collect: give, get deckY() { return deckY; } };
}
