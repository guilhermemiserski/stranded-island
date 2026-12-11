// Assets gerados por código: texturas pintadas em canvas, oceano com ondas de Gerstner,
// céu físico + nuvens, terreno com splat de texturas, folhagem com recorte e grama instanciada.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sky } from 'three/addons/objects/Sky.js';
import * as W from './world.js';
import { PAL } from './style.js';

const { SEA, heightAt } = W;
export const shared = { uTime: { value: 0 } }; // tempo compartilhado entre shaders
const rnd = (() => { let s = 7; return () => ((s = Math.imul(s ^ (s >>> 15), 2654435761) + 0x6D2B79F5 | 0) >>> 0) / 4294967296; })();
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- texturas de canvas ----------
function canvasTex(size, draw, { repeat = true, h = size } = {}) {
  const c = document.createElement('canvas'); c.width = size; c.height = h;
  draw(c.getContext('2d'), size, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// desenha repetindo nas bordas → textura sem emenda
const wrap = (g, S, x, y, fn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) fn(x + dx, y + dy); };
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

function speckle(g, S, n, pick, r0, r1) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * S, y = rnd() * S, r = r0 + rnd() * (r1 - r0); g.fillStyle = pick();
    wrap(g, S, x, y, (a, b) => { g.beginPath(); g.ellipse(a, b, r, r * (0.6 + rnd() * 0.4), rnd() * 3, 0, 6.3); g.fill(); });
  }
}
export function makeTextures() {
  const sand = canvasTex(512, (g, S) => {
    g.fillStyle = '#dcc596'; g.fillRect(0, 0, S, S);
    speckle(g, S, 260, () => hsl(40 + rnd() * 8, 40, 70 + rnd() * 14, 0.25), 6, 22);
    speckle(g, S, 9000, () => hsl(35 + rnd() * 15, 30 + rnd() * 20, 50 + rnd() * 40, 0.55), 0.6, 1.6);
    g.strokeStyle = 'rgba(255,245,220,.10)'; g.lineWidth = 3;
    for (let i = 0; i < 14; i++) { const y0 = rnd() * S; g.beginPath(); for (let x = -10; x <= S + 10; x += 8) g.lineTo(x, y0 + Math.sin(x / S * 6.283 * 2 + i) * 6); g.stroke(); }
  });
  const grass = canvasTex(512, (g, S) => {
    g.fillStyle = '#5d8a35'; g.fillRect(0, 0, S, S);
    speckle(g, S, 200, () => hsl(80 + rnd() * 25, 45, 26 + rnd() * 16, 0.22), 10, 34);
    for (let i = 0; i < 9000; i++) {
      const x = rnd() * S, y = rnd() * S, l = 4 + rnd() * 9, a = -1.57 + (rnd() - 0.5) * 0.9;
      g.strokeStyle = hsl(75 + rnd() * 35, 40 + rnd() * 25, 25 + rnd() * 30, 0.7); g.lineWidth = 1 + rnd();
      wrap(g, S, x, y, (p, q) => { g.beginPath(); g.moveTo(p, q); g.lineTo(p + Math.cos(a) * l, q + Math.sin(a) * l); g.stroke(); });
    }
  });
  const rock = canvasTex(512, (g, S) => {
    g.fillStyle = '#85827b'; g.fillRect(0, 0, S, S);
    speckle(g, S, 420, () => hsl(30 + rnd() * 20, 6 + rnd() * 6, 38 + rnd() * 30, 0.25), 8, 40);
    speckle(g, S, 5000, () => hsl(30, 5, 30 + rnd() * 45, 0.4), 0.6, 2);
    g.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) {
      let x = rnd() * S, y = rnd() * S; g.strokeStyle = `rgba(40,38,34,${0.25 + rnd() * 0.3})`; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 40; y += rnd() * 30; g.lineTo(x, y); } g.stroke();
    }
  });
  const dirt = canvasTex(512, (g, S) => {
    g.fillStyle = '#86673f'; g.fillRect(0, 0, S, S);
    speckle(g, S, 260, () => hsl(28 + rnd() * 10, 35, 28 + rnd() * 18, 0.3), 6, 28);
    speckle(g, S, 1400, () => hsl(30, 10, 40 + rnd() * 30, 0.7), 1, 3.5);
  });
  const bark = canvasTex(256, (g, S) => {
    g.fillStyle = '#6b4d33'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 300; i++) { // fibras verticais onduladas
      const x = rnd() * S, ph = rnd() * 6.283, amp = 1 + rnd() * 3;
      g.strokeStyle = hsl(24 + rnd() * 12, 22 + rnd() * 14, 14 + rnd() * 28, 0.35 + rnd() * 0.3); g.lineWidth = 1 + rnd() * 3.5;
      wrap(g, S, x, 0, a => { g.beginPath(); for (let y = -8; y <= S + 8; y += 8) g.lineTo(a + Math.sin(y / S * 6.283 * 2 + ph) * amp, y); g.stroke(); });
    }
    for (let i = 0; i < 7; i++) { // nós da madeira
      const x = rnd() * S, y = rnd() * S, r = 3 + rnd() * 5;
      wrap(g, S, x, y, (a, b) => { g.fillStyle = 'rgba(40,26,14,.55)'; g.beginPath(); g.ellipse(a, b, r * 0.6, r, 0, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(150,110,70,.35)'; g.lineWidth = 1.2; g.stroke(); });
    }
  });
  const palmBark = canvasTex(256, (g, S) => {
    g.fillStyle = '#8f7350'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 12 + rnd() * 10) { // cicatrizes das folhas: anéis irregulares e suaves
      g.strokeStyle = 'rgba(70,48,26,.32)'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= S; x += 16) g.lineTo(x, y + Math.sin(x / S * 6.283 + y) * 2.5); g.stroke();
      g.strokeStyle = 'rgba(205,175,125,.18)'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= S; x += 16) g.lineTo(x, y + 4 + Math.sin(x / S * 6.283 + y) * 2.5); g.stroke();
    }
    for (let i = 0; i < 90; i++) { g.fillStyle = hsl(30, 25, 30 + rnd() * 30, 0.25); g.fillRect(rnd() * S, 0, 2 + rnd() * 4, S); }
  });
  // cacho de folhas tropicais (recorte por alpha)
  const leafCluster = (hue, berries) => canvasTex(512, (g, S) => {
    for (let i = 0; i < 150; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * S * 0.4, x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
      const len = 30 + rnd() * 38, w = len * 0.42, rot = a + (rnd() - 0.5) * 1.4;
      g.save(); g.translate(x, y); g.rotate(rot);
      const l = 24 + rnd() * 22 + (1 - r / (S * 0.4)) * -6;
      const gr = g.createLinearGradient(-len, 0, len, 0);
      gr.addColorStop(0, hsl(hue + rnd() * 18, 50, l - 6)); gr.addColorStop(1, hsl(hue + 10 + rnd() * 18, 55, l + 10));
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, len, w, 0, 0, 6.283); g.fill();
      g.strokeStyle = hsl(hue, 40, l - 12, 0.6); g.lineWidth = 1.2; g.beginPath(); g.moveTo(-len, 0); g.lineTo(len, 0); g.stroke();
      g.restore();
    }
    if (berries) for (let i = 0; i < 40; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * S * 0.36; g.fillStyle = hsl(255 + rnd() * 20, 55, 35 + rnd() * 15);
      g.beginPath(); g.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 5 + rnd() * 4, 0, 6.283); g.fill();
    }
  }, { repeat: false });
  // folha de palmeira: nervura central + folíolos
  const frond = canvasTex(256, (g, W2, H) => {
    for (let i = 0; i < 46; i++) {
      const t = i / 46, y = H * (1 - t), len = (1 - Math.pow(t, 1.5)) * W2 * 0.47 + 10, w = 7 + (1 - t) * 7;
      for (const s of [-1, 1]) {
        const gr = g.createLinearGradient(W2 / 2, 0, W2 / 2 + s * len, 0);
        gr.addColorStop(0, hsl(92 + rnd() * 10, 48, 22 + rnd() * 8)); gr.addColorStop(1, hsl(98 + rnd() * 14, 52, 34 + rnd() * 12));
        g.fillStyle = gr; g.beginPath(); g.moveTo(W2 / 2, y + w * 0.3);
        g.quadraticCurveTo(W2 / 2 + s * len * 0.55, y - 6, W2 / 2 + s * len, y - 22 - rnd() * 8);
        g.quadraticCurveTo(W2 / 2 + s * len * 0.5, y - w - 4, W2 / 2, y - w * 0.7); g.fill();
      }
    }
    g.strokeStyle = '#6f7a3a'; g.lineWidth = 6; g.beginPath(); g.moveTo(W2 / 2, H); g.lineTo(W2 / 2, 0); g.stroke();
  }, { repeat: false, h: 512 });
  // atlas 2x1: esquerda grama curta, direita capim alto com pendões
  const blades = (g, S, ox, n, hue, w0, h0) => {
    for (let i = 0; i < n; i++) {
      const x = ox + 10 + rnd() * (S - 20), h = S * (h0 + rnd() * (1 - h0)), bend = (rnd() - 0.5) * 60, w = w0 + rnd() * w0;
      const gr = g.createLinearGradient(0, S, 0, S - h); gr.addColorStop(0, hsl(hue, 45, 20)); gr.addColorStop(1, hsl(hue - 3 + rnd() * 20, 42, 38 + rnd() * 12));
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, S); g.quadraticCurveTo(x + bend * 0.4, S - h * 0.5, x + bend, S - h); g.quadraticCurveTo(x + bend * 0.4 + w * 0.3, S - h * 0.5, x + w, S); g.fill();
    }
  };
  const grassCard = canvasTex(512, (g, S, H) => {
    blades(g, H, 0, 26, 85, 4, 0.45);
    blades(g, H, H, 22, 72, 2.5, 0.6);
    for (let i = 0; i < 4; i++) { // pendões de sementes
      const x = H + 20 + rnd() * (H - 40), y = 12 + rnd() * 60;
      g.strokeStyle = hsl(60, 25, 55); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y + 30); g.lineTo(x + (rnd() - 0.5) * 10, H); g.stroke();
      g.fillStyle = hsl(55 + rnd() * 10, 30, 48); g.beginPath(); g.ellipse(x, y + 14, 3, 12, (rnd() - 0.5) * 0.4, 0, 6.283); g.fill();
    }
  }, { repeat: false, h: 256 });
  // folha larga (costela-de-adão) para o sub-bosque
  const bigLeaf = canvasTex(256, (g, S) => {
    const cx = S / 2;
    const gr = g.createLinearGradient(0, S, 0, 0); gr.addColorStop(0, hsl(105, 45, 18)); gr.addColorStop(1, hsl(98, 50, 34));
    g.fillStyle = gr; g.beginPath(); g.moveTo(cx, S - 4);
    g.bezierCurveTo(cx - S * 0.62, S * 0.7, cx - S * 0.45, S * 0.05, cx, 6);
    g.bezierCurveTo(cx + S * 0.45, S * 0.05, cx + S * 0.62, S * 0.7, cx, S - 4); g.fill();
    g.strokeStyle = hsl(80, 35, 45, 0.8); g.lineWidth = 3; g.beginPath(); g.moveTo(cx, S - 4); g.lineTo(cx, 10); g.stroke();
    g.lineWidth = 1.4; g.strokeStyle = hsl(85, 30, 40, 0.55);
    for (let i = 1; i < 9; i++) { const y = S - i * S / 10; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + sd * S * 0.18, y - 12, cx + sd * S * 0.34 * Math.sin(i / 10 * 3.1), y - 30); g.stroke(); } }
    g.globalCompositeOperation = 'destination-out'; // recortes nas laterais
    for (let i = 2; i < 8; i++) for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(cx + sd * S * 0.3, S - i * S / 9.5, S * 0.09, 4, sd * 0.5, 0, 6.283); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  }, { repeat: false });
  const cloud = canvasTex(256, (g, S) => {
    for (let i = 0; i < 46; i++) {
      const x = S * (0.18 + rnd() * 0.64), y = S * (0.42 + rnd() * 0.2) - Math.sin((x / S) * 3.14) * S * 0.12, r = S * (0.07 + rnd() * 0.13);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
    }
  }, { repeat: false });
  const fern = canvasTex(256, (g, S) => {
    for (let f = 0; f < 9; f++) {
      const a = -Math.PI / 2 + (f - 4) * 0.33 + (rnd() - 0.5) * 0.15, len = S * (0.38 + rnd() * 0.1);
      for (let i = 0; i < 26; i++) {
        const t = i / 26, x = S / 2 + Math.cos(a) * len * t, y = S - 6 + Math.sin(a) * len * t, w = (1 - t) * 14 + 3;
        g.strokeStyle = hsl(100 + rnd() * 20, 45, 22 + t * 22); g.lineWidth = 2.2;
        for (const side of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + side * 1.3) * w, y + Math.sin(a + side * 1.3) * w); g.stroke(); }
      }
    }
  }, { repeat: false });
  const flowers = canvasTex(256, (g, S) => {
    for (let i = 0; i < 9; i++) {
      const x = 20 + rnd() * (S - 40), h = S * (0.35 + rnd() * 0.45), top = S - h;
      g.strokeStyle = hsl(100, 40, 30); g.lineWidth = 3; g.beginPath(); g.moveTo(x, S); g.quadraticCurveTo(x + (rnd() - 0.5) * 30, S - h / 2, x, top); g.stroke();
      const hue = [350, 45, 280, 15, 200][Math.floor(rnd() * 5)], r = 9 + rnd() * 6;
      for (let p = 0; p < 5; p++) { const a = p / 5 * 6.283; g.fillStyle = hsl(hue, 75, 60 + rnd() * 10); g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.7, top + Math.sin(a) * r * 0.7, r * 0.7, r * 0.45, a, 0, 6.283); g.fill(); }
      g.fillStyle = hsl(48, 90, 55); g.beginPath(); g.arc(x, top, r * 0.35, 0, 6.283); g.fill();
    }
  }, { repeat: false });
  return { fern, flowers, sand, grass, rock, dirt, bark, palmBark, waterNormal: waterNormalTex(), caustics: causticsTex(), foam: foamTex(), bigLeaf, leaf: leafCluster(95, false), bushLeaf: leafCluster(80, false), berryLeaf: leafCluster(120, true), frond, grassCard, cloud };
}

// normal map da água: soma de "gotas" gaussianas repetidas (sem emenda) -> derivadas
function waterNormalTex(N = 256) {
  const h = new Float32Array(N * N);
  for (let k = 0; k < 220; k++) {
    const cx = rnd() * N, cy = rnd() * N, r = 3 + rnd() * 14, a = (rnd() - 0.5) * 2;
    const R = Math.ceil(r * 2.5);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = ((Math.floor(cx) + dx) % N + N) % N, y = ((Math.floor(cy) + dy) % N + N) % N;
      h[y * N + x] += a * Math.exp(-(dx * dx + dy * dy) / (r * r));
    }
  }
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const hx = h[y * N + (x + 1) % N] - h[y * N + (x - 1 + N) % N], hy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
    const nx = -hx * 1.2, nz = -hy * 1.2, l = Math.hypot(nx, nz, 1), k = (y * N + x) * 4;
    img.data[k] = (nx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (nz / l * 0.5 + 0.5) * 255; img.data[k + 2] = (1 / l) * 255; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  return t;
}
// cáusticas: bordas de células de Voronoi (F2 - F1) -> rede de linhas claras
function causticsTex(N = 256, P = 28) {
  const pts = Array.from({ length: P }, () => [rnd() * N, rnd() * N]);
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let f1 = 1e9, f2 = 1e9;
    for (const [px, py] of pts) {
      let dx = Math.abs(x - px), dy = Math.abs(y - py); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
      const d = Math.hypot(dx, dy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const v = Math.pow(Math.max(0, 1 - (f2 - f1) / 9), 3) * 255, k = (y * N + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  return t;
}
// espuma: manchas com furos
function foamTex(N = 256) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * N, y = rnd() * N, r = 2 + rnd() * 9, a = 0.25 + rnd() * 0.5;
    wrap(g, N, x, y, (p, q) => { const gr = g.createRadialGradient(p, q, 0, p, q, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(p - r, q - r, r * 2, r * 2); });
  }
  for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(0,0,0,.55)'; const x = rnd() * N, y = rnd() * N, r = 1 + rnd() * 4; wrap(g, N, x, y, (p, q) => { g.beginPath(); g.arc(p, q, r, 0, 6.3); g.fill(); }); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  return t;
}
export const waterTex = { normal: null, foam: null, caustics: null };

// ---------- mapa de altura na GPU (r = altura, g = máscara de grama) ----------
export const HM_EXT = 220;
export function terrainWeights(x, y, z, ny) {
  const t = W.coastDist(x, z);
  let rock = Math.max(smooth(0.86, 0.7, ny), smooth(42, 52, y));
  let sand = y < SEA + 0.2 ? 1 : (1 - smooth(SEA + 2.2, SEA + 3.8, y)) * (1 - smooth(16, 30, t));
  const r = W.riverInfo(x, z);
  let dirt = Math.max(smooth(LAKE_R + 5, LAKE_R + 1, Math.hypot(x - W.LAKE.x, z - W.LAKE.z)), r.s < W.RIVER_END ? smooth(7, 4, r.d) : 0);
  const db = Math.hypot(x - W.BASE.x, z - W.BASE.z);
  if (db < W.BASE.r + 3) dirt = Math.max(dirt, smooth(W.BASE.r + 3, W.BASE.r - 2, db) * smooth(0.45, 0.65, W.fbm(x / 6, z / 6)));
  const tr = smooth(2.8, 1.3, W.trailDist(x, z)); // trilha da serra: terra batida
  dirt = Math.max(dirt, tr); rock *= 1 - tr;
  sand *= 1 - rock; dirt *= (1 - rock) * (1 - sand);
  const grass = Math.max(0, 1 - rock - sand - dirt);
  return [sand, grass, rock, dirt];
}
const LAKE_R = W.LAKE.r;
// cx/cz/ext: região coberta; grassOf(x, h, z, ny) -> 0..1 (máscara de grama)
export function makeHeightTexture(N = 384, cx = 0, cz = 0, ext = HM_EXT, grassOf = (x, h, z, ny) => { const w = terrainWeights(x, h, z, ny); return w[1] > 0.6 ? w[1] : 0; }) {
  const data = new Float32Array(N * N * 4), step = ext * 2 / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = cx - ext + (i + 0.5) * step, z = cz - ext + (j + 0.5) * step, h = heightAt(x, z), k = (j * N + i) * 4;
    data[k] = h;
    if (h > SEA + 0.4 && !W.waterAt(x, z)) data[k + 1] = grassOf(x, h, z, 1 / Math.sqrt(1 + W.slopeAt(x, z) ** 2));
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

const GLSL_NOISE = /* glsl */`
float hash2(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), u.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), u.x), u.y); }
`;
// segundo mapa de altura (ilha 2): quem usa GLSL_HEIGHT precisa espalhar ...HM2 nos uniforms
export const HM2 = { uHeight2: { value: null }, uExt2: { value: 1 }, uC2: { value: new THREE.Vector2(1e6, 1e6) } };
const GLSL_HEIGHT = /* glsl */`
uniform sampler2D uHeight, uHeight2; uniform float uExt, uExt2; uniform vec2 uC2;
vec4 terrainS(vec2 p){
  vec2 q = (p - uC2 + uExt2) / (2.0 * uExt2);
  vec2 uv = (p + uExt) / (2.0*uExt), c = clamp(uv, 0.0, 1.0);
  // fora do mapa: continua a partir da borda, descendo aos poucos (sem quadrado recortado no mar)
  vec4 t = texture2D(uHeight, c); float o = length((uv - c) * 2.0 * uExt);
  t.r -= o * 0.12; t.g *= step(o, 0.0);
  vec4 t2 = texture2D(uHeight2, clamp(q, 0.0, 1.0));
  float in2 = step(0.0, q.x) * step(0.0, q.y) * step(q.x, 1.0) * step(q.y, 1.0); // dentro do mapa da ilha 2
  return mix(t, t2, in2); }
`;

// ---------- oceano (Gerstner + espuma + SSS + fresnel) ----------
// [dirX, dirZ, steepness, wavelength] — mesmos valores no JS (waveHeight) e no shader
const WAVES = [[1, 0.35, 0.08, 60], [0.45, 1, 0.1, 31], [-0.7, 0.55, 0.1, 17], [0.2, -0.9, 0.08, 8.5], [0.85, -0.4, 0.06, 11], [-0.3, -1, 0.05, 6.5]];
const glslWaves = WAVES.map(w => `q += wave(vec4(${w.map(v => v.toFixed(3)).join(',')}), p, amp, T, B);`).join('\n');
export const waterUniforms = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
  uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uFogColor: { value: new THREE.Color() },
  uFogNear: { value: 200 }, uFogFar: { value: 1100 }, uDay: { value: 1 }, uUnder: { value: 0 }, // uUnder: câmera submersa (JS)
};
export function waterMaterial(heightTex, { wave = 1, deep = 0x04314f, shallow = 0x3fe0cf } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, side: THREE.DoubleSide, // dupla face: dá para ver a superfície mergulhando
    uniforms: { ...waterUniforms, ...HM2, uTime: shared.uTime, uHeight: { value: heightTex }, uExt: { value: HM_EXT }, uWave: { value: wave },
      uOffset: { value: new THREE.Vector2() }, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) },
      uNormal: { value: waterTex.normal }, uFoam: { value: waterTex.foam } },
    vertexShader: /* glsl */`
      uniform float uTime, uWave; uniform vec2 uOffset;
      ${GLSL_HEIGHT}
      varying vec3 vW, vN; varying float vCrest, vDepth;
      vec3 wave(vec4 w, vec3 p, float amp, inout vec3 T, inout vec3 B){
        float k = 6.28318 / w.w, c = sqrt(9.8 / k); vec2 d = normalize(w.xy); float s = w.z * amp;
        float f = k * (dot(d, p.xz) - c * uTime), a = s / k, sf = sin(f), cf = cos(f);
        T += vec3(-d.x*d.x*s*sf, d.x*s*cf, -d.x*d.y*s*sf);
        B += vec3(-d.x*d.y*s*sf, d.y*s*cf, -d.y*d.y*s*sf);
        return vec3(d.x*a*cf, a*sf, d.y*a*cf);
      }
      void main(){
        vec3 p = position; p.xz += uOffset;
        float depth = p.y - terrainS(p.xz).r;
        float amp = uWave * mix(0.1, 1.0, smoothstep(0.3, 9.0, depth));
        vec3 T = vec3(1,0,0), B = vec3(0,0,1), q = p;
        ${glslWaves}
        // vai-e-vem na beira: a água sobe e desce na areia
        float sh = 1.0 - smoothstep(0.0, 1.4, depth);
        q.y += sin(uTime * 0.9 - depth * 2.4) * 0.09 * sh * step(0.5, uWave);
        vN = normalize(cross(B, T)); vCrest = (q.y - p.y) / max(uWave, 0.001); vW = q; vDepth = depth;
        gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSunDir, uSunColor, uHorizon, uZenith, uFogColor, uDeep, uShallow;
      uniform float uFogNear, uFogFar, uTime, uDay, uWave, uUnder;
      uniform sampler2D uNormal, uFoam;
      ${GLSL_HEIGHT}
      varying vec3 vW, vN; varying float vCrest, vDepth;
      void main(){
        // estilo low-poly: normal da própria faceta da onda (derivadas de tela), cor em faixas de profundidade,
        // espuma em faixas sólidas; nenhuma textura lida por pixel
        float depth = vW.y - terrainS(vW.xz).r;
        vec3 V = normalize(cameraPosition - vW);
        float dist = length(cameraPosition - vW), far = smoothstep(80.0, 700.0, dist);
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
        if (dot(N, V) < 0.0) N = -N;
        N = normalize(mix(N, vec3(0.0, 1.0, 0.0), far * 0.7)); // longe as facetas viram ruído: achata
        float NV = max(dot(N, V), 0.0);
        float fres = 0.04 + 0.5 * pow(1.0 - NV, 4.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 sky = mix(uHorizon, uZenith, pow(R.y, 0.5));
        // profundidade em 4 faixas nítidas: raso claro -> médio -> fundo
        float k = 1.0 - exp(-max(depth, 0.0) * 0.26);
        float kb = floor(k * 4.0 + 0.35) / 4.0;
        vec3 water = mix(uShallow, uDeep, kb);
        water = mix(water, uDeep * 0.9, far * 0.35);
        float lit = 0.62 + 0.38 * max(dot(N, uSunDir), 0.0);
        water *= (0.15 + 0.85 * uDay) * lit;
        vec3 col = mix(water, sky, fres);
        // sol: brilho só nas facetas viradas para ele (chapado, sem o pontinho especular realista)
        float sp = max(dot(R, uSunDir), 0.0);
        vec3 glint = uSunColor * step(0.985, sp) * 0.6 * uDay * (1.0 - far);
        // espuma: borda na areia + ondas quebrando que correm para a praia + cristas altas, tudo em faixas sólidas
        float band = fract(depth * 0.8 + uTime * 0.16);
        float breaker = step(0.04, band) * step(band, 0.16) * step(depth, 1.6) * step(0.5, uWave);
        float edge = step(depth, 0.22);
        float foam = max(max(edge, breaker), step(0.75, vCrest) * (1.0 - far));
        col = mix(col, vec3(0.95, 0.97, 0.96) * (0.08 + 0.92 * uDay) * (0.85 + 0.15 * lit), foam * mix(0.45, 0.9, uDay)); // à noite a espuma apaga junto
        col += glint * (1.0 - foam);
        float alpha = clamp(max(max(mix(0.14, 0.97, smoothstep(0.0, 3.4, depth)), foam), fres * 0.9), 0.0, 1.0);
        if (uUnder > 0.5) { // vista de baixo: céu na "janela" acima, reflexo interno total nas bordas
          float win = smoothstep(0.55, 0.85, abs(V.y));
          col = mix(uDeep * 1.8 + vec3(0.03, 0.2, 0.2), sky * 1.15 + glint * 0.5, win) * (0.25 + 0.75 * uDay);
          alpha = 0.95;
        }
        col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, dist));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
// altura das ondas na CPU (para a boia e o naufrágio balançarem)
export function waveHeight(x, z, t, depth = 30, scale = 1) {
  const amp = scale * (0.1 + 0.9 * smooth(0.3, 9, depth));
  let y = 0;
  for (const [dx, dz, s, wl] of WAVES) {
    const l = Math.hypot(dx, dz), k = 6.28318 / wl, c = Math.sqrt(9.8 / k);
    y += (s * amp / k) * Math.sin(k * ((dx * x + dz * z) / l - c * t));
  }
  return y;
}
// malha polar: densa perto do jogador, enorme até o horizonte
export function oceanGeometry(rings = 170, segs = 160) {
  const pos = [0, SEA, 0], idx = [];
  for (let i = 1; i <= rings; i++) {
    const r = 1.6 * i * (1 + Math.pow(i / 95, 4));
    for (let j = 0; j < segs; j++) { const a = j / segs * 6.283; pos.push(Math.cos(a) * r, SEA, Math.sin(a) * r); }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + (j + 1) % segs, 1 + j);
  for (let i = 1; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = 1 + (i - 1) * segs + j, b = 1 + (i - 1) * segs + (j + 1) % segs, c = a + segs, d = b + segs;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}

// ---------- céu ----------
export function makeSky(tex) {
  const sky = new Sky(); sky.scale.setScalar(4500);
  Object.assign(sky.material.uniforms, {});
  sky.material.uniforms.turbidity.value = 1.8; sky.material.uniforms.rayleigh.value = 3.2;
  sky.material.uniforms.mieCoefficient.value = 0.004; sky.material.uniforms.mieDirectionalG.value = 0.82;
  const starGeo = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 1800; i++) { const u = rnd() * 2 - 1, a = rnd() * 6.283, s = Math.sqrt(1 - u * u); if (u > 0.05) sp.push(Math.cos(a) * s * 3000, u * 3000, Math.sin(a) * s * 3000); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  const clouds = new THREE.Group();
  for (let i = 0; i < 34; i++) {
    const m = new THREE.SpriteMaterial({ map: tex.cloud, transparent: true, fog: false, depthWrite: false, opacity: 0.9 });
    const s = new THREE.Sprite(m), a = rnd() * 6.283, r = 500 + rnd() * 900, sc = 180 + rnd() * 260;
    s.position.set(Math.cos(a) * r, 140 + rnd() * 160 + r * 0.05, Math.sin(a) * r); s.scale.set(sc, sc * 0.5, 1);
    clouds.add(s);
  }
  return { sky, stars, clouds };
}

// ---------- terreno texturizado ----------
export function terrainMaterial(tex) {
  // estilo low-poly: cada triângulo uma cor de paleta (varyings "flat" = cor do vértice provocante) e luz por face
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const col = h => new THREE.Color(h);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tCaus: { value: tex.caustics }, uTime: shared.uTime, uDayC: waterUniforms.uDay,
      cSand: { value: col(PAL.sand) }, cGrass: { value: col(PAL.grass) }, cGrassD: { value: col(PAL.grassDry) }, cRock: { value: col(PAL.rock) }, cDirt: { value: col(PAL.dirt) } });
    sh.vertexShader = 'attribute vec4 splat; flat varying vec4 vSplat; flat varying vec3 vFPos; varying vec3 vWPos;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat; vWPos = (modelMatrix * vec4(position,1.0)).xyz; vFPos = vWPos;');
    sh.fragmentShader = 'uniform sampler2D tCaus; uniform float uTime, uDayC; uniform vec3 cSand, cGrass, cGrassD, cRock, cDirt; flat varying vec4 vSplat; flat varying vec3 vFPos; varying vec3 vWPos;\n' +
      sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`
        float hsh = fract(sin(dot(floor(vFPos.xz * 1.7), vec2(12.9898, 78.233))) * 43758.5453); // variação de brilho por face
        float big = fract(sin(dot(floor(vFPos.xz / 23.0), vec2(39.3, 11.7))) * 9341.7);           // manchas grandes de grama seca
        vec4 w = max(vSplat, 0.0); w /= max(dot(w, vec4(1.0)), 1e-3);
        vec3 tcol = cSand * w.x + mix(cGrass, cGrassD, step(0.72, big) * 0.7) * w.y + cRock * w.z + cDirt * w.w;
        tcol *= 0.93 + hsh * 0.12;
        if (vWPos.y > -60.0) tcol *= mix(0.62, 1.0, smoothstep(${(SEA - 0.3).toFixed(2)}, ${(SEA + 0.7).toFixed(2)}, vWPos.y));
        // cáusticas: rede de luz dançando no fundo raso (duas camadas, min = linhas finas)
        float uw = smoothstep(${(SEA + 0.1).toFixed(2)}, ${(SEA - 0.35).toFixed(2)}, vWPos.y) * step(-60.0, vWPos.y);
        {
          float dd = max(${SEA.toFixed(2)} - vWPos.y, 0.0);
          vec2 cu = vWPos.xz * 0.16;
          float c = min(texture2D(tCaus, cu + vec2(uTime * 0.035, uTime * 0.02)).r, texture2D(tCaus, cu * 1.27 - vec2(uTime * 0.028, -uTime * 0.04)).r);
          tcol *= mix(vec3(1.0), vec3(0.72, 0.92, 0.98), uw * smoothstep(0.0, 6.0, dd));
          tcol += vec3(0.85, 1.0, 0.95) * c * 1.6 * uw * exp(-dd * 0.16) * uDayC;
        }
        diffuseColor.rgb *= tcol;`);
  };
  return m;
}

// ---------- folhagem (low-poly: blocos facetados e tiras sólidas, sem textura recortada) ----------
function foliageMaterial({ sway = 0.035, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = shared.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
      #endif
      float sw = max(position.y - (${sway.toFixed(3)} > 0.07 ? 0.05 : 1.2), 0.0) * ${sway.toFixed(3)};
      transformed.x += sin(uTime * 1.5 + ip.x * 0.21 + position.y * 0.4) * sw;
      transformed.z += cos(uTime * 1.2 + ip.z * 0.17 + position.x * 0.5) * sw;`);
  };
  return m;
}
const COL = h => new THREE.Color(h);
// prepara para o estilo: não indexada, sem UV, normal por face e uma cor por face = base × shade(centro da face)
function lowpoly(g, base, shade = () => 1, vary = 0.1) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.computeVertexNormals();
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    c.copy(base).multiplyScalar(shade(x, y, z) * (1 - vary / 2 + rnd() * vary));
    for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const merge = gs => mergeGeometries(gs.map(g => g.index ? g.toNonIndexed() : g));
// bloco de folhagem: icosaedro com vértices deslocados (mesmo deslocamento para o mesmo vértice = sem frestas)
function blob(x, y, z, r, detail = 0, squash = 0.8) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), c = p.getZ(i), h = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453, k = 0.82 + (h - Math.floor(h)) * 0.32;
    p.setXYZ(i, a * k + x, b * k * squash + y, c * k + z);
  }
  return g;
}
// tira de folha afinando na ponta, dobrada em V no meio (sólida: nada de transparência)
function strip(len, w, segs = 6, ws = 2) {
  const g = new THREE.PlaneGeometry(w, len, ws, segs).translate(0, len / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const s = Math.min(1, Math.max(0, p.getY(i) / len)), t = Math.max(0, Math.sin(Math.min(1, s * 1.15) * Math.PI)) ** 0.6; /* clamp: -5e-17 de arredondamento dava NaN */ p.setX(i, p.getX(i) * (0.25 + t * 0.75) * (1 - s * 0.55)); p.setZ(i, -Math.abs(p.getX(i)) * 0.35); }
  return g;
}
function trunk(h, r0, r1, bend, segs = 7) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 6, segs); g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h; p.setX(i, p.getX(i) + bend * y * y * h); }
  return g;
}
const both = (bark, leaf) => mergeGeometries([bark, leaf]); // um desenho por árvore: tronco e copa no mesmo material (cor por vértice)

// ---------- árvore com galhos ----------
// tronco curvo -> galhos (com ramos) -> blocos de folhagem nas pontas. Sombra por face: copa escura por dentro
// e por baixo, clara em cima e na borda; tronco escuro junto ao chão.
const UPV = new THREE.Vector3(0, 1, 0), _qq = new THREE.Quaternion();
function seg(a, b, r0, r1, radial = 5) {
  const d = b.clone().sub(a), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, radial, 1, true).translate(0, L / 2, 0);
  g.applyQuaternion(_qq.setFromUnitVectors(UPV, d.normalize())).translate(a.x, a.y, a.z);
  return g;
}
function branchyTree(o) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const at = t => V(o.lean * t * t * o.h, t * o.h, 0);
  const bark = [trunk(o.h, o.r, o.r * 0.5, o.lean, 6)], tips = [];
  if (o.roots) for (let i = 0; i < 5; i++) bark.push(new THREE.ConeGeometry(o.r * 1.1, o.h * 0.17, 4, 1).scale(0.35, 1, 1.3).translate(0, o.h * 0.085, o.r * 0.9).rotateY(i * 1.257 + rnd() * 0.3));
  for (let i = 0; i < o.limbs; i++) {
    const t = o.from + (1 - o.from) * (i + rnd() * 0.6) / o.limbs, base = at(Math.min(t, 0.97));
    const az = i * 2.399 + rnd() * 0.6, up = o.spread * (0.85 + rnd() * 0.3);
    const dir = V(Math.sin(up) * Math.cos(az), Math.cos(up), Math.sin(up) * Math.sin(az));
    const L = o.limbLen * (0.8 + rnd() * 0.4) * (1.15 - 0.35 * t), end = base.clone().addScaledVector(dir, L);
    end.y -= o.droop * L * 0.3;
    bark.push(seg(base, end, o.r * 0.42 * (1.1 - t * 0.5), o.r * 0.12));
    tips.push(end);
    const m = base.clone().lerp(end, 0.6), a2 = az + (rnd() < 0.5 ? 0.8 : -0.8);
    const d2 = V(Math.sin(up * 0.8) * Math.cos(a2), Math.cos(up * 0.8) + 0.2, Math.sin(up * 0.8) * Math.sin(a2)).normalize();
    const e2 = m.clone().addScaledVector(d2, L * (0.45 + rnd() * 0.2));
    bark.push(seg(m, e2, o.r * 0.14, o.r * 0.05, 4)); tips.push(e2);
  }
  tips.push(at(1).add(V(0, 0.3, 0)));
  const blobs = [], c = V(0, 0, 0);
  for (const tp of tips) { c.add(tp); blobs.push(blob(tp.x, tp.y + o.card * 0.12, tp.z, o.card * (0.5 + rnd() * 0.22), 0, 0.78)); }
  c.divideScalar(tips.length);
  for (let i = 0; i < (o.vines ?? 0); i++) { // cipós: tiras finas penduradas
    const tp = tips[Math.floor(rnd() * tips.length)], len = 1.5 + rnd() * 2.5;
    blobs.push(new THREE.PlaneGeometry(0.16, len, 1, 3).translate(0, -len / 2, 0).rotateY(rnd() * 3).translate(tp.x, tp.y, tp.z));
  }
  let y0 = 1e9, y1 = -1e9, R = 0;
  for (const tp of tips) { y0 = Math.min(y0, tp.y - o.card * 0.5); y1 = Math.max(y1, tp.y + o.card * 0.7); R = Math.max(R, Math.hypot(tp.x - c.x, tp.z - c.z) + o.card * 0.6); }
  const leaf = lowpoly(merge(blobs), o.tint, (x, y, z) => 0.62 + 0.3 * (y - y0) / (y1 - y0) + 0.22 * Math.hypot(x - c.x, z - c.z) / R);
  const b = lowpoly(merge(bark), COL(PAL.bark), (x, y) => 0.65 + 0.35 * Math.min(1, y / 2.5), 0.08);
  return both(b, leaf);
}

export function makeFoliage(tex) {
  const M = { bark: foliageMaterial({ sway: 0.01 }), palmBark: foliageMaterial({ sway: 0.012 }), leaf: foliageMaterial(), frond: foliageMaterial({ sway: 0.05, side: THREE.DoubleSide }),
    bush: foliageMaterial({ sway: 0.06 }), berry: foliageMaterial({ sway: 0.06 }) };
  M.barkV = M.bark; M.leafV = M.leaf;
  const TINTS = [COL(PAL.leaf), COL(PAL.leafL).lerp(COL(PAL.grassDry), 0.3), COL(PAL.forest)]; // verde médio, amarelado, escuro
  const treeV = TINTS.map((tint, i) => branchyTree({ h: 4.4 + i * 0.5 + rnd() * 0.4, r: 0.34, lean: (rnd() - 0.5) * 0.12, limbs: 6 + i, from: 0.45, limbLen: 1.9 + rnd() * 0.5, spread: 0.85 + rnd() * 0.2, droop: 0.2, card: 2 + rnd() * 0.4, tint }));
  const jungleV = TINTS.map((tint, i) => branchyTree({ h: 8.6 + i * 0.6 + rnd() * 0.6, r: 0.5, lean: (rnd() - 0.5) * 0.08, limbs: 7 + i, from: 0.62, limbLen: 2.8 + rnd() * 0.6, spread: 1.15 + rnd() * 0.15, droop: 0.4, card: 2.7 + rnd() * 0.5, roots: true, vines: 5 + i * 2, tint: tint.clone().multiplyScalar(0.85) }));

  // palmeira: tronco curvo em gomos (bend = quanto a copa sai do eixo, para +x) + frondes em tira, caídas
  const frondCol = COL(PAL.palm), palmBarkCol = COL(PAL.bark).lerp(COL(PAL.sand), 0.25);
  const palm = (bend, H = 6.2, nF = 9) => {
    const palmTrunk = lowpoly(trunk(H, 0.26, 0.15, bend, 9), palmBarkCol, (x, y) => 0.8 + 0.25 * Math.sin(y * 5.5), 0.06); // anéis do tronco
    const fronds = [], top = new THREE.Vector3(bend * H, H, 0);
    for (let f = 0; f < nF; f++) {
      const g = strip(3.8, 1.1, 7), p = g.attributes.position, a = f / nF * 6.283 + rnd() * 0.3, droop = 0.11 + rnd() * 0.06;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), s = p.getY(i), v = p.getZ(i), dx = Math.cos(a), dz = Math.sin(a);
        p.setXYZ(i, top.x + dx * s - dz * u, top.y + s * 0.45 - droop * s * s + v, top.z + dz * s + dx * u);
      }
      fronds.push(g);
    }
    const leaf = lowpoly(merge(fronds), frondCol, (x, y) => 0.75 + 0.3 * Math.min(1, Math.max(0, (y - top.y + 1.5) / 2)));
    return both(palmTrunk, leaf);
  };
  // palmeira anã (leque rente ao chão)
  const fan = [];
  for (let f = 0; f < 7; f++) {
    const g = strip(1.5, 0.5, 5), p = g.attributes.position, a = f / 7 * 6.283 + rnd() * 0.4, droop = 0.3 + rnd() * 0.15;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i), s = p.getY(i), v = p.getZ(i), dx = Math.cos(a), dz = Math.sin(a); p.setXYZ(i, dx * s * 0.8 - dz * u, 0.05 + s * 0.95 - droop * s * s + v, dz * s * 0.8 + dx * u); }
    fan.push(g);
  }
  // capim alto: lâminas finas
  const blade = (h, w, a, tilt) => { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-w, 0, 0), new THREE.Vector3(w, 0, 0), new THREE.Vector3(0, h, tilt)]); return g.rotateY(a); };
  const tallGrass = lowpoly(merge(Array.from({ length: 7 }, (_, i) => blade(0.7 + rnd() * 0.5, 0.05, i * 0.9 + rnd() * 0.4, 0.15 + rnd() * 0.2))), COL(PAL.grassDry), (x, y) => 0.75 + 0.35 * y, 0.15);
  // folhas largas saindo do chão, inclinadas para fora
  const big = [];
  for (let j = 0; j < 5; j++) { const l = 0.9 + rnd() * 0.4; big.push(strip(l, l * 0.7, 2).rotateX(0.55 + rnd() * 0.5).translate(0, 0.1 + rnd() * 0.3, 0).rotateY(j / 6 * 6.283 + rnd() * 0.5)); }
  const coco = new THREE.IcosahedronGeometry(0.17, 0); coco.deleteAttribute('uv');

  const bushBlobs = [], berryBlobs = [];
  for (let i = 0; i < 4; i++) { const a = i * 1.6; bushBlobs.push(blob(Math.cos(a) * 0.3, 0.45 + rnd() * 0.15, Math.sin(a) * 0.3, 0.42 + rnd() * 0.1)); }
  const bushGeo = lowpoly(merge(bushBlobs), COL(PAL.leaf).lerp(COL(PAL.grass), 0.4), (x, y) => 0.72 + 0.4 * y);
  for (let i = 0; i < 4; i++) { const a = i * 1.6; berryBlobs.push(blob(Math.cos(a) * 0.3, 0.5 + rnd() * 0.15, Math.sin(a) * 0.3, 0.45 + rnd() * 0.1)); }
  const berryLeaf = lowpoly(merge(berryBlobs), COL(PAL.forest), (x, y) => 0.75 + 0.4 * y), berries = [];
  for (let i = 0; i < 12; i++) { const a = rnd() * 6.283, h = 0.3 + rnd() * 0.6, r = 0.55 + rnd() * 0.12; berries.push(new THREE.IcosahedronGeometry(0.065, 0).translate(Math.cos(a) * r, h, Math.sin(a) * r)); }
  const berryGeo = merge([berryLeaf, lowpoly(merge(berries), COL(PAL.red), () => 1, 0.15)]);

  const stump = (r, h) => lowpoly(trunk(h, r, r * 0.9, 0, 1), COL(PAL.bark), (x, y) => 0.8 + 0.3 * y / h, 0.1);
  const fernGeo = lowpoly(merge(Array.from({ length: 5 }, (_, i) => strip(0.9, 0.32, 3, 1).rotateX(0.7 + rnd() * 0.3).rotateY(i * 1.26 + rnd() * 0.3))), COL(PAL.forest).lerp(COL(PAL.leafL), 0.35), (x, y) => 0.8 + 0.5 * y);
  const petals = [COL(PAL.yellow), COL(PAL.white), COL(PAL.red)];
  const flowerGeo = merge(Array.from({ length: 5 }, (_, i) => {
    const a = i * 1.3 + rnd(), r = 0.12 + rnd() * 0.2, h = 0.22 + rnd() * 0.18, x = Math.cos(a) * r, z = Math.sin(a) * r;
    return merge([lowpoly(blade(h, 0.015, a, 0.03).translate(x, 0, z), COL(PAL.grass), () => 0.85), lowpoly(new THREE.IcosahedronGeometry(0.05, 0).translate(x, h, z), petals[i % 3], () => 1, 0.1)]);
  }));
  return {
    jungle: { geo: jungleV[0], variants: jungleV, mat: M.leaf },
    jungle_dep: { geo: stump(0.55, 0.7), mat: M.bark },
    fern: { geo: fernGeo, mat: foliageMaterial({ sway: 0.08, side: THREE.DoubleSide }) },
    flower: { geo: flowerGeo, mat: foliageMaterial({ sway: 0.1, side: THREE.DoubleSide }) },
    tree: { geo: treeV[0], variants: treeV, mat: M.leaf },
    tree_dep: { geo: stump(0.38, 0.55), mat: M.bark },
    palm: { geo: null, variants: [palm(0.16), palm(0.22, 5.4, 8), palm(0.1, 7, 10)], mat: M.frond },
    palm_lean: { geo: null, variants: [palm(0.42), palm(0.5, 5.6, 8), palm(0.36, 6.8, 10)], mat: M.frond },
    barkMat: M.bark,
    fanpalm: { geo: lowpoly(merge(fan), frondCol, (x, y) => 0.75 + 0.4 * y), mat: M.frond },
    tallgrass: { geo: tallGrass, mat: foliageMaterial({ sway: 0.1, side: THREE.DoubleSide }) },
    bigleaf: { geo: lowpoly(merge(big), COL(PAL.leaf), (x, y) => 0.75 + 0.35 * y), mat: foliageMaterial({ sway: 0.05, side: THREE.DoubleSide }) },
    palm_dep: { geo: stump(0.27, 0.5), mat: M.palmBark },
    bush: { geo: bushGeo, mat: M.bush },
    berry: { geo: berryGeo, mat: M.berry },
    coco,
  };
}

// rocha low-poly: icosaedro deformado, facetado, musgo nas faces viradas para cima
export function rockGeometry(seed = 1) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = W.fbm(v.x * 1.3 + seed * 7, v.z * 1.3 + v.y * 1.7 + seed * 3);
    v.multiplyScalar(0.75 + n * 0.55); v.y = v.y * 0.72 + 0.3;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const f = lowpoly(mergeVerts(g), COL(PAL.rock), () => 1, 0.14), nr = f.attributes.normal, col = f.attributes.color, moss = COL(PAL.forest), c = new THREE.Color();
  for (let i = 0; i < nr.count; i += 3) if (nr.getY(i) > 0.72) { c.fromBufferAttribute(col, i).lerp(moss, 0.75); for (let j = 0; j < 3; j++) col.setXYZ(i + j, c.r, c.g, c.b); }
  return f;
}
function mergeVerts(g) {
  // IcosahedronGeometry não é indexada: junta vértices iguais para normais suaves
  g.deleteAttribute('normal');
  const p = g.attributes.position, map = new Map(), pos = [], uv = [], idx = [], u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    let k = map.get(key);
    if (k === undefined) { k = pos.length / 3; map.set(key, k); pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(u.getX(i), u.getY(i)); }
    idx.push(k);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(idx);
  return out;
}

// ---------- grama instanciada que acompanha o jogador ----------
export const grassUniforms = { uSunDir: waterUniforms.uSunDir, uLight: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(0.4, 0.45, 0.5) } };
export const GRASS_CLEAR_MAX = 48;
export const grassClear = { uClear: { value: Array.from({ length: GRASS_CLEAR_MAX }, () => new THREE.Vector4(0, 0, 0, 0)) }, uClearN: { value: 0 } };
// x, z, raio/meia-largura, w: 0 = círculo, 1 + ângulo = quadrado girado (canteiro)
export function setGrassClear(list) {
  const n = Math.min(list.length, GRASS_CLEAR_MAX);
  for (let i = 0; i < n; i++) grassClear.uClear.value[i].set(...list[i]);
  grassClear.uClearN.value = n;
}
export function makeGrass(heightTex, tex, N = 12000, R = 30) {
  // tufo low-poly: 3 lâminas triangulares sólidas (sem textura recortada, sem discard por pixel)
  const pts = [];
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.3, ca = Math.cos(a), sa = Math.sin(a), ox = Math.cos(a + 1.6) * 0.12, oz = Math.sin(a + 1.6) * 0.12, w = 0.07, lean = 0.12;
    pts.push(ox - sa * w, 0, oz - ca * w, ox + sa * w, 0, oz + ca * w, ox + ca * lean, 0.5, oz - sa * lean); }
  const ig = new THREE.InstancedBufferGeometry();
  ig.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const off = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { off[i * 3] = rnd() * 2 * R; off[i * 3 + 1] = rnd() * 2 * R; off[i * 3 + 2] = rnd(); }
  ig.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3)); ig.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    transparent: false, side: THREE.DoubleSide,
    uniforms: { ...grassUniforms, ...grassClear, ...HM2, uTime: shared.uTime, uHeight: { value: heightTex }, uExt: { value: HM_EXT }, cGrass: { value: new THREE.Color(PAL.grass) }, cDry: { value: new THREE.Color(PAL.grassDry) },
      uFogColor: waterUniforms.uFogColor, uFogNear: { value: 60 }, uFogFar: waterUniforms.uFogFar },
    vertexShader: /* glsl */`
      attribute vec3 aOff; uniform float uTime; uniform vec4 uClear[${GRASS_CLEAR_MAX}]; uniform int uClearN;
      ${GLSL_HEIGHT}
      ${GLSL_NOISE}
      varying float vH, vDist, vTint;
      void main(){
        float P = ${(2 * R).toFixed(1)};
        vec2 cam = cameraPosition.xz;
        vec2 wp = aOff.xy + floor((cam - aOff.xy) / P + 0.5) * P;
        vec4 t = terrainS(wp);
        float d = distance(wp, cam);
        float s = t.g * (1.0 - smoothstep(${(R * 0.55).toFixed(1)}, ${R.toFixed(1)}, d)) * (0.5 + aOff.z * 0.7) * step(${(SEA + 0.4).toFixed(2)}, t.r) * smoothstep(0.8, 2.2, d); // encolhe colado na câmera: não tampa a visão
        for (int i = 0; i < ${GRASS_CLEAR_MAX}; i++) {
          if (i >= uClearN) break;
          vec4 c = uClear[i]; vec2 q = wp - c.xy;
          if (c.w > 0.5) { float a = c.w - 1.0; q = abs(mat2(cos(a), sin(a), -sin(a), cos(a)) * q); if (max(q.x, q.y) < c.z) s = 0.0; }
          else if (length(q) < c.z) s = 0.0;
        }
        float a = aOff.z * 6.283; mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
        float tall = step(0.9, aOff.z); // ~1/10 dos tufos é capim alto
        vec3 p = position * s; p.y *= (0.65 + vnoise(wp * 0.06) * 0.9) * (1.0 + tall * 0.35); p.xz = rot * p.xz;
        p.x += sin(uTime * 2.0 + wp.x * 0.35 + wp.y * 0.2) * 0.13 * position.y * s;
        vec3 w = vec3(wp.x, t.r - 0.05, wp.y) + p;
        vH = position.y / 0.5; vDist = distance(w, cameraPosition);
        vTint = fract(sin(dot(floor(wp / 7.0), vec2(12.9898, 78.233))) * 43758.5453) * 0.6 + aOff.z * 0.4;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSunDir, uLight, uAmb, uFogColor, cGrass, cDry; uniform float uFogNear, uFogFar;
      varying float vH, vDist, vTint;
      void main(){
        vec3 base = mix(cGrass, cDry, step(0.62, vTint) * 0.8); // manchas de capim seco, iguais às do terreno
        vec3 col = base * mix(0.72, 1.12, vH) * (uAmb + uLight * (0.55 + 0.45 * max(uSunDir.y, 0.0)));
        col = mix(col, uFogColor, smoothstep(uFogNear * 4.0, uFogFar, vDist));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(ig, mat); mesh.frustumCulled = false;
  return mesh;
}

// ---------- feixe de luz volumétrico falso (farol) ----------
export function beamMaterial(color = 0xfff1c2, len = 70) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uLen: { value: len }, uI: { value: 0.32 } },
    vertexShader: /* glsl */`
      varying float vAlong; varying vec3 vN, vV;
      uniform float uLen;
      void main(){
        vAlong = clamp(position.x / uLen, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uI;
      varying float vAlong; varying vec3 vN, vV;
      void main(){
        float core = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);   // bordas do cone somem
        float fall = pow(1.0 - vAlong, 1.6) * smoothstep(0.0, 0.05, vAlong); // apaga com a distância
        gl_FragColor = vec4(uColor * uI * core * fall, 1.0);
      }`,
  });
}
