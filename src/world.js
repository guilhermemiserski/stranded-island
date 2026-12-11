// Geração determinística da ilha (sem three.js). x = leste, z = sul, norte = -z.
import { mulberry32 } from './logic.js';

export const SEA = 1.15;
export const TERRAIN_SIZE = 440; // malha; a ilha em si fica em ~400 m de diâmetro
export const LAKE = { x: 28, z: -28, r: 24, level: 9.5 };
export const BASE = { x: 18, z: 100, r: 15 };
export const RIDGE = { x: -15, z: -125 };
const RIVER_PTS = [[44, -12], [62, 12], [82, 40], [104, 68], [126, 96], [146, 122], [166, 146], [186, 170]];

// ---------- ruído ----------
function hash(i, j) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z) {
  let s = 0, amp = 1, f = 1, n = 0;
  for (let o = 0; o < 4; o++) { s += vnoise(x * f, z * f) * amp; n += amp; amp *= 0.5; f *= 2; }
  return s / n;
}
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const gauss = (d, w) => Math.exp(-((d / w) ** 2));

// ---------- formato ----------
function islandR(a) {
  const c = Math.cos(a), s = Math.sin(a);
  const r = 165 + 16 * Math.sin(3 * a + 1) + 10 * Math.sin(5 * a + 2) + 26 * (fbm(c * 1.6 + 5, s * 1.6 + 5) - 0.5)
    - 58 * gauss(angDiff(a, 0.1), 0.2)      // enseada leste
    + 18 * gauss(angDiff(a, Math.PI / 2), 0.45); // praia sul mais larga
  return Math.min(195, r);
}
// metros até a costa (positivo = terra adentro)
export const coastDist = (x, z) => islandR(Math.atan2(z, x)) - Math.hypot(x, z);

// ilhotas e pilares de pedra a sudoeste, de frente para o pôr do sol: [x, z, raio, altura]
export const ISLETS = [[-192, 80, 11, 6], [-204, 36, 7, 4], [-180, 150, 6, 3.2]];
export const SEA_STACKS = [[-174, 100, 1.8, 13], [-184, 60, 2.4, 16], [-166, 130, 1.4, 9], [-158, 82, 1.1, 6], [-196, 112, 1.6, 10]];
// Lagoa Azul: praia a oeste com mar raso e largo (água turquesa até longe)
export const LAGOON_A = -2.75;
// buraco azul: poço fundo no meio da lagoa (mergulho, ostras e corais)
export const REEF = { x: Math.cos(LAGOON_A) * 195, z: Math.sin(LAGOON_A) * 195, r: 11 };
function baseHeight(x, z) {
  const t = coastDist(x, z);
  if (t < 0) {
    const lag = gauss(angDiff(Math.atan2(z, x), LAGOON_A), 0.22); // só muda o fundo do mar: nós em terra continuam iguais
    let h = Math.max(SEA - 16, SEA - 0.4 + t * 0.09 * (1 - 0.8 * lag) + (vnoise(x / 14, z / 14) - 0.5) * 0.6 * (1 - 0.6 * lag));
    const dr = Math.hypot(x - REEF.x, z - REEF.z);
    if (dr < REEF.r * 2.2) h -= 7.5 * Math.exp(-((dr / REEF.r) ** 4)) - 0.5 * Math.exp(-(((dr - REEF.r * 1.3) / 3) ** 2)); // poço + borda de coral
    for (const [ix, iz, r, ih] of ISLETS) {
      const d = Math.hypot(x - ix, z - iz);
      if (d < r * 2.4) h = Math.max(h, SEA - 2.5 + (ih + 2.5) * Math.exp(-((d / r) ** 2)) + (vnoise(x / 3, z / 3) - 0.5) * 0.8);
    }
    return h;
  }
  let h = SEA - 0.4 + Math.min(t, 18) / 18 * 2.2;
  const inl = Math.max(0, t - 14);
  h += (1 - Math.exp(-inl / 40)) * 10;
  h += (fbm(x / 55 + 3, z / 55 + 7) - 0.45) * 16 * smooth(10, 60, t);
  h += mountainH(x, z) * smooth(0, 30, t);
  h += (vnoise(x / 9, z / 9) - 0.5) * 0.8 * smooth(4, 20, t);
  return h;
}

// ---------- Serra do Norte ----------
// três picos numa crista leste-oeste (o principal no meio), face norte em penhasco sobre o mar,
// encostas em patamares (terraços com campinho e paredões entre eles) e uma trilha em zigue-zague pela face sul.
export const PEAKS = [ // x, z, altura, raio leste-oeste, raio sul (o norte é mais curto = penhasco)
  [-15, -125, 54, 30, 44], [-64, -110, 30, 20, 17], [36, -138, 38, 22, 17],
];
export const TRAIL = [[-4, -58], [-22, -76], [-30, -84], [4, -90], [-30, -99], [4, -106], [-30, -113], [-15, -125]];
function massif(x, z) {
  let m = 0;
  for (const [px, pz, ph, rx, rz] of PEAKS) { const ez = z < pz ? Math.min(rz * 0.62, 17) : rz; m = Math.max(m, ph * Math.exp(-(((x - px) / rx) ** 2) - (((z - pz) / ez) ** 2))); } // max: selas e arestas entre os picos
  const dx = x - RIDGE.x, dz = z - RIDGE.z;
  return Math.max(m, 20 * Math.exp(-((dx / 80) ** 2) - ((dz / (dz < 0 ? 30 : 48)) ** 2))); // sopé largo (mata sobe a serra)
}
const TRAIL_ACC = [0]; for (let i = 1; i < TRAIL.length; i++) TRAIL_ACC.push(TRAIL_ACC[i - 1] + Math.hypot(TRAIL[i][0] - TRAIL[i - 1][0], TRAIL[i][1] - TRAIL[i - 1][1]));
// d = distância até a trilha; s = 0 no pé, 1 no topo
export function trailInfo(x, z) {
  if (z > -50 || z < -132 || x < -50 || x > 10) return { d: 99, s: 0 };
  let b = 99, s = 0;
  for (let i = 0; i < TRAIL.length - 1; i++) {
    const [ax, az] = TRAIL[i], [bx, bz] = TRAIL[i + 1], vx = bx - ax, vz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz))), d = Math.hypot(x - ax - vx * u, z - az - vz * u);
    if (d < b) { b = d; s = (TRAIL_ACC[i] + u * (TRAIL_ACC[i + 1] - TRAIL_ACC[i])) / TRAIL_ACC[TRAIL.length - 1]; }
  }
  return { d: b, s };
}
export const trailDist = (x, z) => trailInfo(x, z).d;
const TRAIL_M0 = massif(TRAIL[0][0], TRAIL[0][1]);
function mountainH(x, z) {
  if (z > 0 || z < -200) return 0;
  const m = massif(x, z);
  if (m < 0.05) return 0;
  const S = 6.5, f = m / S, fl = Math.floor(f), fr = f - fl; // patamares: plano por ~60% de cada degrau, depois sobe
  const terr = (fl + smooth(0.45, 0.95, fr)) * S;
  const tmask = smooth(8, 16, m) * smooth(0.3, 0.55, fbm(x / 38 + 21, z / 38 - 9)); // nem toda encosta vira degrau
  const ridged = 1 - Math.abs(2 * fbm(x / 16 + 7, z / 16 + 3) - 1); // arestas e fendas
  let h = lerp(m, terr, 0.85 * tmask) + (ridged - 0.55) * 9 * smooth(10, 34, m) + (fbm(x / 18, z / 18) - 0.5) * 8 * smooth(2, 12, m);
  const [px, pz, ph] = PEAKS[0], tr = trailInfo(x, z); // trilha: rampa contínua do pé ao topo, cortada na encosta (sem degraus nem pedregulho)
  if (tr.d < 5) h = lerp(h, lerp(TRAIL_M0, ph + 1.5, tr.s), smooth(5, 1.8, tr.d));
  const dp = Math.hypot(x - px, z - pz); // topo aplainado: mirante
  if (dp < 9) h = lerp(h, ph + 1.5, smooth(9, 4.5, dp));
  return h;
}

// ---------- rio ----------
const segLen = []; let riverLen = 0;
for (let i = 0; i < RIVER_PTS.length - 1; i++) {
  const [ax, az] = RIVER_PTS[i], [bx, bz] = RIVER_PTS[i + 1];
  segLen.push(Math.hypot(bx - ax, bz - az)); riverLen += segLen[i];
}
export function riverInfo(x, z) {
  let best = 1e9, bs = 0, acc = 0;
  for (let i = 0; i < segLen.length; i++) {
    const [ax, az] = RIVER_PTS[i], [bx, bz] = RIVER_PTS[i + 1];
    const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz;
    const u = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
    const d = Math.hypot(x - ax - vx * u, z - az - vz * u);
    if (d < best) { best = d; bs = (acc + u * segLen[i]) / riverLen; }
    acc += segLen[i];
  }
  return { d: best, s: bs };
}
export function riverPoint(s) {
  let dist = s * riverLen;
  for (let i = 0; i < segLen.length; i++) {
    if (dist <= segLen[i] || i === segLen.length - 1) {
      const [ax, az] = RIVER_PTS[i], [bx, bz] = RIVER_PTS[i + 1], u = dist / segLen[i];
      return { x: ax + (bx - ax) * u, z: az + (bz - az) * u, tx: (bx - ax) / segLen[i], tz: (bz - az) / segLen[i] };
    }
    dist -= segLen[i];
  }
}
// onde o rio encontra o mar
export const RIVER_END = (() => {
  for (let s = 0.2; s <= 1; s += 0.005) { const p = riverPoint(s); if (baseHeight(p.x, p.z) < SEA + 0.2) return s; }
  return 1;
})();
export const riverY = s => lerp(LAKE.level - 0.3, SEA + 0.05, Math.min(1, s / RIVER_END));
const RIVER_W = 3.6;

function shaped(x, z) {
  let h = baseHeight(x, z);
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (dl < LAKE.r) h = Math.min(h, LAKE.level - 0.4 - 3.2 * (1 - (dl / LAKE.r) ** 2));
  else if (dl < LAKE.r + 14) h = Math.max(h, lerp(h, LAKE.level + 0.5, 1 - (dl - LAKE.r) / 14));
  const r = riverInfo(x, z);
  if (r.s < RIVER_END + 0.02 && r.d < RIVER_W + 5) {
    const y = riverY(r.s);
    if (r.d < RIVER_W) h = Math.min(h, y - 0.15 - 0.9 * (1 - (r.d / RIVER_W) ** 2));
    else h = Math.max(h, lerp(h, y + 0.35, 1 - (r.d - RIVER_W) / 5));
  }
  return h;
}
// ---------- cachoeira: paredão em ferradura, poço fundo embaixo e gruta atrás da queda ----------
// Referencial local: u = do centro do poço para o paredão (lado oposto ao lago), v = lateral; th = ângulo (0 = a queda).
// O terreno guarda só as alturas de jogo (poço, beirada, chão da gruta, platô no alto); o paredão é uma malha de rocha (main.js).
const FA = -2.0, FD = { x: Math.cos(FA), z: Math.sin(FA) };
export const FALLS = { a: FA, cx: LAKE.x + FD.x * (LAKE.r + 4), cz: LAKE.z + FD.z * (LAKE.r + 4), R0: 5.5, top: LAKE.level + 8, floor: LAKE.level + 0.5,
  grotto: { th: 0.45, depth: 3.5, ceil: LAKE.level + 4.1 }, thMax: 1.75, cap: 5.8 };
FALLS.chY = FALLS.top - 2.4; // nível do canal do riacho no platô (água, fundo e teto da gruta)
export function fallsLocal(x, z) { const dx = x - FALLS.cx, dz = z - FALLS.cz, u = dx * FD.x + dz * FD.z, v = -dx * FD.z + dz * FD.x; return { u, v, r: Math.hypot(u, v), th: Math.atan2(v, u) }; }
export const fallsWorld = (u, v) => ({ x: FALLS.cx + FD.x * u - FD.z * v, z: FALLS.cz + FD.z * u + FD.x * v });
export const fallsTop = th => lerp(FALLS.top, LAKE.level + 1.1, smooth(0.9, FALLS.thMax, Math.abs(th))); // paredão baixa nas pontas
// riacho que desce da serra: nasce entre pedras num degrau da encosta e faz curvas até o canal do platô
export const SPRING_U = 46;
export const streamV = u => Math.sin((u - 14) * 0.28) * 1.6 * smooth(FALLS.R0 + 12, FALLS.R0 + 18, u);
function streamGroove(x, z) { // sulco raso onde a água corre (a água não "flutua" sobre o morro)
  const { u, v } = fallsLocal(x, z);
  if (u < FALLS.R0 + 14 || u > SPRING_U + 1.5) return 0; // no platô o canal já é cavado
  const dv = Math.abs(v - streamV(u));
  return dv < 1.5 ? 0.4 * (1 - (dv / 1.5) ** 2) * smooth(SPRING_U + 1.5, SPRING_U - 0.5, u) : 0;
}
function fallsShape(x, z, h) { return fallsShape0(x, z, h) - streamGroove(x, z); }
function fallsShape0(x, z, h) {
  const F = FALLS, { u, v, r, th } = fallsLocal(x, z), at = Math.abs(th);
  if (r > F.R0 + 20) return h;
  if (r < F.R0 - 1.6) return Math.min(h, lerp(LAKE.level - 3, LAKE.level - 0.6, smooth(F.R0 - 3.5, F.R0 - 1.6, r))); // poço
  if (at > F.thMax) return h;
  const back = F.R0 + (at < F.grotto.th + 0.3 ? F.grotto.depth + 0.2 : 1.7);
  if (r < back) return F.floor; // beirada ao pé do paredão e chão da gruta
  const ext = lerp(18, 6, at / F.thMax), top = fallsTop(th);
  const y = Math.max(h, Math.min(lerp(F.floor, top, smooth(back, back + 1.7, r)), lerp(top, h, smooth(back + 2, F.R0 + ext, r))));
  return Math.abs(v) < 1.5 && u > 0 && u < F.R0 + 14 ? Math.min(y, lerp(F.chY - 0.15, y, smooth(F.R0 + 10, F.R0 + 14, u))) : y; // canal do riacho até o lábio
}
// teto da gruta: quem anda lá em cima pisa na rocha (o terreno embaixo é o chão da gruta)
export function fallsRoof(x, z, y) {
  const F = FALLS, { r, th } = fallsLocal(x, z);
  return Math.abs(th) < F.grotto.th + 0.3 && r > F.R0 - 0.6 && r < F.R0 + F.cap && y > F.grotto.ceil + 1 ? (Math.abs(fallsLocal(x, z).v) < 1.5 ? F.chY - 0.15 : fallsTop(th)) : null;
}
// dentro da rocha do paredão (a pé, embaixo): não passa
export function fallsSolid(x, z, y) {
  const F = FALLS, { r, th } = fallsLocal(x, z), at = Math.abs(th);
  if (at > F.thMax || r < F.R0 - 0.1 || r > F.R0 + F.cap || y > fallsTop(th) - 1.2) return false;
  return !(at < F.grotto.th && r < F.R0 + F.grotto.depth - 0.3);
}
// geração de nós com o terreno antigo: os índices dos saves e do mundo online não mudam (nós dentro da cachoeira somem no main)
let legacy = false;
export const setLegacyTerrain = v => { legacy = v; };
let baseH = null;
export function heightAt(x, z) {
  let h = shaped(x, z);
  if (!legacy) h = fallsShape(x, z, h);
  const db = Math.hypot(x - BASE.x, z - BASE.z);
  if (db < BASE.r + 8) { baseH ??= shaped(BASE.x, BASE.z); h = lerp(h, baseH, smooth(BASE.r + 8, BASE.r, db)); }
  if (Math.abs(x - PALMS.x) < PALMS.ext && Math.abs(z - PALMS.z) < PALMS.ext) h = Math.max(h, palmInfo(x, z).h); // ilha 2 (longe: não muda a ilha principal)
  for (const I of ISLES) if (Math.abs(x - I.x) < I.ext && Math.abs(z - I.z) < I.ext) h = Math.max(h, isleInfo(I, x, z).h); // ilhas 3–6
  return h;
}

// ---------- Ilhas 3–6: cada uma com uma forma ----------
// hill = morro de mata; ring = atol (anel de areia com laguna); cliff = penhascos; flat = ilhota baixa da estação
export const ISLES = [
  { id: 'wild', name: 'Ilha Selvagem', icon: '🌳', x: 480, z: -640, a: -0.5, A: 80, B: 62, peak: 24, type: 'hill' },
  { id: 'atoll', name: 'Atol de Coral', icon: '🪸', x: 640, z: 380, a: 0, A: 78, B: 70, peak: 1.5, type: 'ring' },
  { id: 'rocky', name: 'Ilha Rochosa', icon: '⛰️', x: -420, z: -760, a: 1.0, A: 58, B: 44, peak: 30, type: 'cliff' },
  { id: 'station', name: 'Estação abandonada', icon: '📡', x: 300, z: 1050, a: 0.3, A: 30, B: 22, peak: 2.5, type: 'flat' },
];
for (const I of ISLES) I.ext = Math.round(Math.max(I.A, I.B) * 1.9 + 40);
export function isleInfo(I, x, z) {
  const dx = x - I.x, dz = z - I.z, c = Math.cos(I.a), sn = Math.sin(I.a);
  const u = c * dx + sn * dz, v = -sn * dx + c * dz;
  const wob = 1 + (vnoise(u / 28 + I.x * 0.01, v / 28 + 7) - 0.5) * (I.type === 'cliff' ? 0.55 : 0.3);
  const e = Math.hypot(u / (I.A * wob), v / (I.B * wob)), n = fbm(x / 20 + 40, z / 20) - 0.5;
  const shelf = SEA - 0.4 - (e - 1) * I.B * (I.type === 'cliff' ? 0.3 : 0.12);
  let h;
  if (I.type === 'ring') { const r = Math.abs(e - 0.85); h = r < 0.12 ? SEA - 0.3 + (1 - r / 0.12) * I.peak + n * 0.4 : e < 0.85 ? SEA - 0.8 - (1 - Math.min(e, 0.73) / 0.73) * 3.5 : shelf; }
  else if (e >= 1) h = shelf;
  else if (I.type === 'hill') h = SEA - 0.4 + (1 - e) ** 0.8 * I.peak + n * 3 * (1 - e);
  else if (I.type === 'cliff') { // paredões recortados, com uma encosta (rampa) do lado +u para subir
    const ramp = smooth(0.55, 0.2, Math.abs(Math.atan2(v / I.B, u / I.A))), jag = (fbm(x / 7 + 3, z / 7) - 0.5) * 7 * smooth(1, 0.82, e);
    h = SEA - 0.4 + lerp(smooth(1, 0.8, e) * I.peak * (0.7 + 0.3 * (1 - e)) + jag, (1 - e) ** 0.9 * I.peak, ramp) + n * 4 * (1 - e);
  }
  else h = SEA + 0.3 + smooth(1, 0.85, e) * I.peak + n * 0.3;
  return { u, v, e, h: Math.max(h, SEA - 18) };
}
export const isleLocal = (I, u, v) => { const c = Math.cos(I.a), sn = Math.sin(I.a); return { x: I.x + c * u - sn * v, z: I.z + sn * u + c * v }; };
// perto de alguma ilha distante (limites de nado/jangada)
export const nearIsle = (x, z) => nearPalms(x, z) || ISLES.some(I => Math.hypot(x - I.x, z - I.z) < Math.max(I.A, I.B) + 130);

// ---------- Ilha das Palmeiras (ilha 2): baixa e alongada, banco de areia apontando para a ilha principal ----------
export const PALMS = { x: -560, z: -170, a: 0.4, A: 95, B: 36, ext: 230, id: 'palms', name: 'Ilha das Palmeiras' };
// u, v: coordenadas ao longo e através da ilha; e < 1 = terra; h = altura
export function palmInfo(x, z) {
  const dx = x - PALMS.x, dz = z - PALMS.z, c = Math.cos(PALMS.a), sn = Math.sin(PALMS.a);
  const u = c * dx + sn * dz, v = -sn * dx + c * dz;
  const wob = 1 + (vnoise(u / 30 + 50, v / 30 + 7) - 0.5) * 0.35;
  const e = Math.hypot(u / (PALMS.A * wob), v / (PALMS.B * wob));
  let h = e < 1 ? SEA - 0.4 + (1 - e) ** 0.7 * 7.5 + (fbm(x / 22 + 40, z / 22) - 0.5) * 1.6 * (1 - e)
                : SEA - 0.4 - (e - 1) * PALMS.B * 0.11; // plataforma rasa em volta: água turquesa larga
  const su = u - PALMS.A * 1.22, sv = v + 6, eb = Math.hypot(su / 34, sv / 9); // banco de areia
  if (eb < 1.4) h = Math.max(h, SEA - 0.35 + (1 - eb) * 0.75);
  return { u, v, e, eb, h: Math.max(h, SEA - 16) };
}
const palmLocal = (u, v) => { const c = Math.cos(PALMS.a), sn = Math.sin(PALMS.a); return { x: PALMS.x + c * u - sn * v, z: PALMS.z + sn * u + c * v }; };
export const SANDBANK = palmLocal(PALMS.A * 1.22, -6);
export const nearPalms = (x, z, r = 0) => Math.hypot(x - PALMS.x, z - PALMS.z) < PALMS.A + 60 + r;
export function slopeAt(x, z) {
  return Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
}

// água no ponto: null em terra seca
export function waterAt(x, z) {
  const h = heightAt(x, z);
  if ((Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r || fallsLocal(x, z).r < FALLS.R0 - 1.4) && h < LAKE.level) return { kind: 'fresh', surface: LAKE.level, depth: LAKE.level - h, x, z };
  const r = riverInfo(x, z);
  if (r.s < RIVER_END && r.d < RIVER_W) { const y = riverY(r.s); if (h < y) return { kind: 'fresh', surface: y, depth: y - h, x, z }; }
  if (h < SEA) return { kind: (x > 95 && Math.abs(z) < 80) || ((nearPalms(x, z) || Math.hypot(x - ISLES[1].x, z - ISLES[1].z) < 150) && SEA - h < 6) ? 'reef' : 'ocean', surface: SEA, depth: SEA - h, x, z };
  return null;
}

function coastPoint(a, inland) {
  const c = Math.cos(a), s = Math.sin(a);
  let d = 40;
  while (d < 230 && heightAt(c * d, s * d) > SEA + 0.15) d += 0.5;
  return { x: c * (d - inland), z: s * (d - inland) };
}
export const SPAWN = coastPoint(Math.PI / 2, 12);
export const SUNSET = coastPoint(2.45, 10);       // acampamento da Praia do Pôr do Sol
export const SUNSET_SHORE = coastPoint(2.45, 0);  // beira d'água (onde começa o píer)
export const WRECK = coastPoint(Math.PI / 2 + 0.06, -5);
export const LAGOON = coastPoint(LAGOON_A, 9);        // rede entre dois postes, de frente para o mar
export const LAGOON_SHORE = coastPoint(LAGOON_A, 0);
export const LIGHTHOUSE = coastPoint(-0.78, 7);      // farol em ruínas no cabo nordeste

// ---------- locais da Fase 1 (só leem o terreno: a geração de nós não muda) ----------
// cachoeira: desce a encosta norte até o lago
// riacho no platô até o lábio do paredão, depois a queda livre (afasta um pouco da rocha) até o poço
export const WATERFALL = (() => {
  const F = FALLS, pts = [], u1 = F.R0 - 0.5, us = [];
  for (let u = SPRING_U; u > F.R0 + F.cap; u -= 1) us.push(u); // na encosta: um ponto por metro (acompanha os degraus)
  for (let i = 0; i <= 8; i++) us.push(F.R0 + F.cap - (F.R0 + F.cap - u1) * i / 8);
  us.forEach((u, i) => {
    const { x, z } = fallsWorld(u, streamV(u));
    const y = u < F.R0 + F.cap ? F.chY : heightAt(x, z) + 0.12; // em cima da gruta: o teto de rocha
    pts.push({ x, z, y: Math.min(y, pts[i - 1]?.y ?? y) }); // água só desce
  });
  const lip = pts.length - 1, y0 = pts[lip].y;
  for (let i = 1; i <= 10; i++) { const t = i / 10, { x, z } = fallsWorld(u1 - 0.9 * t * t, 0); pts.push({ x, z, y: lerp(y0, LAKE.level, t) }); }
  const b = pts[pts.length - 1];
  return { a: F.a, pts, lip, x: b.x, z: b.z, top: pts[0] };
})();
export const GROTTO = fallsWorld(FALLS.R0 + 2, 0); // atrás da queda
export const SPRING = { ...fallsWorld(SPRING_U + 0.6, streamV(SPRING_U)), y: WATERFALL.pts[0].y }; // nascente
// ponto mais alto da serra
export const SUMMIT = { x: PEAKS[0][0], z: PEAKS[0][1], y: heightAt(PEAKS[0][0], PEAKS[0][1]) }; // fim da trilha, no topo aplainado
export const CAMP = { x: 88, z: -58 };                // acampamento abandonado na mata, entre o lago e o farol
export const MANGROVE = riverPoint(RIVER_END - 0.03); // foz do rio
// ilhas do arquipélago vistas no horizonte (Fase 1: só silhueta). id estável para as fases seguintes
export const DISTANT = [
];

export function landmarks() {
  const mouth = riverPoint(RIVER_END - 0.02);
  const cove = coastPoint(0.1, -12);
  return [
    { id: 'wreck', name: 'Naufrágio', x: WRECK.x, z: WRECK.z, r: 22, icon: '⚓' },
    { id: 'base', name: 'Clareira', x: BASE.x, z: BASE.z, r: 18, icon: '🏕️' },
    { id: 'lake', name: 'Lago de água doce', x: LAKE.x, z: LAKE.z, r: LAKE.r + 12, icon: '💧', fish: true },
    { id: 'river', name: 'Foz do rio', x: mouth.x, z: mouth.z, r: 16, icon: '🎣', fish: true },
    { id: 'cove', name: 'Enseada Leste', x: cove.x, z: cove.z, r: 30, icon: '🎣', fish: true },
    { id: 'ridge', name: 'Serra do Norte', x: RIDGE.x, z: RIDGE.z, r: 40, icon: '⛰️' },
    { id: 'cave', name: 'Caverna', x: -42, z: -96, r: 12, icon: '🕳️' },
    { id: 'sunset', name: 'Praia do Pôr do Sol', x: SUNSET.x, z: SUNSET.z, r: 26, icon: '🌅' },
    { id: 'lagoon', name: 'Lagoa Azul', x: LAGOON.x, z: LAGOON.z, r: 24, icon: '🏝️' },
    { id: 'reef', name: 'Buraco Azul', x: REEF.x, z: REEF.z, r: 18, icon: '🤿' },
    { id: 'lighthouse', name: 'Farol em ruínas', x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, r: 22, icon: '🗼' },
    { id: 'waterfall', name: 'Cachoeira', x: WATERFALL.x, z: WATERFALL.z, r: 16, icon: '💦' },
    { id: 'summit', name: 'Mirante do Pico', x: SUMMIT.x, z: SUMMIT.z, r: 10, icon: '🚩' },
    { id: 'camp', name: 'Acampamento abandonado', x: CAMP.x, z: CAMP.z, r: 12, icon: '🏚️' },
    { id: 'mangrove', name: 'Mangue da foz', x: MANGROVE.x, z: MANGROVE.z, r: 22, icon: '🌿', fish: true },
    { id: 'palms', name: 'Ilha das Palmeiras', x: PALMS.x, z: PALMS.z, r: 80, icon: '🌴' },
    { id: 'sandbank', name: 'Banco de areia', x: SANDBANK.x, z: SANDBANK.z, r: 22, icon: '⛵' },
    ...ISLES.map(I => ({ id: I.id, name: I.name, x: I.x, z: I.z, r: Math.max(I.A, I.B) + 10, icon: I.icon })),
  ];
}

// ---------- caverna (interior) ----------
// Fica longe da ilha e bem abaixo do mar: ox/oz deslocam, y é o piso da entrada. Coordenadas locais: -z = mais fundo.
export const CAVE = { ox: 600, oz: 0, y: -140, mouth: { x: -42, z: -96 } };
const CH = [[0, 0, 3.4], [0, -14, 8.5], [-15, -25, 7.5], [13, -29, 6.5], [2, -45, 6]]; // entrada, salão, lago, gruta de cristais, baú
const TUN = [[0, 1, 2.6], [1, 2, 2.8], [1, 3, 2.6], [3, 4, 2.4], [2, 4, 2.2]];
export const CAVE_POOL = { x: -15 + CAVE.ox, z: -25 + CAVE.oz, r: 4.6 };
export const CAVE_ENTRY = { x: CAVE.ox, z: CAVE.oz - 1.5 };
export const CAVE_EXIT = { x: CAVE.ox, z: CAVE.oz + 2.2 };
const segDist = (px, pz, ax, az, bx, bz) => {
  const vx = bx - ax, vz = bz - az, u = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - ax - vx * u, pz - az - vz * u);
};
// distância com sinal até a parede (negativo = dentro)
export function caveSdf(x, z) {
  const lx = x - CAVE.ox, lz = z - CAVE.oz;
  let d = 1e9;
  for (const [cx, cz, r] of CH) d = Math.min(d, Math.hypot(lx - cx, lz - cz) - r);
  for (const [a, b, r] of TUN) d = Math.min(d, segDist(lx, lz, CH[a][0], CH[a][1], CH[b][0], CH[b][1]) - r);
  return d + (vnoise(lx / 2.5 + 40, lz / 2.5) - 0.5) * 1.4;
}
const caveBase = (x, z) => { const lz = z - CAVE.oz; return CAVE.y + Math.min(0, lz) * 0.075 + (vnoise((x - CAVE.ox) / 4, lz / 4) - 0.5) * 0.5; };
const POOL_Y = caveBase(CAVE_POOL.x, CAVE_POOL.z) - 0.35;
export function caveFloor(x, z) {
  let h = caveBase(x, z);
  const dp = Math.hypot(x - CAVE_POOL.x, z - CAVE_POOL.z);
  if (dp < CAVE_POOL.r) h = Math.min(h, POOL_Y - 1.8 * (1 - (dp / CAVE_POOL.r) ** 2) + 0.05);
  const s = caveSdf(x, z);
  return h + (s > -0.9 ? Math.pow(s + 0.9, 1.5) * 3.2 : 0); // paredes sobem
}
export function caveCeil(x, z) {
  const lx = x - CAVE.ox, lz = z - CAVE.oz, s = caveSdf(x, z);
  const big = Math.max(0, 1 - Math.hypot(lx, lz + 14) / 10) * 3; // salão principal mais alto
  return caveBase(x, z) + 4.5 + big + fbm(lx / 6 + 9, lz / 6) * 3 - (s > -1.5 ? (s + 1.5) * 2.4 : 0);
}
export const caveWalkable = (x, z) => caveSdf(x, z) < -0.7;
export function caveWater(x, z) {
  const h = caveFloor(x, z);
  if (Math.hypot(x - CAVE_POOL.x, z - CAVE_POOL.z) < CAVE_POOL.r && h < POOL_Y) return { kind: 'fresh', surface: POOL_Y, depth: POOL_Y - h, x, z };
  return null;
}
export const CAVE_POOL_Y = POOL_Y;
// recursos da caverna (anexados depois dos nós da ilha: índices antigos não mudam)
export function caveNodes(seed = 4242) {
  const rng = mulberry32(seed), out = [];
  const at = (type, ci, n, inset, s0 = 1) => {
    const [cx, cz, r] = CH[ci];
    for (let k = 0, tries = 0; k < n && tries < 300; tries++) {
      const a = rng() * 6.283, d = r - inset - rng() * 1.2, x = CAVE.ox + cx + Math.cos(a) * d, z = CAVE.oz + cz + Math.sin(a) * d;
      if (caveSdf(x, z) > -1 || caveWater(x, z) || out.some(o => Math.hypot(o.x - x, o.z - z) < 1.8)) continue;
      out.push({ type, x, z, y: caveFloor(x, z), rot: rng() * 6.283, s: s0 * (0.85 + rng() * 0.3), hp: null, dep: null }); k++;
    }
  };
  at('ore_iron', 1, 4, 1.5, 1.2); at('ore_iron', 3, 2, 1.4, 1.1); at('ore_iron', 4, 2, 1.4, 1.2);
  at('crystal', 3, 6, 1.2); at('crystal', 2, 2, 1.3); at('crystal', 4, 2, 1.3);
  at('mushroom', 1, 4, 1.2); at('mushroom', 2, 4, 1.0); at('mushroom', 4, 2, 1.2);
  const [bx, bz] = CH[4];
  out.push({ type: 'chest', x: CAVE.ox + bx, z: CAVE.oz + bz - 3, y: caveFloor(CAVE.ox + bx, CAVE.oz + bz - 3), rot: 0, s: 1, hp: null, dep: null });
  return out;
}

// ---------- vegetação / recursos ----------
export function genNodes(seed = 1337) {
  const rng = mulberry32(seed), nodes = [];
  const add = (type, x, z, s = 0.85 + rng() * 0.4) => nodes.push({ type, x, z, y: heightAt(x, z), rot: rng() * 6.283, s, hp: null, dep: null });
  const blocked = (x, z) =>
    Math.hypot(x - BASE.x, z - BASE.z) < BASE.r + 3 || Math.hypot(x - SPAWN.x, z - SPAWN.z) < 4 ||
    Math.hypot(x - WRECK.x, z - WRECK.z) < 9 || Math.hypot(x + 42, z + 96) < 9 || waterAt(x, z) ||
    riverInfo(x, z).d < 6.5 && riverInfo(x, z).s < RIVER_END || trailDist(x, z) < 2.6;

  // kit inicial garantido perto do naufrágio
  const near = (type, n, rMax) => {
    for (let k = 0, tries = 0; k < n && tries < 200; tries++) {
      const a = rng() * 6.283, r = 5 + rng() * rMax, x = SPAWN.x + Math.cos(a) * r, z = SPAWN.z + Math.sin(a) * r;
      if (heightAt(x, z) > SEA + 0.25 && !blocked(x, z)) { add(type, x, z, 1); k++; }
    }
  };
  near('stick', 10, 22); near('pebble', 10, 22); near('bush', 5, 26);

  for (let gx = -200; gx < 200; gx += 4) for (let gz = -200; gz < 200; gz += 4) {
    const x = gx + rng() * 3, z = gz + rng() * 3, roll = rng();
    const h = heightAt(x, z), t = coastDist(x, z);
    if (h < SEA + 0.25) {
      if (x > 95 && Math.abs(z) < 80 && h > SEA - 1.2 && roll < 0.05) add('rock', x, z); // rochas de maré
      continue;
    }
    if (t < -2 || blocked(x, z)) continue;
    const sl = slopeAt(x, z), forest = fbm(x / 48 + 11, z / 48 - 4);
    if (sl > 0.55 || h > 40) { if (roll < 0.06) add('rock', x, z, 1 + rng() * 0.9); continue; }
    if (t < 34 && h < 7) {
      if (roll < 0.045) add('palm', x, z);
      else if (roll < 0.055) add('pebble', x, z, 1);
      else if (roll < 0.064) add('stick', x, z, 1);
      else if (roll < 0.075) add('bush', x, z);
      continue;
    }
    const dense = forest > 0.47 ? 0.2 : 0.035;
    if (roll < dense) add('tree', x, z);
    else if (roll < dense + 0.022) add('bush', x, z);
    else if (roll < dense + 0.034) add('berry', x, z);
    else if (roll < dense + 0.044 + (z < -60 ? 0.03 : 0)) add('rock', x, z, 0.8 + rng() * 0.6);
    else if (roll < dense + 0.05 + (z < -60 ? 0.03 : 0)) add('stick', x, z, 1);
  }
  // frutas silvestres: passada à parte (rng próprio) para não mudar os índices dos nós de saves antigos
  const r2 = mulberry32(seed + 77);
  const wild = (type, n, test) => {
    for (let k = 0, tries = 0; k < n && tries < 4000; tries++) {
      const x = (r2() - 0.5) * 380, z = (r2() - 0.5) * 380, h = heightAt(x, z);
      if (h < SEA + 0.4 || blocked(x, z) || slopeAt(x, z) > 0.45 || !test(x, z, h)) continue;
      nodes.push({ type, x, z, y: h, rot: r2() * 6.283, s: 0.9 + r2() * 0.3, hp: null, dep: null }); k++;
    }
  };
  wild('wild_pineapple', 14, (x, z, h) => coastDist(x, z) > 14 && coastDist(x, z) < 45 && h < 9);
  wild('wild_banana', 12, (x, z) => fbm(x / 48 + 11, z / 48 - 4) > 0.47 && Math.hypot(x - LAKE.x, z - LAKE.z) > 30);
  wild('wild_mango', 10, (x, z) => { const d = Math.hypot(x - LAKE.x, z - LAKE.z); return d > LAKE.r + 6 && d < LAKE.r + 40; });
  wild('wild_watermelon', 10, (x, z) => { const r = riverInfo(x, z); return r.s < RIVER_END && r.d > 6.5 && r.d < 16; });
  return nodes;
}

// ---------- mais vegetação, árvores da mata e garrafas (anexado depois da caverna) ----------
export function extraNodes(seed = 9001) {
  const rng = mulberry32(seed), out = [];
  const free = (x, z) => !waterAt(x, z) && Math.hypot(x - BASE.x, z - BASE.z) > BASE.r + 3 && Math.hypot(x - SPAWN.x, z - SPAWN.z) > 6 &&
    Math.hypot(x - SUNSET.x, z - SUNSET.z) > 13 && Math.hypot(x - WRECK.x, z - WRECK.z) > 9 && !(riverInfo(x, z).d < 6.5 && riverInfo(x, z).s < RIVER_END) && trailDist(x, z) > 2.6;
  const add = (type, x, z, s) => out.push({ type, x, z, y: heightAt(x, z), rot: rng() * 6.283, s, hp: null, dep: null });
  // palmeiras em toda a orla (e nas ilhotas)
  for (let k = 0, tries = 0; k < 110 && tries < 6000; tries++) {
    const a = rng() * 6.283, x = Math.cos(a) * (60 + rng() * 150), z = Math.sin(a) * (60 + rng() * 150), t = coastDist(x, z), h = heightAt(x, z);
    if (h < SEA + 0.5 || h > 6.5 || !free(x, z) || out.some(o => Math.hypot(o.x - x, o.z - z) < 3.5)) continue;
    if (t > 3 && t < 30) { add('palm', x, z, 0.85 + rng() * 0.45); k++; }
  }
  for (const [ix, iz, r] of ISLETS) for (let k = 0; k < 3; k++) {
    const a = rng() * 6.283, x = ix + Math.cos(a) * r * 0.4, z = iz + Math.sin(a) * r * 0.4;
    if (heightAt(x, z) > SEA + 0.6) add('palm', x, z, 0.9 + rng() * 0.4);
  }
  // árvores grandes da mata fechada
  for (let k = 0, tries = 0; k < 90 && tries < 8000; tries++) {
    const x = (rng() - 0.5) * 360, z = (rng() - 0.5) * 360, h = heightAt(x, z);
    if (h < 3 || h > 34 || slopeAt(x, z) > 0.45 || fbm(x / 48 + 11, z / 48 - 4) < 0.53 || !free(x, z) || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 6) continue;
    if (out.some(o => Math.hypot(o.x - x, o.z - z) < 6)) continue;
    add('jungle', x, z, 0.9 + rng() * 0.35); k++;
  }
  // garrafas com mensagem espalhadas pelas praias
  for (let i = 0; i < 10; i++) for (let tries = 0; tries < 200; tries++) {
    const a = (i / 10 + rng() * 0.08) * 6.283, c = Math.cos(a), sn = Math.sin(a);
    let d = 40; while (d < 230 && heightAt(c * d, sn * d) > SEA + 0.15) d += 0.5;
    const back = 2 + rng() * 4, x = c * (d - back), z = sn * (d - back);
    if (heightAt(x, z) > SEA + 0.25 && free(x, z)) { add('bottle', x, z, 1); break; }
  }
  return out;
}

// ---------- mata fechada, palmeiras inclinadas, cocos e conchas (anexado por último: índices antigos não mudam) ----------
export function denseNodes(prev, seed = 31337) {
  const rng = mulberry32(seed), out = [];
  const near = (x, z, r) => out.some(o => Math.hypot(o.x - x, o.z - z) < r) || prev.some(o => Math.abs(o.x - x) < r && Math.abs(o.z - z) < r && Math.hypot(o.x - x, o.z - z) < r);
  const free = (x, z) => !waterAt(x, z) && Math.hypot(x - BASE.x, z - BASE.z) > BASE.r + 3 && Math.hypot(x - SPAWN.x, z - SPAWN.z) > 6 &&
    Math.hypot(x - SUNSET.x, z - SUNSET.z) > 13 && Math.hypot(x - WRECK.x, z - WRECK.z) > 9 && Math.hypot(x - LAGOON.x, z - LAGOON.z) > 5 &&
    Math.hypot(x + 42, z + 96) > 9 && !(riverInfo(x, z).d < 6.5 && riverInfo(x, z).s < RIVER_END) && trailDist(x, z) > 2.6;
  const add = (type, x, z, s, rot = rng() * 6.283) => out.push({ type, x, z, y: heightAt(x, z), rot, s, hp: null, dep: null });
  // mata fechada: onde a floresta é mais densa, árvores bem próximas
  for (let k = 0, tries = 0; k < 260 && tries < 12000; tries++) {
    const x = (rng() - 0.5) * 360, z = (rng() - 0.5) * 360, h = heightAt(x, z), f = fbm(x / 48 + 11, z / 48 - 4);
    if (h < 3 || h > 36 || f < 0.5 || slopeAt(x, z) > 0.5 || !free(x, z) || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 5 || near(x, z, 3.2)) continue;
    add(f > 0.56 && rng() < 0.5 ? 'jungle' : 'tree', x, z, 0.8 + rng() * 0.45); k++;
  }
  // palmeiras inclinadas para o mar na orla (mais na Lagoa Azul)
  for (let k = 0, tries = 0; k < 120 && tries < 8000; tries++) {
    const lag = tries % 4 === 0, a = lag ? LAGOON_A + (rng() - 0.5) * 0.45 : rng() * 6.283, c = Math.cos(a), sn = Math.sin(a);
    let d = 40; while (d < 230 && heightAt(c * d, sn * d) > SEA + 0.15) d += 0.5;
    const back = 2.5 + rng() * (lag ? 6 : 12), x = c * (d - back), z = sn * (d - back), h = heightAt(x, z);
    if (h < SEA + 0.35 || h > 6 || !free(x, z) || near(x, z, 3)) continue;
    add('palm_lean', x, z, 0.85 + rng() * 0.4, Math.atan2(-sn, c) + (rng() - 0.5) * 0.7); k++; // +x local (lado da curva) aponta para o mar
  }
  // cocos caídos ao pé das palmeiras
  for (const p of [...prev, ...out]) if ((p.type === 'palm' || p.type === 'palm_lean') && rng() < 0.4) {
    const a = rng() * 6.283, r = 1 + rng() * 1.5, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
    if (heightAt(x, z) > SEA + 0.2 && !waterAt(x, z)) add('coconut', x, z, 1);
  }
  // conchas na faixa de areia molhada
  for (let k = 0, tries = 0; k < 70 && tries < 3000; tries++) {
    const a = k < 20 ? LAGOON_A + (rng() - 0.5) * 0.5 : rng() * 6.283, c = Math.cos(a), sn = Math.sin(a);
    let d = 40; while (d < 230 && heightAt(c * d, sn * d) > SEA + 0.15) d += 0.5;
    const back = 0.6 + rng() * 3.5, x = c * (d - back), z = sn * (d - back);
    if (heightAt(x, z) > SEA + 0.12 && !waterAt(x, z) && !near(x, z, 1.5)) { add('shell', x, z, 0.8 + rng() * 0.5); k++; }
  }
  return out;
}

// ---------- fundo do mar: ostras e corais (anexado depois de denseNodes) ----------
export function seaNodes(seed = 4711) {
  const rng = mulberry32(seed), out = [];
  const add = (type, x, z, s) => out.push({ type, x, z, y: heightAt(x, z), rot: rng() * 6.283, s, hp: null, dep: null });
  const ring = (type, cx, cz, r0, r1, n, minDepth) => {
    for (let k = 0, tries = 0; k < n && tries < 2000; tries++) {
      const a = rng() * 6.283, r = r0 + rng() * (r1 - r0), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (SEA - heightAt(x, z) < minDepth || out.some(o => Math.hypot(o.x - x, o.z - z) < 2)) continue;
      add(type, x, z, 0.8 + rng() * 0.5); k++;
    }
  };
  ring('oyster', REEF.x, REEF.z, 2, REEF.r * 1.1, 14, 2.5);   // fundo do buraco azul
  ring('coral', REEF.x, REEF.z, REEF.r * 0.9, REEF.r * 1.9, 18, 1.2);
  ring('oyster', 128, 0, 0, 40, 8, 1.6);                      // recife leste
  ring('coral', 128, 0, 0, 45, 14, 1.2);
  return out;
}

// ---------- ninhos e esconderijos (anexado depois de seaNodes) ----------
export function poiNodes(seed = 2024) {
  const rng = mulberry32(seed), out = [];
  const add = (type, x, z, s = 1) => out.push({ type, x, z, y: heightAt(x, z), rot: rng() * 6.283, s, hp: null, dep: null });
  // ninhos na borda da mata (onde andam as galinhas-do-mato)
  for (let k = 0, tries = 0; k < 14 && tries < 6000; tries++) {
    const x = (rng() - 0.5) * 340, z = (rng() - 0.5) * 340, f = fbm(x / 48 + 11, z / 48 - 4), h = heightAt(x, z);
    if (f < 0.44 || f > 0.52 || h < 3 || h > 30 || slopeAt(x, z) > 0.4 || waterAt(x, z) || out.some(o => Math.hypot(o.x - x, o.z - z) < 25)) continue;
    add('nest', x, z, 0.9 + rng() * 0.3); k++;
  }
  const w = fallsWorld(FALLS.R0 + 2.6, 1.1);
  add('stash_falls', w.x, w.z);   // no fundo da gruta, atrás da queda
  add('stash_camp', CAMP.x + 1.6, CAMP.z - 1.2);
  add('stash_summit', SUMMIT.x + 1.2, SUMMIT.z + 0.8);
  return out;
}

// ---------- nós da Ilha das Palmeiras (anexado depois de poiNodes) ----------
export function palmNodes(seed = 777001) {
  const rng = mulberry32(seed), out = [];
  const add = (type, x, z, s = 0.85 + rng() * 0.35, rot = rng() * 6.283) => { out.push({ type, x, z, y: heightAt(x, z), rot, s, hp: null, dep: null }); return out[out.length - 1]; };
  const inside = (e0, e1) => { // ponto aleatório com e entre e0 e e1 (e = distância relativa ao contorno)
    for (let k = 0; k < 400; k++) {
      const u = (rng() * 2 - 1) * PALMS.A * 1.5, v = (rng() * 2 - 1) * PALMS.B * 1.7, w = palmLocal(u, v), I = palmInfo(w.x, w.z);
      if (I.e >= e0 && I.e <= e1 && !out.some(o => Math.hypot(o.x - w.x, o.z - w.z) < 2)) return { ...w, I };
    }
    return null;
  };
  for (let k = 0; k < 46; k++) { const p = inside(0.1, 0.95); if (!p) continue;
    if (p.I.e > 0.7) add('palm_lean', p.x, p.z, 0.85 + rng() * 0.4, Math.atan2(-(p.z - PALMS.z), p.x - PALMS.x) + (rng() - 0.5) * 0.6); else add('palm', p.x, p.z); }
  for (let g = 0; g < 4; g++) { const c = inside(0, 0.55); if (!c) continue; // touceiras de bambu
    for (let k = 0; k < 6; k++) { const a = rng() * 6.283, r = 1.5 + rng() * 3; add('bamboo', c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, 0.85 + rng() * 0.35); } }
  for (const [type, n, e0, e1] of [['wild_pineapple', 10, 0.25, 0.85], ['bush', 10, 0.1, 0.9], ['berry', 5, 0.1, 0.7], ['stick', 8, 0.3, 0.95], ['pebble', 8, 0.5, 0.98]])
    for (let k = 0; k < n; k++) { const p = inside(e0, e1); if (p) add(type, p.x, p.z, type === 'stick' || type === 'pebble' ? 1 : undefined); }
  for (const p of out.filter(o => o.type.startsWith('palm'))) if (rng() < 0.5) { const a = rng() * 6.283, x = p.x + Math.cos(a) * 1.3, z = p.z + Math.sin(a) * 1.3; if (heightAt(x, z) > SEA + 0.2) add('coconut', x, z, 1); }
  for (let k = 0; k < 22; k++) { const p = inside(0.93, 1.04); if (p && p.I.h > SEA + 0.08) add('shell', p.x, p.z, 0.8 + rng() * 0.5); }
  for (let k = 0; k < 7; k++) { const p = inside(1.15, 1.7); if (p && SEA - p.I.h > 1.1) add('oyster', p.x, p.z, 0.9 + rng() * 0.4); }
  const tip = palmLocal(PALMS.A * 1.42, -6);
  add('stash_boat', tip.x, tip.z, 1, PALMS.a + 1.2); // barco afundado na ponta do banco de areia
  return out;
}

// ---------- fundo do mar da Ilha das Palmeiras: corais e caixotes afundados (anexado depois de palmNodes) ----------
export function palmSeaNodes(seed = 31337) {
  const rng = mulberry32(seed), out = [];
  const place = (type, n, d0, d1, s0) => {
    for (let k = 0, tries = 0; k < n && tries < 3000; tries++) {
      const a = rng() * 6.283, r = PALMS.B + rng() * (PALMS.A + 60), x = PALMS.x + Math.cos(a) * r, z = PALMS.z + Math.sin(a) * r, d = SEA - heightAt(x, z);
      if (d < d0 || d > d1 || out.some(o => Math.hypot(o.x - x, o.z - z) < 3)) continue;
      out.push({ type, x, z, y: heightAt(x, z), rot: rng() * 6.283, s: s0 + rng() * 0.4, hp: null, dep: null }); k++;
    }
  };
  place('coral', 26, 1.2, 6, 0.9);
  place('sunk_crate', 5, 2.5, 7, 1);
  return out;
}

// ---------- nós das ilhas 3–6 (anexado depois de palmSeaNodes) ----------
export function isleNodes(seed = 99001) {
  const rng = mulberry32(seed), out = [];
  const add = (type, x, z, sc = 0.85 + rng() * 0.35) => out.push({ type, x, z, y: heightAt(x, z), rot: rng() * 6.283, s: sc, hp: null, dep: null });
  // n pontos com e entre e0 e e1; land = em terra firme, depth = [min, max] de profundidade
  const scatter = (I, type, n, e0, e1, { land = true, depth = null, sc } = {}) => {
    for (let k = 0, tries = 0; k < n && tries < 4000; tries++) {
      const w = isleLocal(I, (rng() * 2 - 1) * I.A * 1.6, (rng() * 2 - 1) * I.B * 1.6), inf = isleInfo(I, w.x, w.z), h = heightAt(w.x, w.z);
      if (inf.e < e0 || inf.e > e1 || out.some(o => Math.hypot(o.x - w.x, o.z - w.z) < 2.2)) continue;
      if (land && h < SEA + 0.25) continue;
      if (depth && (SEA - h < depth[0] || SEA - h > depth[1])) continue;
      add(type, w.x, w.z, sc); k++;
    }
  };
  const [wild, atoll, rocky, station] = ISLES;
  scatter(wild, 'jungle', 70, 0, 0.85); scatter(wild, 'tree', 20, 0.3, 0.95); scatter(wild, 'herb', 14, 0.1, 0.85, { sc: 1 });
  scatter(wild, 'wild_banana', 6, 0.2, 0.8); scatter(wild, 'mushroom', 8, 0, 0.7, { sc: 1 }); scatter(wild, 'berry', 6, 0.3, 0.9); scatter(wild, 'stick', 8, 0.2, 0.95, { sc: 1 });
  scatter(wild, 'stash_ruins', 1, 0.15, 0.35, { sc: 1 });
  scatter(atoll, 'palm', 8, 0.76, 0.94); scatter(atoll, 'palm_lean', 6, 0.76, 0.94); scatter(atoll, 'shell', 12, 0.74, 0.97, { sc: 1 }); scatter(atoll, 'coconut', 6, 0.76, 0.94, { sc: 1 });
  scatter(atoll, 'oyster', 18, 0, 0.72, { land: false, depth: [1.2, 6] }); scatter(atoll, 'coral', 30, 0, 1.6, { land: false, depth: [1, 6] });
  scatter(atoll, 'stash_wreck', 1, 0, 0.3, { land: false, depth: [2.5, 6], sc: 1.4 });
  scatter(rocky, 'ore_iron', 12, 0.1, 0.9); scatter(rocky, 'crystal', 8, 0, 0.6); scatter(rocky, 'rock', 12, 0.2, 0.95); scatter(rocky, 'nest', 5, 0.75, 0.95, { sc: 1 }); scatter(rocky, 'pebble', 8, 0.2, 0.98, { sc: 1 });
  scatter(station, 'station_crate', 5, 0.05, 0.8, { sc: 1 }); scatter(station, 'stash_station', 1, 0, 0.25, { sc: 1 });
  return out;
}

// ---------- Serra do Norte: o que vale a subida (anexado depois de isleNodes) ----------
// meia encosta: frutinhas e ninhos nos patamares, fora da trilha; alto: veios de ferro (picareta) e cristais perto do cume
export function mountainNodes(seed = 5150) {
  const rng = mulberry32(seed), out = [];
  const place = (type, n, h0, h1, maxSlope, sc = () => 0.9 + rng() * 0.3) => {
    for (let k = 0, tries = 0; k < n && tries < 6000; tries++) {
      const x = -90 + rng() * 150, z = -165 + rng() * 105, h = heightAt(x, z);
      if (h < h0 || h > h1 || slopeAt(x, z) > maxSlope || trailDist(x, z) < 4 || Math.hypot(x + 42, z + 96) < 10 || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 6) continue;
      if (out.some(o => Math.hypot(o.x - x, o.z - z) < 7)) continue;
      out.push({ type, x, z, y: h, rot: rng() * 6.283, s: sc(), hp: null, dep: null }); k++;
    }
  };
  place('berry', 7, 16, 34, 0.3);
  place('nest', 4, 24, 46, 0.35, () => 1);
  place('ore_iron', 6, 36, 60, 0.6, () => 1.1 + rng() * 0.2);
  place('crystal', 3, 46, 62, 0.6);
  return out;
}
