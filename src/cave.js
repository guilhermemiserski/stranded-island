// Interior da caverna: piso e teto como dois "lençóis" de altura que se fecham nas paredes,
// estalactites/estalagmites instanciadas, lago subterrâneo e a luz da saída.
import * as THREE from 'three';
import * as W from './world.js';
import * as V from './visuals.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function sheet(fn, ceiling) {
  const X0 = -30, X1 = 26, Z0 = -58, Z1 = 9, STEP = 0.7;
  const nx = Math.round((X1 - X0) / STEP) + 1, nz = Math.round((Z1 - Z0) / STEP) + 1;
  const pos = new Float32Array(nx * nz * 3), splat = new Float32Array(nx * nz * 4), col = new Float32Array(nx * nz * 3), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = W.CAVE.ox + X0 + i * STEP, z = W.CAVE.oz + Z0 + j * STEP, s = W.caveSdf(x, z);
    pos.set([x, fn(x, z), z], k * 3);
    const wall = smooth(-1.8, -0.3, s);
    splat.set(ceiling ? [0, 0, 1, 0] : [0, 0, 0.45 + 0.55 * wall, 0.55 * (1 - wall)], k * 4);
    const v = (ceiling ? 0.75 : 0.95) * (0.85 + 0.3 * W.fbm(x / 5, z / 5));
    col.set([v, v * 0.95, v * 0.88], k * 3);
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (ceiling) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildCave(TEX, HEIGHT_TEX) {
  const group = new THREE.Group();
  const mat = V.terrainMaterial(TEX);
  const floor = new THREE.Mesh(sheet(W.caveFloor, false), mat), ceil = new THREE.Mesh(sheet(W.caveCeil, true), mat);
  floor.receiveShadow = ceil.receiveShadow = true;
  group.add(floor, ceil);

  // estalactites (teto) e estalagmites (piso)
  const rockMat = new THREE.MeshStandardMaterial({ map: TEX.rock, color: 0x9a948a, roughness: 0.9 });
  const cone = new THREE.ConeGeometry(0.35, 1, 7, 2);
  const N = 90, tites = new THREE.InstancedMesh(cone, rockMat, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let k = 0, seed = 11;
  const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2654435761) + 0x6D2B79F5 | 0) >>> 0) / 4294967296;
  for (let tries = 0; k < N && tries < 3000; tries++) {
    const x = W.CAVE.ox - 28 + rnd() * 52, z = W.CAVE.oz - 56 + rnd() * 62;
    if (W.caveSdf(x, z) > -1.4) continue;
    const up = k % 3 === 2, len = up ? 0.4 + rnd() * 0.9 : 0.6 + rnd() * 1.8, w = 0.5 + rnd() * 0.8;
    if (up && (W.caveWater(x, z) || Math.hypot(x - W.CAVE_ENTRY.x, z - W.CAVE_ENTRY.z) < 3)) continue;
    const y = up ? W.caveFloor(x, z) + len / 2 - 0.05 : W.caveCeil(x, z) - len / 2 + 0.1;
    q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), up ? 0 : Math.PI);
    m.compose(p.set(x, y, z), q, sc.set(w, len, w)); tites.setMatrixAt(k++, m);
  }
  tites.count = k; tites.computeBoundingSphere();
  group.add(tites);

  // lago subterrâneo
  const pool = new THREE.Mesh(new THREE.CircleGeometry(W.CAVE_POOL.r + 0.4, 40).rotateX(-Math.PI / 2).translate(W.CAVE_POOL.x, W.CAVE_POOL_Y, W.CAVE_POOL.z),
    V.waterMaterial(HEIGHT_TEX, { wave: 0.02, deep: 0x03161d, shallow: 0x0e5a63 }));
  pool.renderOrder = 1;
  group.add(pool);

  // luz do dia na saída: um "buraco" brilhante + feixe suave
  const ex = W.CAVE_EXIT, ey = W.caveFloor(ex.x, ex.z);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4), new THREE.MeshBasicMaterial({ color: 0xfff1d0, fog: false }));
  glow.position.set(ex.x, ey + 2, ex.z + 1.4);
  glow.rotation.y = Math.PI;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, 7, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.rotation.x = -Math.PI / 2.4; beam.position.set(ex.x, ey + 1.6, ex.z - 2.5);
  group.add(glow, beam);
  return group;
}
