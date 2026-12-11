// Jangada: regras puras (sem three.js), testadas em test/raft.test.js.
// Grade de fundações (i, j) em coordenadas locais da jangada; peças (vela, âncora, baú, fogueira) ficam sobre uma fundação.
// Física simples e jogável: vela empurra na direção para onde aponta (mais com vento a favor), remo dá impulso,
// âncora segura, correnteza arrasta devagar e a jangada encalha em terra.

export const TILE = 1.5;
export const DECK = 0.3;                 // altura do deck acima do nível do mar
export const MAX_SPEED = 3.2;            // m/s
export const PART_LIMIT = { sail: 1, anchor: 1 };
export const key = (i, j) => `${i},${j}`;

export function newRaft(x, z, yaw = 0) {
  return { x, z, yaw, vx: 0, vz: 0, w: 0, anchored: false, sail: { open: false, angle: yaw }, tiles: [[0, 0]], parts: [] };
}
const has = (r, i, j) => r.tiles.some(([a, b]) => a === i && b === j);
export const partAt = (r, i, j) => r.parts.find(p => p.i === i && p.j === j);

export function canAddTile(r, i, j) {
  if (has(r, i, j)) return { ok: false, msg: 'Já tem fundação aqui' };
  if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => has(r, i + di, j + dj))) return { ok: false, msg: 'Encoste numa fundação' };
  if (r.tiles.length >= 48) return { ok: false, msg: 'Jangada no tamanho máximo' };
  return { ok: true };
}
export function addTile(r, i, j) { const c = canAddTile(r, i, j); if (c.ok) r.tiles.push([i, j]); return c; }

// tirar uma fundação não pode partir a jangada em dois pedaços nem deixar peça no ar
export function canRemoveTile(r, i, j) {
  if (!has(r, i, j)) return { ok: false, msg: 'Não há fundação' };
  if (r.tiles.length === 1) return { ok: false, msg: 'É a última fundação' };
  if (partAt(r, i, j)) return { ok: false, msg: 'Retire a peça de cima antes' };
  const rest = r.tiles.filter(([a, b]) => !(a === i && b === j)), seen = new Set([key(...rest[0])]), q = [rest[0]];
  while (q.length) {
    const [a, b] = q.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(a + di, b + dj);
      if (!seen.has(k) && rest.some(([x, y]) => x === a + di && y === b + dj)) { seen.add(k); q.push([a + di, b + dj]); }
    }
  }
  return seen.size === rest.length ? { ok: true } : { ok: false, msg: 'Partiria a jangada' };
}
export function removeTile(r, i, j) { const c = canRemoveTile(r, i, j); if (c.ok) r.tiles = r.tiles.filter(([a, b]) => !(a === i && b === j)); return c; }

export function canPlacePart(r, type, i, j) {
  if (!has(r, i, j)) return { ok: false, msg: 'Coloque sobre uma fundação' };
  if (partAt(r, i, j)) return { ok: false, msg: 'Espaço ocupado' };
  if (PART_LIMIT[type] && r.parts.filter(p => p.type === type).length >= PART_LIMIT[type]) return { ok: false, msg: 'Só cabe uma por jangada' };
  return { ok: true };
}
export function placePart(r, type, i, j, extra = {}) {
  const c = canPlacePart(r, type, i, j);
  if (c.ok) r.parts.push({ type, i, j, rot: 0, ...extra });
  return c;
}
export function removePart(r, i, j) {
  const p = partAt(r, i, j);
  if (!p) return null;
  r.parts = r.parts.filter(q => q !== p);
  if (p.type === 'anchor') r.anchored = false;
  if (p.type === 'sail') r.sail.open = false;
  return p;
}

// local (i, j em metros) <-> mundo; mesma convenção do rotation.y do three.js
export function toWorld(r, lx, lz) {
  const c = Math.cos(r.yaw), s = Math.sin(r.yaw);
  return { x: r.x + c * lx + s * lz, z: r.z - s * lx + c * lz };
}
export function toLocal(r, x, z) {
  const dx = x - r.x, dz = z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
  return { x: c * dx - s * dz, z: s * dx + c * dz };
}
// (i, j) da fundação sob um ponto do mundo, ou null
export function tileAt(r, x, z, margin = 0) {
  const l = toLocal(r, x, z), i = Math.round(l.x / TILE), j = Math.round(l.z / TILE);
  if (!has(r, i, j)) return null;
  if (Math.abs(l.x - i * TILE) > TILE / 2 + margin || Math.abs(l.z - j * TILE) > TILE / 2 + margin) return null;
  return [i, j];
}

// vento do dia: direção e força determinísticas
export function windAt(hours) {
  const d = Math.floor(hours / 24), h = (Math.imul(d + 11, 2654435761) >>> 0) / 4294967296, g = (Math.imul(d + 3, 1597334677) >>> 0) / 4294967296;
  return { angle: h * Math.PI * 2, strength: 0.6 + g * 0.9 };
}
// direção (x, z) para onde algo de "yaw" aponta (frente = -z local, como a câmera)
export const forward = yaw => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

// avança a física: inputs = { paddle: {x,z} impulso, current: {x,z}, wind: {angle, strength} }
// isLand(x, z) diz se aquele ponto é terra (encalha). Devolve { moved, grounded }.
export function step(r, dt, { paddle = null, current = { x: 0, z: 0 }, wind = { angle: 0, strength: 0 }, isLand = () => false } = {}) {
  if (paddle) { r.vx += paddle.x; r.vz += paddle.z; }
  const sail = r.parts.find(p => p.type === 'sail');
  if (r.sail.open && sail) {
    const f = forward(r.sail.angle), wf = forward(wind.angle);
    const along = Math.max(0, f.x * wf.x + f.z * wf.z);    // vento a favor ajuda; contra não empurra
    const push = (0.35 + 1.1 * along * wind.strength) * Math.min(1.6, 1 + r.tiles.length * 0.04) / (1 + r.tiles.length * 0.05) * (sail.tier === 2 ? 1.6 : 1); // vela de bambu
    r.vx += f.x * push * dt; r.vz += f.z * push * dt;
    // a proa vira devagar para a direção da vela
    let d = r.sail.angle - r.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    r.w += d * 0.25 * dt;
  }
  if (!r.anchored) { r.vx += current.x * 0.25 * dt; r.vz += current.z * 0.25 * dt; }
  const drag = r.anchored ? 3 : 0.35;
  r.vx -= r.vx * Math.min(1, drag * dt); r.vz -= r.vz * Math.min(1, drag * dt); r.w -= r.w * Math.min(1, 1.2 * dt);
  const cap = MAX_SPEED * (sail?.tier === 2 ? 1.4 : 1), sp = Math.hypot(r.vx, r.vz); if (sp > cap) { r.vx *= cap / sp; r.vz *= cap / sp; }
  const nx = r.x + r.vx * dt, nz = r.z + r.vz * dt, nyaw = r.yaw + r.w * dt;
  const probe = { ...r, x: nx, z: nz, yaw: nyaw };
  // encalha só se alguma fundação ENTRA em terra: dá para sair remando de um banco de areia
  const grounded = r.tiles.some(([i, j]) => { const p = toWorld(probe, i * TILE, j * TILE), o = toWorld(r, i * TILE, j * TILE); return isLand(p.x, p.z) && !isLand(o.x, o.z); });
  if (grounded) { r.vx = r.vz = r.w = 0; return { moved: 0, grounded: true }; }
  const moved = Math.hypot(nx - r.x, nz - r.z);
  r.x = nx; r.z = nz; r.yaw = nyaw;
  return { moved, grounded: false };
}
