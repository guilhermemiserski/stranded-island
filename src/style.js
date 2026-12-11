// Direção de arte: low-poly facetado com cores chapadas de paleta (ver docs/ART_DIRECTION.md).
// Tudo o que entra na cena passa por aqui: modelos do Meshy perdem a textura pintada (vira uma cor por face,
// posterizada) e todos usam Lambert facetado: a mesma luz, o mesmo "corte" de faces e bem mais leve que PBR.
import * as THREE from 'three';

// paleta com papéis: novos assets (kiln, Meshy) devem usar estas cores
export const PAL = {
  sand: 0xe6cf98, sandWet: 0xc9ad74, grass: 0x6fae4a, grassDry: 0x9dba57, forest: 0x3f7d3a, leaf: 0x4f9a3e, leafL: 0x7cc251,
  palm: 0x5aa84a, bark: 0x7a5236, barkD: 0x5a3b28, rock: 0x8e8d86, rockD: 0x6d6c67, dirt: 0x9a7350,
  water: 0x2f9fb4, waterDeep: 0x14567a, foam: 0xf2f6f2, skin: 0xd09a72, cloth: 0xeeeae2, wood: 0xa57a4e, woodD: 0x6e4b31,
  red: 0xc8463a, yellow: 0xe6b441, white: 0xf4f1ea,
};

const K = 8; // cores por modelo (k-means): o ruído da textura pintada vira poucas cores limpas, como um asset low-poly feito à mão
const cache = new WeakMap();
function pixels(img) {
  let p = cache.get(img);
  if (p) return p;
  const w = Math.min(img.width, 256), h = Math.min(img.height, 256); // reduzida: é para tirar a média, não detalhe
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  p = { w, h, d: g.getImageData(0, 0, w, h).data }; cache.set(img, p);
  return p;
}
// k-means simples nas cores das faces (rgb linear); semente = faces espalhadas
function cluster(cols, k = K) {
  const n = cols.length / 3; if (n <= k) return cols;
  const C = []; for (let j = 0; j < k; j++) { const i = Math.floor((j + 0.5) / k * n) * 3; C.push([cols[i], cols[i + 1], cols[i + 2]]); }
  const lab = new Int32Array(n);
  for (let it = 0; it < 8; it++) {
    const S = C.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let b = 0, bd = 1e9; const r = cols[i * 3], g = cols[i * 3 + 1], bl = cols[i * 3 + 2];
      for (let j = 0; j < k; j++) { const d = (r - C[j][0]) ** 2 + (g - C[j][1]) ** 2 + (bl - C[j][2]) ** 2; if (d < bd) { bd = d; b = j; } }
      lab[i] = b; const s = S[b]; s[0] += r; s[1] += g; s[2] += bl; s[3]++;
    }
    S.forEach((s, j) => { if (s[3]) C[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  const out = new Float32Array(cols.length);
  for (let i = 0; i < n; i++) out.set(C[lab[i]], i * 3);
  return out;
}
// geometria não indexada com uma cor por face, amostrada da textura no centro de cada triângulo (+ cor do material)
export function bakeFaceColors(geo, tex, tint = new THREE.Color(1, 1, 1)) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const uv = g.attributes.uv, n = g.attributes.position.count, F = n / 3, face = new Float32Array(F * 3);
  const px = tex?.image && uv ? pixels(tex.image) : null, c = new THREE.Color();
  for (let i = 0; i < n; i += 3) {
    if (px) {
      let r = 0, gg = 0, b = 0;
      const su = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3, sv = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
      for (const [u, v] of [[su, sv], [uv.getX(i), uv.getY(i)], [uv.getX(i + 1), uv.getY(i + 1)], [uv.getX(i + 2), uv.getY(i + 2)]]) {
        const x = Math.min(px.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * px.w))), y = Math.min(px.h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * px.h))), k = (y * px.w + x) * 4;
        r += px.d[k]; gg += px.d[k + 1]; b += px.d[k + 2];
      }
      c.setRGB(r / 1020, gg / 1020, b / 1020, THREE.SRGBColorSpace);
    } else c.setRGB(1, 1, 1);
    c.multiply(tint);
    face.set([c.r, c.g, c.b], i); // face i/3 → posições i..i+2 (rgb)
  }
  const fc = px ? cluster(face) : face, vc = new Float32Array(n * 3); // poucas cores limpas por modelo
  if (px) for (let j = 0; j < fc.length; j++) fc[j] = Math.min(1, fc[j] * 1.18); // Lambert sem o realce especular do PBR: clareia um pouco
  for (let f = 0; f < F; f++) for (let j = 0; j < 3; j++) vc.set(fc.subarray(f * 3, f * 3 + 3), (f * 3 + j) * 3);
  g.setAttribute('color', new THREE.BufferAttribute(vc, 3));
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.computeVertexNormals(); // não indexada: normal por face
  return g;
}

// um material por combinação: poucas variantes de shader para a cena inteira
const mats = new Map();
export function flatMat({ color = 0xffffff, vc = false, side = THREE.FrontSide, transparent = false, opacity = 1 } = {}) {
  const k = `${color}|${vc}|${side}|${transparent}|${opacity}`;
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color, vertexColors: vc, flatShading: true, side, transparent, opacity }));
  return mats.get(k);
}

// cada material original vira UM Lambert (mesmo compartilhamento de antes: o jogo muda cor/opacidade de objetos
// específicos, então não dá para juntar materiais que eram separados)
const conv = new WeakMap();
function lambertFrom(m, baked) {
  let e = conv.get(m); if (!e) conv.set(m, e = {});
  const k = baked ? 'b' : 'c';
  e[k] ??= new THREE.MeshLambertMaterial({
    color: baked ? 0xffffff : m.color, vertexColors: baked || m.vertexColors, flatShading: true, side: m.side,
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, depthWrite: m.depthWrite, fog: m.fog,
    emissive: m.emissive ?? 0x000000, emissiveIntensity: m.emissiveIntensity ?? 1, emissiveMap: m.emissiveMap ?? null, // fogo, farol: continuam brilhando
  });
  return e[k];
}
const convertible = m => (m.isMeshStandardMaterial || m.isMeshPhongMaterial) && !Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile'); // shader próprio: não mexe

// converte um objeto inteiro (GLB do Meshy, grupo montado em código, a cena) para o estilo; idempotente
export function stylize(root) {
  root.traverse(o => {
    if (!o.isMesh || o.userData.styled) return;
    o.userData.styled = true;
    const arr = [].concat(o.material);
    if (!arr.every(convertible)) return; // Lambert/Basic/Shader: já no estilo ou é efeito
    if (arr.length > 1) { o.material = arr.map(m => lambertFrom(m, false)); return; }
    const m = arr[0];
    if (m.map) { o.geometry = bakeFaceColors(o.geometry, m.map, m.color); o.material = lambertFrom(m, true); }
    else o.material = lambertFrom(m, false);
  });
  return root;
}
