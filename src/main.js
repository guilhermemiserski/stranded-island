import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as W from './world.js';
import * as L from './logic.js';
import * as V from './visuals.js';
import { buildCave } from './cave.js';
import { stylize, flatMat } from './style.js';
import { itemIcon, ICONS } from './icons.js';
import { startNet, net } from './net.js';
let NETC = null; // modo online (src/net.js); null até o fim da inicialização
import { createCharacter, preloadCharacter, DEFAULT_LOOK, firstPersonArm, whenCharacterReady, PARTS, SKIN_TONES, HAIR_COLORS, CLOTH_COLORS } from './character.js';
import { createSeaLife } from './sealife.js';
import { createWeather } from './weather.js';
import { createAmbience } from './ambience.js';
import { createWildlife } from './wildlife.js';
import { createCreatures } from './creatures.js';
import * as RF from './raft.js';
import { createSeafaring } from './seafaring.js';

const { SEA, LAKE, BASE, heightAt, waterAt } = W;
const { ITEMS, NODES, RECIPES, OBJECTIVES, HOTBAR } = L;

// ============ configuração ============
const DAY_SECONDS = 600; // 1 dia de jogo = 10 min reais
const SWING = 0.55, COOK_TIME = 2, REACH = 3.6;
const BIND = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', jump: 'Space', interact: 'KeyE', rotate: 'KeyR', inventory: 'Tab', map: 'KeyM', journal: 'KeyJ', save: 'F5', load: 'F9', dive: 'KeyC', view: 'KeyV', skills: 'KeyK', dismantle: 'KeyX' };
const SAVE_KEY = 'stranded-island-save', SET_KEY = 'stranded-island-settings', SAVE_VERSION = 1, WORLD_VERSION = 2; // WORLD_VERSION: sobe quando o relevo muda (os índices dos nós mudam junto)
const DEBUG = new URLSearchParams(location.search).has('debug'); // roda sem pointer lock (QA automatizado)
const readJSON = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
const settings = { shake: true, volume: 0.6, sens: 0.0022, quality: 'auto', shadows: true, grass: true, fov: 70, showFps: false, view: 'first', ...readJSON(SET_KEY) };
const saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch { /* opcional */ } };
const BIND_DEFAULT = { ...BIND };
Object.assign(BIND, settings.binds); // teclas remapeadas pelo jogador
const BIND_LABEL = { forward: 'Andar para frente', back: 'Andar para trás', left: 'Esquerda', right: 'Direita', sprint: 'Correr', jump: 'Pular / subir nadando', interact: 'Interagir · coletar · segurar para assar', dive: 'Mergulhar (nadando)',
  rotate: 'Girar construção · apontar a vela', dismantle: 'Desmontar peça da jangada', inventory: 'Inventário e fabricação', skills: 'Habilidades', map: 'Mapa', journal: 'Diário', view: '1ª / 3ª pessoa', save: 'Salvar', load: 'Carregar' };
const keyName = code => ({ Space: 'Espaço', ShiftLeft: 'Shift', ShiftRight: 'Shift dir.', ControlLeft: 'Ctrl', ControlRight: 'Ctrl dir.', AltLeft: 'Alt', Tab: 'Tab', Enter: 'Enter', Backquote: '`' }[code]
  ?? code.replace(/^Key|^Digit|^Numpad/, '').replace(/^Arrow/, '↑').replace('↑Down', '↓').replace('↑Left', '←').replace('↑Right', '→'));
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ============ renderer / cena ============
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: DEBUG });
// escala de render ajustada pelo tempo de quadro (resolução dinâmica)
const RS = { max: Math.min(devicePixelRatio, 1.5), min: 0.5, scale: Math.min(devicePixelRatio, 1.5), acc: 0, n: 0, fps: 60, frame: 0 };
renderer.setPixelRatio(RS.scale);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap; // sombras de borda macia
renderer.shadowMap.autoUpdate = false; // atualizada a cada 2 quadros no loop
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.6;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 6000);
camera.rotation.order = 'YXZ';
scene.add(camera);
scene.fog = new THREE.Fog(0x9fc8dc, 200, 1100);
const hemi = new THREE.HemisphereLight(0xdff3ff, 0x6b6440, 0.8); // chão quente: a mata não fica preta
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 420 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06;
scene.add(hemi, sun, sun.target);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const TEX = V.makeTextures();
Object.assign(V.waterTex, { normal: TEX.waterNormal, foam: TEX.foam, caustics: TEX.caustics });

// ============ geometria low-poly ============
const rnd01 = k => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function part(geo, color, o = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.scale(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  g.rotateX(o.rx ?? 0); g.rotateZ(o.rz ?? 0); g.rotateY(o.ry ?? 0);
  g.translate(o.x ?? 0, o.y ?? 0, o.z ?? 0);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const f = 0.9 + 0.2 * rnd01(Math.floor(i / 3) + n); a[i * 3] = c.r * f; a[i * 3 + 1] = c.g * f; a[i * 3 + 2] = c.b * f; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.computeVertexNormals();
  return g;
}
const merge = (...p) => mergeGeometries(p);
const Cyl = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s);
const Ico = r => new THREE.IcosahedronGeometry(r, 0);
const Dod = r => new THREE.DodecahedronGeometry(r, 0);
const Cone = (r, h, s) => new THREE.ConeGeometry(r, h, s);
const Box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

const MODELS = {
  tree: merge(part(Cyl(0.22, 0.34, 3.4, 6), 0x6b4a2f, { y: 1.7 }), part(Ico(1.9), 0x3f8a3a, { y: 4.0, sy: 0.8 }),
    part(Ico(1.4), 0x4f9e43, { x: 0.6, y: 5.0, z: -0.3, sy: 0.85 }), part(Ico(1.2), 0x387a34, { x: -0.8, y: 4.6, z: 0.5 })),
  tree_dep: merge(part(Cyl(0.26, 0.36, 0.55, 6), 0x7a5536, { y: 0.27 }), part(Cyl(0.24, 0.24, 0.03, 6), 0xc9a27a, { y: 0.56 })),
  palm: merge(part(Cyl(0.16, 0.24, 2.1, 5), 0x8a6a45, { y: 1, rz: -0.08 }), part(Cyl(0.14, 0.17, 2, 5), 0x93714a, { x: 0.25, y: 2.9, rz: -0.18 }),
    part(Cyl(0.12, 0.15, 1.8, 5), 0x8a6a45, { x: 0.62, y: 4.7, rz: -0.28 }), part(Cone(2.9, 0.9, 7), 0x4f9b3e, { x: 0.9, y: 5.9 }),
    part(Cone(2.0, 0.8, 7), 0x5aab45, { x: 0.9, y: 6.3, ry: 0.4 }), part(Ico(0.2), 0x6b4a22, { x: 0.75, y: 5.45, z: 0.2 }), part(Ico(0.2), 0x6b4a22, { x: 1.05, y: 5.45, z: -0.15 })),
  palm_dep: merge(part(Cyl(0.18, 0.25, 0.5, 5), 0x8a6a45, { y: 0.25 }), part(Cyl(0.17, 0.17, 0.03, 5), 0xd2b48a, { y: 0.51 })),
  rock: merge(part(Dod(1), 0x8a8d8f, { y: 0.35, sy: 0.7 }), part(Dod(0.55), 0x9a9c9c, { x: 0.7, y: 0.2, z: 0.3, sy: 0.7 })),
  rock_dep: merge(part(Dod(0.35), 0x8a8d8f, { x: 0.3, y: 0.1, sy: 0.6 }), part(Dod(0.3), 0x7f8282, { x: -0.3, y: 0.1, z: 0.2, sy: 0.6 })),
  bush: merge(part(Ico(0.75), 0x7a9a3a, { y: 0.5, sy: 0.75 }), part(Ico(0.5), 0x8fae45, { x: 0.5, y: 0.35, z: 0.2 }),
    part(Cone(0.09, 1.2, 3), 0xb7c25e, { x: -0.3, y: 0.9, rz: 0.2 }), part(Cone(0.09, 1.1, 3), 0xb7c25e, { x: 0.2, y: 0.9, z: -0.3, rx: 0.2 })),
  bush_dep: part(Cone(0.3, 0.25, 5), 0x6b5a3a, { y: 0.12 }),
  berry: merge(part(Ico(0.8), 0x2f6b34, { y: 0.6, sy: 0.8 }), part(Ico(0.11), 0x4b3fa8, { x: 0.55, y: 0.75, z: 0.3 }), part(Ico(0.11), 0x4b3fa8, { x: -0.4, y: 0.95, z: 0.4 }),
    part(Ico(0.11), 0x4b3fa8, { x: 0.1, y: 0.7, z: -0.7 }), part(Ico(0.11), 0x5a49c0, { x: -0.6, y: 0.5, z: -0.3 })),
  berry_dep: part(Ico(0.55), 0x3b5f33, { y: 0.35, sy: 0.6 }),
  stick: merge(part(Cyl(0.05, 0.06, 1.1, 5), 0x7b5a3a, { y: 0.06, rz: Math.PI / 2 }), part(Cyl(0.035, 0.04, 0.5, 4), 0x6e4f32, { x: 0.15, y: 0.07, z: 0.12, rz: Math.PI / 2, ry: 0.7 })),
  pebble: merge(part(Dod(0.18), 0x8f8f8a, { y: 0.09, sy: 0.7 }), part(Dod(0.12), 0x7d7d78, { x: 0.2, y: 0.06, z: 0.1, sy: 0.7 })),
};
const FOL = V.makeFoliage(TEX);
const rockMat = flatMat({ vc: true }); // rocha low-poly: cor por face (V.rockGeometry)
const NODE_MODELS = {
  tree: FOL.tree, tree_dep: FOL.tree_dep, palm: FOL.palm, palm_dep: FOL.palm_dep, bush: FOL.bush, berry: FOL.berry,
  rock: { geo: V.rockGeometry(1), mat: rockMat }, rock_dep: { geo: V.rockGeometry(2).scale(0.45, 0.35, 0.45), mat: rockMat },
  bush_dep: { geo: MODELS.bush_dep, mat: null }, berry_dep: { geo: MODELS.berry_dep, mat: null },
  stick: { geo: MODELS.stick, mat: null }, pebble: { geo: MODELS.pebble, mat: null },
};
// frutas silvestres: usam o modelo do Meshy (plant_*.glb); até carregar, um arbusto provisório
const WILD = { wild_pineapple: ['pineapple', 1.1], wild_banana: ['banana', 3.4], wild_mango: ['mango', 4.2], wild_watermelon: ['watermelon', 1.4] };
for (const t of Object.keys(WILD)) { NODE_MODELS[t] = FOL.berry; NODE_MODELS[t + '_dep'] = { geo: MODELS.bush_dep, mat: null }; }
const FOCUS = { tree: 1.3, palm: 1.3, rock: 0.5, bush: 0.5, berry: 0.6, stick: 0.1, pebble: 0.1, wild_pineapple: 0.4, wild_banana: 1.2, wild_mango: 1.4, wild_watermelon: 0.3 };
const COLLIDE = { tree: 0.35, palm: 0.28, rock: 0.95, wild_mango: 0.3, wild_banana: 0.25 };
const CHIP = { tree: 0x8a6440, palm: 0x9a7a4a, rock: 0x9a9a96, bush: 0x9ab84e, berry: 0x4b3fa8, stick: 0x7b5a3a, pebble: 0x8f8f8a, wild_pineapple: 0xe8b23a, wild_banana: 0xf2d24a, wild_mango: 0xf08a2a, wild_watermelon: 0x4f9a3a };
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
for (const m of Object.values(NODE_MODELS)) m.mat ??= mat;
// ---- recursos da caverna ----
const oreGeo = (() => {
  const g = V.rockGeometry(5), c = g.attributes.color, p = g.attributes.position;
  for (let i = 0; i < c.count; i++) if (W.fbm(p.getX(i) * 3 + 7, p.getZ(i) * 3 + p.getY(i) * 2) > 0.58) c.setXYZ(i, 0.62, 0.33, 0.16); // veios de ferro
  return g;
})();
const crystalMat = new THREE.MeshStandardMaterial({ color: 0x8fe8ff, emissive: 0x29b8ff, emissiveIntensity: 1.4, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 });
const crystalGeo = mergeGeometries([[0, 0, 0, 1], [0.25, 0.4, 0.1, 0.7], [-0.2, -0.5, 0.15, 0.6], [0.1, 0.2, -0.25, 0.55], [-0.25, 0.6, -0.1, 0.45]].map(([x, rz, rx, sc]) =>
  new THREE.OctahedronGeometry(0.22, 0).scale(1, 3.2, 1).translate(0, 0.6, 0).rotateZ(rz).rotateX(rx).scale(sc, sc, sc).translate(x, 0, x * 0.5)));
const mushroomMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x3a2410, emissiveIntensity: 0.5, roughness: 0.7 });
const mushroomGeo = merge(...[[0, 0, 1], [0.25, 0.1, 0.7], [-0.2, 0.2, 0.8]].flatMap(([x, z, s]) => [
  part(Cyl(0.04 * s, 0.06 * s, 0.3 * s, 6), 0xe8dcc0, { x, z, y: 0.15 * s }),
  part(new THREE.SphereGeometry(0.16 * s, 8, 4, 0, 6.283, 0, Math.PI / 2), 0xc76a2a, { x, z, y: 0.28 * s })]));
const chestGeo = merge(part(Box(1, 0.55, 0.65), 0x6b4a2f, { y: 0.28 }), part(Box(1.04, 0.1, 0.69), 0x3a3a3a, { y: 0.4 }), part(Cyl(0.33, 0.33, 1, 8, 1), 0x7b5a3a, { y: 0.56, rz: Math.PI / 2, sy: 0.6 }));
Object.assign(NODE_MODELS, {
  ore_iron: { geo: oreGeo, mat: rockMat }, ore_iron_dep: NODE_MODELS.rock_dep,
  crystal: { geo: crystalGeo, mat: crystalMat }, crystal_dep: NODE_MODELS.rock_dep,
  mushroom: { geo: mushroomGeo, mat: mushroomMat }, mushroom_dep: { geo: MODELS.bush_dep, mat },
  chest: { geo: chestGeo, mat }, chest_dep: { geo: chestGeo, mat },
});
Object.assign(FOCUS, { ore_iron: 0.5, crystal: 0.6, mushroom: 0.15, chest: 0.45 });
Object.assign(COLLIDE, { ore_iron: 0.9, crystal: 0.35, chest: 0.6 });
Object.assign(CHIP, { ore_iron: 0x9a5a30, crystal: 0x8fe8ff, mushroom: 0xc76a2a, chest: 0x8a6440 });
// árvore da mata e garrafa
const bottleGeo = merge(part(Cyl(0.06, 0.07, 0.32, 8), 0x6fae9a, { y: 0.07, rz: Math.PI / 2 }), part(Cyl(0.03, 0.03, 0.08, 6), 0x8a6440, { x: 0.2, y: 0.07, rz: Math.PI / 2 }));
Object.assign(NODE_MODELS, { jungle: FOL.jungle, jungle_dep: FOL.jungle_dep, bottle: { geo: bottleGeo, mat } });
Object.assign(FOCUS, { jungle: 1.4, bottle: 0.08 });
Object.assign(COLLIDE, { jungle: 0.6 });
Object.assign(CHIP, { jungle: 0x7a5a3a, bottle: 0x9fd8c8 });
// palmeira inclinada, coco caído e concha
Object.assign(NODE_MODELS, {
  palm_lean: FOL.palm_lean, palm_lean_dep: FOL.palm_dep,
  coconut: { geo: merge(part(new THREE.IcosahedronGeometry(0.16, 1), 0x6b4a22, { y: 0.13, sy: 0.9 }), part(new THREE.IcosahedronGeometry(0.15, 1), 0x5e4020, { x: 0.25, y: 0.12, z: 0.1, sy: 0.9 })), mat },
  shell: { geo: merge(part(Cone(0.09, 0.07, 9), 0xf1d9c4, { y: 0.02, rx: Math.PI / 2, sy: 0.5 }), part(Cone(0.05, 0.04, 7), 0xe3a98c, { x: 0.13, y: 0.015, z: 0.05, rx: Math.PI / 2, sy: 0.5 })), mat },
});
Object.assign(FOCUS, { palm_lean: 1.3, coconut: 0.12, shell: 0.05 });
Object.assign(COLLIDE, { palm_lean: 0.28 });
Object.assign(CHIP, { palm_lean: 0x9a7a4a, coconut: 0x6b4a22, shell: 0xf1d9c4 });
// fundo do mar: ostra (abre com E) e coral (picareta)
const coralGeo = merge(...[[0, 0, 0.42, 0xe8736a], [0.14, 0.08, 0.3, 0xf2a65a], [-0.12, 0.1, 0.36, 0xd95f8c], [0.05, -0.14, 0.26, 0xf6d36a], [-0.16, -0.06, 0.3, 0xe8736a], [0.2, -0.1, 0.22, 0x9b6ad9]]
  .flatMap(([x, z, h, c], i) => [part(Cone(0.055, h, 5), c, { x, z, y: h / 2, rz: (i - 2.5) * 0.18 }), part(Ico(0.05), c, { x: x - (i - 2.5) * 0.18 * h / 2, z, y: h })]));
Object.assign(NODE_MODELS, {
  oyster: { geo: merge(part(Dod(0.17), 0x6f6a74, { y: 0.05, sy: 0.35 }), part(Dod(0.15), 0x948e99, { y: 0.1, sy: 0.25, rx: 0.25, z: 0.03 })), mat },
  coral: { geo: coralGeo, mat },
});
Object.assign(FOCUS, { oyster: 0.08, coral: 0.25 });
// ninho com ovos e esconderijos (caixote, bolsa impermeável, lata)
Object.assign(NODE_MODELS, {
  nest: { geo: merge(part(new THREE.TorusGeometry(0.22, 0.08, 5, 12).rotateX(Math.PI / 2), 0x8a6a3e, { y: 0.06 }), part(new THREE.SphereGeometry(0.06, 8, 6), 0xf3ead8, { x: 0.05, y: 0.08, sy: 1.25 }), part(new THREE.SphereGeometry(0.06, 8, 6), 0xece1c8, { x: -0.06, y: 0.08, z: 0.04, sy: 1.25 })), mat },
  nest_dep: { geo: part(new THREE.TorusGeometry(0.22, 0.08, 5, 12).rotateX(Math.PI / 2), 0x7a5c36, { y: 0.06 }), mat },
  stash_camp: { geo: merge(part(Box(0.8, 0.55, 0.55), 0x8a6a45, { y: 0.28 }), part(Box(0.84, 0.06, 0.59), 0x5e4630, { y: 0.45 }), part(Box(0.84, 0.06, 0.59), 0x5e4630, { y: 0.12 })), mat },
  stash_falls: { geo: merge(part(new THREE.SphereGeometry(0.28, 10, 8), 0x4e5a3a, { y: 0.22, sy: 0.8 }), part(Cyl(0.03, 0.03, 0.5, 5), 0x3a2a1a, { y: 0.4, rz: 1.2 })), mat },
  stash_summit: { geo: merge(part(Cyl(0.13, 0.13, 0.32, 10), 0x8a4a2a, { y: 0.16 }), part(Cyl(0.135, 0.135, 0.03, 10), 0x5a3020, { y: 0.32 })), mat },
});
Object.assign(FOCUS, { nest: 0.1, stash_camp: 0.3, stash_falls: 0.2, stash_summit: 0.15 });
// Ilha das Palmeiras: touceira de bambu e o bote afundado
{
  const stalks = [];
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9, r = 0.15 + (k % 3) * 0.12, h = 4.5 + (k % 4) * 0.8, x = Math.cos(a) * r, z = Math.sin(a) * r, tilt = 0; // hastes retas (inclinar desalinhava os nós)
    stalks.push(part(Cyl(0.05, 0.065, h, 6), k % 2 ? 0x9ab54e : 0x86a843, { x, z, y: h / 2, rz: tilt, rx: tilt * 0.6 }));
    for (let n = 1; n < h; n += 0.9) stalks.push(part(Cyl(0.075, 0.075, 0.05, 6), 0x6f8a36, { x: x - Math.sin(tilt) * n, z: z + Math.sin(tilt * 0.6) * n, y: n }));
    for (let l = 0; l < 3; l++) stalks.push(part(Cone(0.1, 0.8, 3), 0x8fc25a, { x: x + Math.cos(a + l * 2) * 0.35 - Math.sin(tilt) * h, z: z + Math.sin(a + l * 2) * 0.35 + Math.sin(tilt * 0.6) * h, y: h - 0.3 - l * 0.4, rz: 1.1, ry: a + l * 2, sx: 0.4 }));
  }
  const boat = merge(part(new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0x6b4a2f, { y: 0.35, sx: 1.9, sy: 0.5, sz: 0.65 }), part(Box(0.12, 0.05, 1.1), 0x5e3f26, { x: 0.4, y: 0.3 }), part(Box(1.4, 0.04, 0.2), 0x8a6a45, { x: -0.6, y: 0.33, z: 0.3, ry: 0.4 }), part(Cyl(0.04, 0.05, 1.6, 5), 0x6b4a2f, { x: 0.9, y: 0.6, rz: 0.9 }));
  Object.assign(NODE_MODELS, { bamboo: { geo: merge(...stalks), mat }, bamboo_dep: { geo: merge(...[0, 1, 2].map(k => part(Cyl(0.06, 0.07, 0.35, 6), 0x86a843, { x: Math.cos(k * 2) * 0.2, z: Math.sin(k * 2) * 0.2, y: 0.17 }))), mat },
    stash_boat: { geo: boat, mat: Object.assign(mat.clone(), { side: THREE.DoubleSide }) } });
  NODE_MODELS.sunk_crate = { geo: merge(part(Box(0.9, 0.6, 0.6), 0xb08a5a, { y: 0.2, rz: 0.12 }), part(Box(0.95, 0.06, 0.65), 0x7aa07a, { y: 0.45, rz: 0.12 }), part(Box(0.06, 0.62, 0.62), 0x6a8a6a, { x: 0.3, y: 0.2, rz: 0.12 })), mat }; // cores claras: no fundo a face na sombra fica quase preta
  Object.assign(FOCUS, { bamboo: 1.2, stash_boat: 0.4, sunk_crate: 0.3 }); CHIP.sunk_crate = 0x6b5236;
  // ilhas 3–6
  const herb = merge(...[0, 1, 2, 3, 4].map(k => part(Cone(0.07, 0.5, 4), k % 2 ? 0x6fae5a : 0x8fca6a, { x: Math.cos(k * 1.26) * 0.12, z: Math.sin(k * 1.26) * 0.12, y: 0.25, rz: Math.cos(k * 1.26) * 0.3, rx: Math.sin(k * 1.26) * 0.3 })),
    ...[0, 1, 2].map(k => part(new THREE.SphereGeometry(0.045, 6, 4), 0xc58ae0, { x: Math.cos(k * 2.1) * 0.15, z: Math.sin(k * 2.1) * 0.15, y: 0.5 })));
  const ruins = merge(part(Box(1.6, 0.5, 1.0), 0x8f8a7a, { y: 0.25 }), part(Box(0.35, 1.8, 0.35), 0x9a9584, { x: -0.9, y: 0.9, z: -0.6, rz: 0.08 }), part(Box(0.35, 1.2, 0.35), 0x8a8574, { x: 0.95, y: 0.6, z: -0.6 }), part(Box(1.2, 0.25, 0.4), 0x7e7a6c, { x: 1.2, y: 0.12, z: 0.6, ry: 0.6 }), part(Box(0.3, 0.06, 0.3), 0xb9ffe0, { y: 0.53 }));
  const locker = merge(part(Box(0.7, 1.4, 0.5), 0x7d8a92, { y: 0.7 }), part(Box(0.02, 1.2, 0.42), 0x5a656c, { x: 0.36, y: 0.7 }), part(Box(0.05, 0.12, 0.05), 0xd8b04a, { x: 0.38, y: 0.8, z: 0.12 }));
  const desk = merge(part(Box(1.4, 0.08, 0.7), 0x8a8e90, { y: 0.8 }), ...[[-0.6, -0.28], [0.6, -0.28], [-0.6, 0.28], [0.6, 0.28]].map(([x, z]) => part(Box(0.06, 0.8, 0.06), 0x5a656c, { x, z, y: 0.4 })), part(Box(0.5, 0.3, 0.35), 0x3a4a52, { x: 0.2, y: 0.99 }), part(Box(0.3, 0.02, 0.22), 0xe8e0c8, { x: -0.4, y: 0.85, ry: 0.3 }));
  Object.assign(NODE_MODELS, { herb: { geo: herb, mat }, herb_dep: { geo: part(Cone(0.05, 0.12, 4), 0x6fae5a, { y: 0.06 }), mat }, stash_ruins: { geo: ruins, mat },
    stash_wreck: { geo: NODE_MODELS.stash_boat.geo.clone().scale(1.6, 1.6, 1.6), mat: NODE_MODELS.stash_boat.mat }, station_crate: { geo: locker, mat }, stash_station: { geo: desk, mat } });
  Object.assign(FOCUS, { herb: 0.3, stash_ruins: 0.5, stash_wreck: 0.5, station_crate: 0.8, stash_station: 0.9 }); Object.assign(COLLIDE, { stash_ruins: 1.0, stash_wreck: 1.4, station_crate: 0.45, stash_station: 0.8 });
  Object.assign(CHIP, { herb: 0x8fca6a, stash_ruins: 0x8f8a7a, stash_wreck: 0x6b4a2f, station_crate: 0x7d8a92, stash_station: 0x8a8e90 }); Object.assign(COLLIDE, { bamboo: 0.4, stash_boat: 1.0 }); Object.assign(CHIP, { bamboo: 0x9ab54e, stash_boat: 0x6b4a2f });
}
Object.assign(CHIP, { nest: 0x8a6a3e, stash_camp: 0x8a6a45, stash_falls: 0x4e5a3a, stash_summit: 0x8a4a2a });
Object.assign(CHIP, { oyster: 0xd8d2dc, coral: 0xe8736a });

// ============ terreno ============
const COL = { deep: 0x6d8f86, wet: 0xc9b07a, sand: 0xe6cf96, mud: 0xa8936a, grass: 0x6fa046, grass2: 0x86b04f, forest: 0x4d8a3a, dirt: 0x8a6a45, rock: 0x8b8a84, rockHi: 0xb0ada4 };
function terrainColor(x, y, z, ny, c) {
  let hex;
  const t = W.coastDist(x, z);
  if (y < SEA - 2.5) hex = COL.deep;
  else if (y < SEA + 0.35) hex = COL.wet;
  else if (ny < 0.74 || y > 44) hex = y > 50 ? COL.rockHi : COL.rock;
  else if (t < 22 && y < SEA + 3.2) hex = COL.sand;
  else if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 4) hex = COL.mud;
  else if ((() => { const r = W.riverInfo(x, z); return r.s < W.RIVER_END && r.d < 6; })()) hex = COL.mud;
  else if (Math.hypot(x - BASE.x, z - BASE.z) < BASE.r + 2) hex = W.fbm(x / 6, z / 6) > 0.55 ? COL.dirt : COL.grass2;
  else if (W.fbm(x / 48 + 11, z / 48 - 4) > 0.47) hex = COL.forest;
  else hex = W.fbm(x / 20, z / 20) > 0.5 ? COL.grass2 : COL.grass;
  return c.setHex(hex).multiplyScalar(0.94 + 0.12 * rnd01(x * 3.1 + z * 7.7));
}
const OVERWORLD = []; // malhas da superfície (escondidas dentro da caverna)
// terreno da Ilha das Palmeiras: malha própria (a da ilha principal cobre só ±220 m)
function islandTerrain(cx, cz, ext, segs, weights) {
  const g = new THREE.PlaneGeometry(ext * 2, ext * 2, segs, segs); g.rotateX(-Math.PI / 2); g.translate(cx, 0, cz);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // perto da borda a malha afunda: sem quadrado visível no fundo do mar
    const x = p.getX(i), z = p.getZ(i), d = ext - Math.max(Math.abs(x - cx), Math.abs(z - cz));
    p.setY(i, THREE.MathUtils.lerp(SEA - 14, heightAt(x, z), smooth(0, 30, d)));
  }
  g.computeVertexNormals();
  const nor = g.attributes.normal, splat = new Float32Array(p.count * 4), col = new Float32Array(p.count * 3).fill(1);
  for (let i = 0; i < p.count; i++) splat.set(weights(p.getX(i), p.getY(i), p.getZ(i), nor.getY(i)), i * 4);
  g.setAttribute('splat', new THREE.BufferAttribute(splat, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const HEIGHT_TEX = V.makeHeightTexture();
{ // mapa de altura próprio da Ilha das Palmeiras (água turquesa no raso e grama)
  const t2 = V.makeHeightTexture(320, W.PALMS.x, W.PALMS.z, W.PALMS.ext, (x, h, z, ny) => (h > SEA + 1.6 && ny > 0.85 ? 1 : 0));
  V.HM2.uHeight2.value = t2; V.HM2.uExt2.value = W.PALMS.ext; V.HM2.uC2.value.set(W.PALMS.x, W.PALMS.z);
}
// ponytail: um só mapa detalhado, trocado para a ilha mais próxima (~0,1 s de recálculo na troca). Vários mapas se a troca pesar.
const HM2_ISLES = [{ id: 'palms', x: W.PALMS.x, z: W.PALMS.z, ext: W.PALMS.ext, type: 'palms' }, ...W.ISLES];
let hm2Id = 'palms';
function updateHM2() {
  const I = HM2_ISLES.reduce((a, b) => (Math.hypot(P.x - a.x, P.z - a.z) <= Math.hypot(P.x - b.x, P.z - b.z) ? a : b));
  if (I.id === hm2Id || Math.hypot(P.x - I.x, P.z - I.z) > I.ext + 250) return;
  hm2Id = I.id; V.HM2.uHeight2.value.dispose();
  V.HM2.uHeight2.value = V.makeHeightTexture(256, I.x, I.z, I.ext, (x, h, z, ny) => (h > SEA + 1.6 && ny > 0.85 && I.type !== 'cliff' && I.type !== 'flat' ? 1 : 0));
  V.HM2.uExt2.value = I.ext; V.HM2.uC2.value.set(I.x, I.z);
}
{
  const g = new THREE.PlaneGeometry(W.TERRAIN_SIZE, W.TERRAIN_SIZE, 256, 256);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const nor = g.attributes.normal, splat = new Float32Array(p.count * 4), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    splat.set(V.terrainWeights(x, y, z, nor.getY(i)), i * 4);
    // tom: floresta mais escura, variação larga
    const f = W.fbm(x / 48 + 11, z / 48 - 4) > 0.47 ? 0.78 : 1, v = 0.9 + 0.2 * W.fbm(x / 30, z / 30);
    col.set([f * v, f * v * 1.02, f * v * 0.95], i * 3);
  }
  g.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, V.terrainMaterial(TEX));
  mesh.receiveShadow = true;
  scene.add(mesh); OVERWORLD.push(mesh);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshBasicMaterial({ color: 0x0b2f45 }));
  bed.rotation.x = -Math.PI / 2; bed.position.y = SEA - 16.5; scene.add(bed);
}

// ============ água ============
const seaMat = V.waterMaterial(HEIGHT_TEX, { wave: 1 });
const FRESH_MAT = V.waterMaterial(HEIGHT_TEX, { wave: 0.05, deep: 0x0d4a4a, shallow: 0x3fae9a }); // lago, rio e poço da cachoeira
const ocean = new THREE.Mesh(V.oceanGeometry(), seaMat);
ocean.frustumCulled = false; ocean.renderOrder = 1; scene.add(ocean);
{
  const freshMat = FRESH_MAT;
  const lake = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 0.6, 64, 0, 6.283).rotateX(-Math.PI / 2).translate(LAKE.x, LAKE.level, LAKE.z), freshMat);
  lake.renderOrder = 1; scene.add(lake);
  const v = [], idx = [];
  for (let s = 0, k = 0; s <= W.RIVER_END + 0.012; s += 0.004, k++) {
    const p = W.riverPoint(s), y = W.riverY(Math.min(s, W.RIVER_END)) + 0.03;
    v.push(p.x - p.tz * 4.3, y, p.z + p.tx * 4.3, p.x + p.tz * 4.3, y, p.z - p.tx * 4.3);
    if (k) idx.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); rg.setIndex(idx);
  const river = new THREE.Mesh(rg, freshMat); river.renderOrder = 1; scene.add(river);
}
const SKY = V.makeSky(TEX);
scene.add(SKY.sky, SKY.stars, SKY.clouds);
const grass = V.makeGrass(HEIGHT_TEX, TEX);
scene.add(grass);

// ============ modelos externos (GLB) ============
const gltf = new GLTFLoader();
// carrega um GLB, centraliza na base e escala para `size` metros no maior eixo (horizontal, ou qualquer um com anyAxis)
function loadModel(url, size, onLoad, { anyAxis = false, alignY = false } = {}) {
  gltf.load(url, ({ scene: m }) => {
    let box = new THREE.Box3().setFromObject(m), dim = box.getSize(new THREE.Vector3());
    if (alignY) { // ferramentas: eixo mais longo vira o cabo (vertical)
      if (dim.x > dim.y && dim.x >= dim.z) m.rotation.z = Math.PI / 2; else if (dim.z > dim.y) m.rotation.x = Math.PI / 2;
      m.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(m); dim = box.getSize(new THREE.Vector3());
    }
    const s = size / (anyAxis ? Math.max(dim.x, dim.y, dim.z) : Math.max(dim.x, dim.z));
    const g = new THREE.Group();
    m.position.x -= (box.min.x + box.max.x) / 2; m.position.y -= box.min.y; m.position.z -= (box.min.z + box.max.z) / 2;
    g.add(m); g.scale.setScalar(s);
    // sem mapa de ambiente na cena, metal vira preto: modelos do Meshy ficam foscos
    m.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    stylize(m); // textura pintada do Meshy vira cor chapada por face (mesmo estilo do resto)
    onLoad(g);
  }, undefined, e => console.warn('modelo não carregou, usando provisório:', url, e?.message ?? e));
}

// mesma normalização do loadModel, mas devolve geometria + material "assados" (para InstancedMesh)
function loadBaked(url, size, onLoad, opts) {
  loadModel(url, size, g => {
    g.updateMatrixWorld(true);
    let mesh = null; g.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
    if (mesh) onLoad(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), mesh.material);
  }, opts);
}

// ============ marcos (naufrágio, caverna, juncos) ============
{
  const wreck = new THREE.Mesh(merge(
    part(Box(9, 2.2, 3.2), 0x5a3d26, { y: 0.4 }), part(Box(8.6, 0.2, 2.8), 0x8a6a45, { y: 1.5 }),
    part(Cone(1.6, 2.6, 4), 0x5a3d26, { x: 5.6, y: 0.4, rz: -Math.PI / 2, ry: Math.PI / 4 }),
    part(Cyl(0.15, 0.18, 4.5, 6), 0x6b4a2f, { x: -1, y: 3.6, rz: 0.35 }), part(Box(2.4, 1.6, 0.05), 0xd9cfb5, { x: -1.6, y: 4.4, rz: 0.35 }),
  ), mat);
  wreck.position.set(W.WRECK.x, heightAt(W.WRECK.x, W.WRECK.z) + 0.2, W.WRECK.z);
  wreck.rotation.set(0.05, 0.5, 0.22); wreck.castShadow = true; scene.add(wreck);
  // modelo do Meshy substitui o provisório quando carrega; sem ele, o provisório fica
  loadModel('assets/meshy/wreck.glb', 10, m => {
    m.position.set(W.WRECK.x, heightAt(W.WRECK.x, W.WRECK.z) - 0.35, W.WRECK.z);
    m.rotation.set(0.04, 0.5, 0.18);
    scene.add(m); scene.remove(wreck); collideFromMesh(m);
  });
  const crates = new THREE.Mesh(merge(part(Box(0.9, 0.9, 0.9), 0x9a7448, { y: 0.45 }), part(Box(0.7, 0.7, 0.7), 0x8a6a45, { x: 1.1, y: 0.35, z: 0.4, ry: 0.5 }),
    part(Cyl(0.4, 0.4, 1, 8), 0x6b4a2f, { x: -1, y: 0.4, z: 0.6, rx: Math.PI / 2 })), mat);
  const cx = W.SPAWN.x + 5, cz = W.SPAWN.z + 4;
  crates.position.set(cx, heightAt(cx, cz), cz); crates.castShadow = true; scene.add(crates);
  loadModel('assets/meshy/crates.glb', 2.8, m => { m.position.copy(crates.position).y -= 0.05; m.rotation.y = 0.7; scene.add(m); scene.remove(crates); collideFromMesh(m, 0.8); });

  const cave = new THREE.Group();
  const arch = new THREE.Mesh(merge(part(Dod(2.2), 0x6f6e69, { x: -2.6, y: 1.6, sy: 1.3 }), part(Dod(2.2), 0x76756f, { x: 2.6, y: 1.6, sy: 1.3 }),
    part(Dod(2.6), 0x6a6964, { y: 4.2, sx: 1.6, sy: 0.7 })), mat);
  const dark = new THREE.Mesh(new THREE.BoxGeometry(3, 3.4, 0.6), new THREE.MeshBasicMaterial({ color: 0x050505 }));
  dark.position.set(0, 1.7, -0.6);
  cave.add(arch, dark); cave.position.set(-42, heightAt(-42, -96) - 0.4, -96); cave.rotation.y = 0.3; scene.add(cave);
  loadModel('assets/meshy/cave.glb', 13, m => { let lo = 1e9; for (let a = 0; a < 6.28; a += 0.5) lo = Math.min(lo, heightAt(cave.position.x + Math.cos(a) * 6, cave.position.z + Math.sin(a) * 6)); m.position.set(cave.position.x, lo - 0.8, cave.position.z); m.rotation.y = Math.atan2(W.CAVE.mouth.x - W.RIDGE.x, W.CAVE.mouth.z - W.RIDGE.z); m.traverse(o => { if (o.isMesh) o.material.color.setScalar(4.5); }); // textura do Meshy veio muito escura
    // fundo escuro atrás do arco: lê como boca de caverna, não como janela
    const yaw = m.rotation.y, mouthDark = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 6.5).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0x030303 })); // plano de face única: de trás não aparece (antes era uma caixa que vazava atrás da serra)
    const bx = cave.position.x - Math.sin(yaw) * 0.8, bz = cave.position.z - Math.cos(yaw) * 0.8;
    mouthDark.position.set(bx, Math.max(lo + 2.6, heightAt(bx, bz) + 1.2), bz); mouthDark.rotation.y = yaw;
    scene.add(m, mouthDark); OVERWORLD.push(m, mouthDark); scene.remove(cave);
    // rochedos atrás e dos lados: o arco vira um afloramento da serra (antes as costas pretas apareciam de longe)
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rocks = new THREE.Group();
    for (const [side, back, sc] of [[-5.2, 2.5, 4.2], [5.2, 2.5, 4.4], [0, 6, 6.5], [-3.5, 6.5, 5], [3.8, 6.5, 5.2], [-7, -0.5, 3], [7, -0.5, 3.2]]) {
      const x = cave.position.x + fz * side - fx * back, z = cave.position.z - fx * side - fz * back;
      const r = new THREE.Mesh(V.rockGeometry(30 + side + back), rockMat); r.scale.set(sc, sc * 0.9, sc); r.position.set(x, heightAt(x, z) - sc * 0.25, z); r.rotation.y = side + back;
      r.castShadow = r.receiveShadow = true; rocks.add(r);
    }
    scene.add(rocks); OVERWORLD.push(rocks); });

  const reedGeo = merge(part(Cone(0.05, 1.6, 3), 0x7f9a45, { y: 0.8 }), part(Cone(0.05, 1.3, 3), 0x91a94f, { x: 0.15, y: 0.65, rz: 0.15 }), part(Cyl(0.06, 0.06, 0.3, 4), 0x6b4a2f, { x: -0.05, y: 1.5 }));
  const reeds = new THREE.InstancedMesh(reedGeo, mat, 140), m = new THREE.Matrix4();
  for (let i = 0; i < 140; i++) {
    const a = rnd01(i) * 6.283, r = LAKE.r - 1.5 + rnd01(i + 99) * 4, x = LAKE.x + Math.cos(a) * r, z = LAKE.z + Math.sin(a) * r;
    m.makeRotationY(a).setPosition(x, heightAt(x, z) - 0.1, z); reeds.setMatrixAt(i, m);
  }
  scene.add(reeds);
}

// ============ praia do pôr do sol: cabana, cerca, barris, píer, pilares no mar ============
const STATIC_COLLIDE = []; // [x, z, raio] de props fixos
// colisão de um prop a partir da própria malha: células ocupadas até 2,5 m acima do chão viram círculos
// (o casco do barco bloqueia; mastro e vela não). Segue o formato real, inclinado ou não.
function collideFromMesh(obj, cell = 1.2) {
  obj.updateMatrixWorld(true);
  const seen = new Set(), v = new THREE.Vector3();
  obj.traverse(o => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 4000));
    for (let i = 0; i < p.count; i += step) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (v.y > heightAt(v.x, v.z) + 2.5) continue;
      const gx = Math.round(v.x / cell), gz = Math.round(v.z / cell), k = gx + ',' + gz;
      if (!seen.has(k)) { seen.add(k); STATIC_COLLIDE.push([gx * cell, gz * cell, cell * 0.6]); }
    }
  });
}
const STRUCT_ICON = { campfire: '🔥', shelter: '⛺', plot: '🌱', hammock: '🏝️', lighthouse: '🗼' };
let sunsetTarp = null; // lona rasgada da Praia do Pôr do Sol (balança em updateScenery)
const DOCK = { on: false, x0: 0, z0: 0, dx: 0, dz: 0, len: 6.5, half: 0.95, y: SEA + 0.9 };
{
  const c = W.SUNSET, shore = W.SUNSET_SHORE;
  let ox = shore.x - c.x, oz = shore.z - c.z; const ol = Math.hypot(ox, oz); ox /= ol; oz /= ol; // direção do mar
  const seaYaw = Math.atan2(ox, oz), at = (fw, side) => [c.x + ox * fw - oz * side, c.z + oz * fw + ox * side];
  // cabana de frente para o mar
  const [hx, hz] = at(-4, -2);
  loadModel('assets/meshy/hut.glb', 7, m => { m.position.set(hx, heightAt(hx, hz) - 0.4, hz); m.rotation.order = 'YXZ'; m.rotation.set(0.05, seaYaw, 0.07); scene.add(m); OVERWORLD.push(m); }); // abandonada: afundou e entortou
  STATIC_COLLIDE.push([hx, hz, 3.2]);
  // cerca em arco atrás do acampamento
  for (let i = 0; i < 7; i++) {
    if (i === 2 || i === 5) continue; // tábuas que o vento levou
    const a = -1.25 + i * 0.42, r = 9, fx = c.x - ox * Math.cos(a) * r - oz * Math.sin(a) * r, fz = c.z - oz * Math.cos(a) * r + ox * Math.sin(a) * r, down = i === 1 || i === 4;
    loadModel('assets/meshy/fence.glb', 2.3, m => { m.position.set(fx, heightAt(fx, fz) - (down ? 0.25 : 0.1), fz); m.rotation.order = 'YXZ'; m.rotation.set(down ? 1.35 : (rnd01(i) - 0.5) * 0.35, seaYaw + a + Math.PI / 2, (rnd01(i * 3) - 0.5) * 0.25); scene.add(m); OVERWORLD.push(m); }); // caída ou torta
    if (!down) STATIC_COLLIDE.push([fx, fz, 0.6]);
  }
  // barris
  for (const [fw, side, rot, tip] of [[-1.5, 2.5, 0.3, 0], [-2.2, 3.4, 1.1, 0], [0.6, 4.4, 2, 1]]) {
    const [bx, bz] = at(fw, side);
    loadModel('assets/meshy/barrel.glb', 0.75, m => { m.position.set(bx, heightAt(bx, bz) - 0.02 + tip * 0.3, bz); m.rotation.order = 'YXZ'; m.rotation.set(0, rot, tip * Math.PI / 2); scene.add(m); OVERWORLD.push(m); }); // um tombado
    STATIC_COLLIDE.push([bx, bz, 0.45]);
  }
  // píer saindo da beira para o mar (dá para andar e pescar dele)
  Object.assign(DOCK, { x0: shore.x - ox * 1.5, z0: shore.z - oz * 1.5, dx: ox, dz: oz });
  loadModel('assets/meshy/dock.glb', DOCK.len, m => {
    m.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m), sz = b.getSize(new THREE.Vector3());
    m.rotation.y = seaYaw - (sz.x > sz.z ? Math.PI / 2 : 0);
    const cx = DOCK.x0 + ox * DOCK.len / 2, cz = DOCK.z0 + oz * DOCK.len / 2;
    m.position.set(cx, 0, cz); m.updateMatrixWorld(true);
    // acha o topo do deck com um raio de cima para baixo (os postes ficam nas bordas) e põe o deck 0,6 m acima do mar
    const hit = new THREE.Raycaster(new THREE.Vector3(cx, 50, cz), new THREE.Vector3(0, -1, 0)).intersectObject(m, true)[0];
    const deck = hit ? hit.point.y : new THREE.Box3().setFromObject(m).max.y;
    m.position.y = SEA + 0.6 - deck;
    scene.add(m); OVERWORLD.push(m);
    DOCK.y = SEA + 0.6; DOCK.on = true;
  });
  { // restos do acampamento: caixotes quebrados, tábuas, troncos, lona rasgada num mastro quebrado, "SOS" de pedras, bote afundado
    const junk = [], plank = (fw, side, ry, len = 1.1, y = 0.03, rx = 0) => { const [x, z] = at(fw, side); junk.push(part(Box(len, 0.05, 0.16), rnd01(fw * 7 + side) > 0.5 ? 0x8a6a45 : 0x7b5a3a, { x: x - c.x, y: heightAt(x, z) - heightAt(c.x, c.z) + y, z: z - c.z, ry, rx })); };
    for (let i = 0; i < 9; i++) plank(-2 + rnd01(i * 3.3) * 9, -7 + rnd01(i * 5.1) * 14, rnd01(i) * 6.28, 0.7 + rnd01(i * 2) * 0.7);
    for (const [fw, side] of [[1.5, -3.5], [-3, 5.2]]) { // caixote aberto/quebrado: 3 lados de pé, tampa caída
      const [x, z] = at(fw, side), y = heightAt(x, z) - heightAt(c.x, c.z), ry = rnd01(fw) * 3;
      junk.push(part(Box(0.7, 0.5, 0.06), 0x9a7048, { x: x - c.x, y: y + 0.25, z: z - c.z + 0.32, ry }), part(Box(0.06, 0.5, 0.7), 0x8a6440, { x: x - c.x + 0.32, y: y + 0.25, z: z - c.z, ry }), part(Box(0.7, 0.06, 0.7), 0x7b5a3a, { x: x - c.x, y: y + 0.03, z: z - c.z, ry }), part(Box(0.7, 0.05, 0.7), 0x9a7048, { x: x - c.x - 0.6, y: y + 0.05, z: z - c.z + 0.4, ry: ry + 0.6, rz: 0.15 }));
    }
    for (const [fw, side, ry] of [[3, 6, 0.4], [-5, -6, 2.1]]) { const [x, z] = at(fw, side); junk.push(part(Cyl(0.18, 0.22, 2.6, 7), 0x8f7a5e, { x: x - c.x, y: heightAt(x, z) - heightAt(c.x, c.z) + 0.15, z: z - c.z, rz: Math.PI / 2, ry })); } // troncos trazidos pelo mar
    { const [x, z] = at(-1.5, -5), y = heightAt(x, z) - heightAt(c.x, c.z); junk.push(part(Cyl(0.05, 0.06, 2.4, 5), 0x6e5034, { x: x - c.x, y: y + 1.2, z: z - c.z, rz: 0.12 }), part(Cyl(0.04, 0.05, 1.3, 5), 0x6e5034, { x: x - c.x + 0.8, y: y + 0.08, z: z - c.z, rz: Math.PI / 2 - 0.1 })); } // mastro quebrado
    const junkMesh = new THREE.Mesh(merge(...junk), mat); junkMesh.position.set(c.x, heightAt(c.x, c.z), c.z); junkMesh.castShadow = junkMesh.receiveShadow = true; scene.add(junkMesh); OVERWORLD.push(junkMesh);
    { // lona rasgada pendurada no mastro (balança com o vento em updateScenery)
      const [x, z] = at(-1.5, -5), g2 = new THREE.PlaneGeometry(1.4, 1.1, 6, 4), pp = g2.attributes.position;
      for (let i = 0; i < pp.count; i++) if (pp.getX(i) > 0.3 && pp.getY(i) < -0.1) pp.setY(i, pp.getY(i) + 0.35); // canto rasgado
      g2.translate(0.75, -0.6, 0);
      const tarp = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ color: 0xb8ad94, side: THREE.DoubleSide, roughness: 1 }));
      tarp.position.set(x + 0.1, heightAt(x, z) + 2.35, z); tarp.rotation.y = seaYaw; tarp.castShadow = true; scene.add(tarp); OVERWORLD.push(tarp); sunsetTarp = tarp;
    }
    // SOS de pedras na areia (dá para ler do farol e da serra): letras em polilinha, uma pedra a cada ~0,4 m
    const S_ = [[1, 2], [0, 2], [0, 1], [1, 1], [1, 0], [0, 0]], O_ = [[0, 0], [1, 0], [1, 2], [0, 2], [0, 0]], stones = [];
    [[S_, 0], [O_, 1.8], [S_, 3.6]].forEach(([pl, off]) => {
      for (let k = 0; k < pl.length - 1; k++) { const [a1, b1] = pl[k], [a2, b2] = pl[k + 1], n = Math.ceil(Math.hypot(a2 - a1, b2 - b1) * 1.4 / 0.4); for (let j = 0; j < n; j++) { const t = j / n; stones.push([(off + a1 + (a2 - a1) * t) * 1.4, (b1 + (b2 - b1) * t) * 1.4]); } }
    });
    const sosI = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: 0xcfcac0, flatShading: true }), stones.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    stones.forEach(([sx, sy], i) => { const [x, z] = at(5.5 - sy, -6 + sx); m4.compose(new THREE.Vector3(x, heightAt(x, z) + 0.05, z), q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.3), new THREE.Vector3(1, 0.6, 1).multiplyScalar(0.8 + rnd01(i) * 0.4)); sosI.setMatrixAt(i, m4); });
    sosI.receiveShadow = true; scene.add(sosI); OVERWORLD.push(sosI);
    // bote afundado ao lado do píer: só a borda e a proa de fora
    const hull = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(2.1, 0.45, 0.6);
    const boat = new THREE.Mesh(merge(part(hull, 0x5e4430, { y: 0.42 }), part(Box(0.12, 0.05, 1.05), 0x4a3426, { x: 0.6, y: 0.36 }), part(Box(0.12, 0.05, 1.05), 0x4a3426, { x: -0.7, y: 0.36 })), Object.assign(mat.clone(), { side: THREE.DoubleSide }));
    const bx = shore.x + ox * 4.5 + oz * 3.2, bz = shore.z + oz * 4.5 - ox * 3.2;
    boat.position.set(bx, SEA - 0.55, bz); boat.rotation.set(0.35, seaYaw + 0.9, 0.25); scene.add(boat); OVERWORLD.push(boat);
  }
  // pilares de pedra no mar (silhueta do pôr do sol)
  W.SEA_STACKS.forEach(([x, z, r, h], i) => {
    const st = new THREE.Mesh(V.rockGeometry(20 + i), rockMat);
    st.scale.set(r * 1.2, h / 1.05, r); st.position.set(x, heightAt(x, z) - 1.5, z); st.rotation.y = i * 1.7;
    st.castShadow = true; scene.add(st); OVERWORLD.push(st);
  });
}
// Lagoa Azul: canoa encalhada na areia, ao lado da rede
{
  const c = W.LAGOON, sh = W.LAGOON_SHORE, l = Math.hypot(sh.x - c.x, sh.z - c.z), ox = (sh.x - c.x) / l, oz = (sh.z - c.z) / l;
  const x = c.x + ox * 5 + oz * 4, z = c.z + oz * 5 - ox * 4;
  const hull = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(2.1, 0.45, 0.48);
  const canoe = new THREE.Mesh(merge(part(hull, 0x7a5232, { y: 0.42 }), part(Box(0.12, 0.05, 0.85), 0x5e3f26, { x: 0.6, y: 0.36 }), part(Box(0.12, 0.05, 0.85), 0x5e3f26, { x: -0.7, y: 0.36 }),
    part(Cyl(0.035, 0.035, 1.6, 5), 0x9b7a4c, { x: 0.2, y: 0.5, z: 0.3, rz: Math.PI / 2, ry: 0.3 }), part(Box(0.35, 0.03, 0.16), 0x9b7a4c, { x: 1.05, y: 0.5, z: 0.52, ry: 0.3 })), Object.assign(mat.clone(), { side: THREE.DoubleSide }));
  canoe.position.set(x, heightAt(x, z) - 0.1, z); canoe.rotation.set(0.04, Math.atan2(-oz, ox) + 0.5, 0.09); canoe.castShadow = true;
  scene.add(canoe); OVERWORLD.push(canoe); STATIC_COLLIDE.push([x, z, 1.4]);
}
// em cima do píer o chão é o deck
function onDock(x, z) {
  if (!DOCK.on) return false;
  const rx = x - DOCK.x0, rz = z - DOCK.z0, along = rx * DOCK.dx + rz * DOCK.dz, across = -rx * DOCK.dz + rz * DOCK.dx;
  return along > -0.5 && along < DOCK.len && Math.abs(across) < DOCK.half;
}

// ============ nós de recurso (instanciados) ============
W.setLegacyTerrain(true); // nós sobre o terreno de antes da cachoeira nova: mesmos índices nos saves e no mundo online
const baseNodes = [...W.genNodes(), ...W.caveNodes(), ...W.extraNodes()]; // caverna anexada no fim: índices da ilha não mudam
const nodes = [...baseNodes, ...W.denseNodes(baseNodes), ...W.seaNodes(), ...W.poiNodes(), ...W.palmNodes(), ...W.palmSeaNodes(), ...W.isleNodes(), ...W.mountainNodes()]; // novos conjuntos sempre no fim (saves antigos)
W.setLegacyTerrain(false);
for (const n of nodes) { // dentro do paredão / poço da cachoeira: some (o esconderijo da gruta fica, no chão novo)
  const f = W.fallsLocal(n.x, n.z);
  if (f.r < W.FALLS.R0 + 20 && (Math.abs(f.th) < W.FALLS.thMax + 0.35 || f.r < W.FALLS.R0)) { if (n.type === 'stash_falls') n.y = heightAt(n.x, n.z); else n.gone = true; }
  else if (f.u > 0 && f.u < W.SPRING_U + 2.5 && Math.abs(f.v - W.streamV(f.u)) < 2.2) n.gone = true; // leito e nascente do riacho
}
nodes.forEach((n, i) => { n.i = i; }); // índice estável: é o id do recurso na rede e no save
// clareira do farol: nós gerados ali somem de vez (a geração não muda, então os saves antigos continuam válidos)
for (const n of nodes) if (!n.type.startsWith('stash') && (Math.hypot(n.x - W.LIGHTHOUSE.x, n.z - W.LIGHTHOUSE.z) < 11 || Math.hypot(n.x - W.CAMP.x, n.z - W.CAMP.z) < 7 || Math.hypot(n.x - W.WATERFALL.x, n.z - W.WATERFALL.z) < 4)) n.gone = true;
const inst = {};
// variação de forma (árvores/palmeiras): fixa por nó, sai do índice
nodes.forEach((n, i) => { n.v = Math.floor(rnd01(i * 1.7 + 0.3) * 3); });
const modelOf = n => { const M = NODE_MODELS[n.type]; return M?.variants ? { ...M, geo: M.variants[n.v % M.variants.length] } : M; };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
// um InstancedMesh por (tipo, bloco de 110 m): a câmera só desenha os blocos que vê
const CHUNK = 110, chunkOf = n => `${Math.floor((n.x + 220) / CHUNK)}_${Math.floor((n.z + 220) / CHUNK)}`;
const chunkMeshes = [];
for (const type of Object.keys(NODES)) {
  const groups = {};
  for (const n of nodes) if (n.type === type) (groups[chunkOf(n) + (NODE_MODELS[type]?.variants ? ':' + n.v : '')] ??= []).push(n);
  inst[type] = { chunks: [] };
  for (const list of Object.values(groups)) {
    const mk = m => {
      if (!m) return null;
      const im = new THREE.InstancedMesh(m.geo, m.mat, list.length);
      im.castShadow = ['tree', 'palm', 'palm_lean', 'jungle', 'rock'].includes(type); im.receiveShadow = true;
      scene.add(im); chunkMeshes.push(im); return im;
    };
    const ch = { full: mk(modelOf(list[0])), dep: mk(NODE_MODELS[type + '_dep']) };
    list.forEach((n, i) => { n.ti = i; n.ch = ch; ch.full.setColorAt(i, _c.setRGB(0.88 + 0.2 * rnd01(i + 7), 0.88 + 0.2 * rnd01(i + type.length * 1000), 0.85 + 0.15 * rnd01(i + 3))); });
    inst[type].chunks.push(ch);
  }
}
function placeNode(n, wob = 0) {
  const I = n.ch;
  const def = NODES[n.type], dmg = def.tool === 'pickaxe' && n.hp != null ? 0.72 + 0.28 * n.hp / def.hits : 1; // rocha/minério encolhe a cada golpe
  _e.set(wob, n.rot, wob * 0.6); _q.setFromEuler(_e); _p.set(n.x, n.y - 0.05, n.z); _s.setScalar(n.s * dmg);
  _m.compose(_p, _q, _s);
  const avail = n.dep == null && !n.gone;
  I.full.setMatrixAt(n.ti, avail ? _m : ZERO); I.full.instanceMatrix.needsUpdate = true;
  if (I.dep) { I.dep.setMatrixAt(n.ti, avail ? ZERO : _m); I.dep.instanceMatrix.needsUpdate = true; }
}
nodes.forEach(n => placeNode(n));
// limites de cada bloco para o culling (instâncias escondidas têm escala 0 e não atrapalham)
for (const im of chunkMeshes) { im.computeBoundingSphere(); im.boundingSphere.radius += 8; }
// decoração (sem interação): espalhada uma vez, em blocos para o culling
{
  const rng = L.mulberry32(777), lists = { fern: [], flower: [], dbush: [], bigleaf: [], fanpalm: [], tallgrass: [] };
  const camps = [W.SUNSET, W.LAGOON, W.SPAWN];
  for (let i = 0; i < 42000; i++) {
    const x = (rng() - 0.5) * 400, z = (rng() - 0.5) * 400, roll = rng(), h = heightAt(x, z);
    if (h < SEA + 0.6 || waterAt(x, z) || Math.hypot(x - BASE.x, z - BASE.z) < BASE.r + 2 || Math.hypot(x - W.LIGHTHOUSE.x, z - W.LIGHTHOUSE.z) < 10 || Math.hypot(x - W.CAMP.x, z - W.CAMP.z) < 7) continue;
    const forest = W.fbm(x / 48 + 11, z / 48 - 4), sl = W.slopeAt(x, z), t = W.coastDist(x, z);
    if (sl > 0.5) continue;
    const item = [x, h, z, rng() * 6.283, 0.7 + rng() * 0.6];
    if (W.trailDist(x, z) < 2.2) continue; // trilha da serra limpa (depois dos rng: o resto da decoração não muda)
    if (t < 16) { // praia: capim de duna e palmeiras anãs, longe da areia molhada e dos acampamentos
      if (h < SEA + 0.9 || camps.some(c => Math.hypot(x - c.x, z - c.z) < (c === W.SPAWN ? 13 : 7))) continue; // spawn: a câmera nasce atrás do jogador, sem capim na frente
      if (roll < 0.05 * smooth(2, 12, t)) lists.tallgrass.push(item);
      else if (roll < 0.065) lists.fanpalm.push(item);
      continue;
    }
    if (forest > 0.47) { // mata: mais densa onde a floresta é mais fechada
      const k = forest > 0.55 ? 1.7 : 1;
      if (roll < 0.2 * k) lists.fern.push(item);
      else if (roll < 0.26 * k) lists.bigleaf.push(item);
      else if (roll < 0.31 * k) lists.dbush.push(item);
      else if (roll < 0.33 * k) lists.fanpalm.push(item);
    } else if (h < 28 && roll < 0.05) lists.flower.push(item);
    else if (roll < 0.07) lists.dbush.push(item);
    else if (roll < 0.1) lists.tallgrass.push(item);
    else if (roll < 0.11) lists.fanpalm.push(item);
  }
  const models = { fern: FOL.fern, flower: FOL.flower, dbush: FOL.bush, bigleaf: FOL.bigleaf, fanpalm: FOL.fanpalm, tallgrass: FOL.tallgrass };
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [k, list] of Object.entries(lists)) {
    const groups = {};
    for (const it of list) (groups[`${Math.floor((it[0] + 220) / CHUNK)}_${Math.floor((it[2] + 220) / CHUNK)}`] ??= []).push(it);
    for (const g of Object.values(groups)) {
      const im = new THREE.InstancedMesh(models[k].geo, models[k].mat, g.length);
      g.forEach(([x, y, z, r, sc], i) => { m4.compose(p4.set(x, y - 0.05, z), q4.setFromAxisAngle(up, r), s4.setScalar(sc * (k === 'dbush' ? 0.8 : 1))); im.setMatrixAt(i, m4); });
      im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); OVERWORLD.push(im);
    }
  }
}
// algas no fundo raso, mais densas no buraco azul e no recife leste
{
  const rng = L.mulberry32(4242), list = [];
  for (let i = 0; i < 20000 && list.length < 1100; i++) {
    const x = (rng() - 0.5) * 430, z = (rng() - 0.5) * 430, h = heightAt(x, z), d = SEA - h;
    if (d < 0.9 || d > 10 || W.coastDist(x, z) > -4) continue;
    const reef = Math.hypot(x - W.REEF.x, z - W.REEF.z) < 40 || (x > 95 && Math.abs(z) < 80);
    if (!reef && rng() > 0.2) continue;
    list.push([x, h, z, rng() * 6.283, Math.min(0.8 + rng() * 1.1, (d - 0.4) / 1.5)]); // topo sempre abaixo da superfície
  }
  const weedMat = FOL.tallgrass.mat.clone(); weedMat.color.setHex(0x8fc27a); weedMat.emissive.setHex(0x1d3a22); weedMat.side = THREE.DoubleSide; // clone perde o ajuste de normal: emissivo evita alga preta
  const im = new THREE.InstancedMesh(FOL.tallgrass.geo, weedMat, list.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  list.forEach(([x, y, z, r, sc], i) => im.setMatrixAt(i, m4.compose(_v.set(x, y - 0.05, z), q4.setFromAxisAngle(up, r), new THREE.Vector3(sc, sc * 1.5, sc))));
  im.computeBoundingSphere(); scene.add(im); OVERWORLD.push(im);
}
const SEA_LIFE = createSeaLife(scene); OVERWORLD.push(SEA_LIFE.group);
{ // Ilha das Palmeiras: terreno (areia → grama, terra batida no meio), capim e palmeiras-anãs
  const P2 = W.PALMS;
  const weights = (x, y, z, ny) => { const I = W.palmInfo(x, z), sand = y < SEA + 0.3 ? 1 : 1 - smooth(SEA + 1.2, SEA + 2.4, y), dirt = (1 - sand) * smooth(0.45, 0.2, I.e) * smooth(0.45, 0.6, W.fbm(x / 9, z / 9)); return [sand, Math.max(0, 1 - sand - dirt), 0, dirt]; };
  const mesh = new THREE.Mesh(islandTerrain(P2.x, P2.z, P2.ext, 200, weights), V.terrainMaterial(TEX)); mesh.receiveShadow = true; scene.add(mesh); OVERWORLD.push(mesh);
  const rng = L.mulberry32(9090), lists = { tallgrass: [], fanpalm: [], fern: [] };
  for (let i = 0; i < 6000; i++) {
    const x = P2.x + (rng() - 0.5) * 220, z = P2.z + (rng() - 0.5) * 220, I = W.palmInfo(x, z), r = rng();
    if (I.e > 0.95 || I.h < SEA + 0.7) continue;
    const item = [x, I.h, z, rng() * 6.283, 0.7 + rng() * 0.6];
    if (r < 0.1) lists.tallgrass.push(item); else if (r < 0.14) lists.fanpalm.push(item); else if (r < 0.17 && I.e < 0.6) lists.fern.push(item);
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s4 = new THREE.Vector3();
  for (const [k, list] of Object.entries(lists)) {
    const im = new THREE.InstancedMesh(FOL[k].geo, FOL[k].mat, list.length);
    list.forEach(([x, y, z, r, sc], i) => im.setMatrixAt(i, m4.compose(_v.set(x, y - 0.05, z), q4.setFromAxisAngle(up, r), s4.setScalar(sc))));
    im.computeBoundingSphere(); scene.add(im); OVERWORLD.push(im);
  }
}
const ISLE_DECOR = []; // [{ I, objs }] — some quando longe
{
  const W8 = {
    hill: (I, x, y, z, ny, e) => { const sand = y < SEA + 0.3 ? 1 : 1 - smooth(SEA + 1, SEA + 2.2, y), rock = (1 - sand) * smooth(0.85, 0.7, ny), dirt = (1 - sand - rock) * smooth(0.55, 0.25, e) * 0.7; return [sand, Math.max(0, 1 - sand - rock - dirt), rock, dirt]; },
    ring: (I, x, y, z, ny) => { const g = smooth(SEA + 0.9, SEA + 1.3, y) * 0.6; return [1 - g, g, 0, 0]; },
    cliff: (I, x, y, z, ny) => { const sand = y < SEA + 0.4 ? 1 : 0, grass = (1 - sand) * smooth(0.88, 0.95, ny) * smooth(SEA + 14, SEA + 20, y); return [sand, grass, Math.max(0, 1 - sand - grass), 0]; },
    flat: (I, x, y, z, ny) => { const sand = 1 - smooth(SEA + 0.6, SEA + 1.4, y); return [sand, 0, (1 - sand) * 0.7, (1 - sand) * 0.3]; },
  };
  const MIX = { hill: [0.12, 0.03, 0.12], ring: [0.06, 0.01, 0], cliff: [0.04, 0, 0.01], flat: [0, 0, 0] }; // capim, palmeira-anã, samambaia
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s4 = new THREE.Vector3();
  W.ISLES.forEach((I, k) => {
    const objs = [], mesh = new THREE.Mesh(islandTerrain(I.x, I.z, I.ext, Math.round(I.ext / 1.15), (x, y, z, ny) => W8[I.type](I, x, y, z, ny, W.isleInfo(I, x, z).e)), V.terrainMaterial(TEX));
    mesh.receiveShadow = true; objs.push(mesh);
    const rng = L.mulberry32(7000 + k), lists = { tallgrass: [], fanpalm: [], fern: [] }, [a, b, c] = MIX[I.type];
    for (let i = 0; i < 7000; i++) {
      const w = W.isleLocal(I, (rng() * 2 - 1) * I.A, (rng() * 2 - 1) * I.B), inf = W.isleInfo(I, w.x, w.z), h = heightAt(w.x, w.z), r = rng();
      if (inf.e > 0.97 || h < SEA + 0.7 || W.slopeAt(w.x, w.z) > 0.8) continue;
      const item = [w.x, h, w.z, rng() * 6.283, 0.7 + rng() * 0.6];
      if (r < a) lists.tallgrass.push(item); else if (r < a + b) lists.fanpalm.push(item); else if (r < a + b + c) lists.fern.push(item);
    }
    for (const [key, list] of Object.entries(lists)) if (list.length) {
      const im = new THREE.InstancedMesh(FOL[key].geo, FOL[key].mat, list.length);
      list.forEach(([x, y, z, r, sc], i) => im.setMatrixAt(i, m4.compose(_v.set(x, y - 0.05, z), q4.setFromAxisAngle(up, r), s4.setScalar(sc))));
      im.computeBoundingSphere(); objs.push(im);
    }
    for (const o of objs) { scene.add(o); OVERWORLD.push(o); }
    ISLE_DECOR.push({ I, objs });
  });
}
let lastLight = 1;
const SCENERY = { flag: null, falls: null };
{
  // cachoeira: fita de água descendo a encosta com espuma correndo e poça de espuma embaixo
  const pts = W.WATERFALL.pts, v = [], uv = [], st = [], idx = [];
  pts.forEach((p, i) => {
    const q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)];
    const w = i > W.WATERFALL.lip ? 1.5 + 0.25 * (i - W.WATERFALL.lip) / 10 : 1.1 * Math.min(1, 0.3 + i / 12) /* nasce fininho */, nx = -Math.sin(W.FALLS.a) * w, nz = Math.cos(W.FALLS.a) * w; // lateral fixa: a queda livre é vertical
    const y = p.y + (i > W.WATERFALL.lip ? 0 : 0.14), steep = Math.min(1, Math.abs(r.y - q.y) / (Math.hypot(q.x - r.x, q.z - r.z) || 0.01));
    v.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz); uv.push(0, i / (pts.length - 1), 1, i / (pts.length - 1)); st.push(steep, steep);
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('steep', new THREE.Float32BufferAttribute(st, 1)); g.setIndex(idx);
  const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: V.shared.uTime, uFoam: { value: TEX.foam }, uDay: V.waterUniforms.uDay },
    vertexShader: 'attribute float steep; varying vec2 vUv; varying float vS; void main(){ vUv = uv; vS = steep; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime, uDay; uniform sampler2D uFoam; varying vec2 vUv; varying float vS;
      void main(){ float f = texture2D(uFoam, vec2(vUv.x * 1.3, vUv.y * 9.0 - uTime * (1.2 + vS * 1.6))).r + texture2D(uFoam, vec2(vUv.x * 2.1 + 0.3, vUv.y * 14.0 - uTime * 2.4)).r * 0.6;
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float lip = smoothstep(0.9, 1.0, vUv.y) * 0.7; // pé da queda: água batida
        float shine = step(0.92, fract(vUv.y * 6.0 - uTime * 1.7 + vUv.x * 0.6)) * vS * uDay * 0.5; // faixas de brilho escorrendo
        vec3 c = mix(vec3(0.25, 0.62, 0.72), vec3(0.95, 0.98, 1.0), clamp(f * (0.6 + vS) + lip + shine, 0.0, 1.0)) * (0.3 + 0.7 * uDay);
        gl_FragColor = vec4(c, edge * smoothstep(0.0, 0.02, vUv.y) * min(1.0, 0.55 + 0.4 * vS + f * 0.2 + lip * 0.3)); }` }); // brota na nascente
  const falls = new THREE.Mesh(g, fm); falls.renderOrder = 2; scene.add(falls); OVERWORLD.push(falls);
  // anel de espuma girando para fora (poça da cachoeira, pedras do rio); uS = velocidade, uA = força
  const foamRing = (x, y, z, R, spd, a = 0.85) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(R, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: V.shared.uTime, uFoam: { value: TEX.foam }, uR: { value: R }, uS: { value: spd }, uA: { value: a }, uDay: V.waterUniforms.uDay },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime, uR, uS, uA, uDay; uniform sampler2D uFoam; varying vec2 vP; void main(){ float r = length(vP) / uR; float f = texture2D(uFoam, vec2(atan(vP.y, vP.x) * 0.5, r * 2.0 - uTime * uS)).r; gl_FragColor = vec4(vec3(0.95) * (0.15 + 0.85 * uDay), smoothstep(1.0, 0.3, r) * step(0.42, f) * uA); }' }));
    m.position.set(x, y, z); m.renderOrder = 2; scene.add(m); OVERWORLD.push(m); return m;
  };
  const b = pts[pts.length - 1];
  foamRing(b.x, LAKE.level + 0.04, b.z, 3.4, 0.5); foamRing(b.x, LAKE.level + 0.03, b.z, 6.5, 0.25, 0.45); // espuma batida + anel largo mais calmo
  SCENERY.falls = b; SCENERY.fallsSteep = pts.filter((p, i) => i > 0 && i < pts.length - 1 && Math.abs(pts[i - 1].y - pts[i + 1].y) > 1.2); // trechos de queda: spray
  { // paredão da cachoeira: superfície r(ângulo, altura) em volta do poço; atrás da queda ela recua (gruta) e volta no alto (lábio)
    const F = W.FALLS, G = F.grotto, NX = 44, v = [], col = [], c = new THREE.Color();
    const ys = th => { // alturas das linhas da coluna: fixas embaixo (chão e teto da gruta caem numa linha), depois até o topo
      const top = W.fallsTop(th) + 0.25, low = [LAKE.level - 3, F.floor - 0.1, F.floor + 1.2, F.floor + 2.4, G.ceil - 0.01, G.ceil + 0.6].filter((y, i) => !i || y < top - 0.4), last = low[low.length - 1];
      return [...low, ...[0.25, 0.5, 0.75, 1].map(t => THREE.MathUtils.lerp(last, top, t))];
    };
    const ROWS = 10, pt = (ci, ri) => { // vértice da grade (colunas = ângulo, linhas = altura)
      const th = -F.thMax + 2 * F.thMax * ci / NX, Y = ys(th), y = Y[Math.min(ri, Y.length - 1)], inG = Math.abs(th) < G.th && y < G.ceil;
      const top = ri >= Y.length - 1, j = top ? 0 : (rnd01(ci * 13.1 + ri * 7.7) - 0.5) * 0.7, r = F.R0 + (inG ? G.depth : 0) + j + (top ? 0.3 : 0);
      const w = W.fallsWorld(Math.cos(th) * r, Math.sin(th) * r); return [w.x, y, w.z];
    };
    for (let ci = 0; ci < NX; ci++) for (let ri = 0; ri < ROWS - 1; ri++) {
      const a = pt(ci, ri), b = pt(ci + 1, ri), cc = pt(ci + 1, ri + 1), d = pt(ci, ri + 1), th = -F.thMax + 2 * F.thMax * (ci + 0.5) / NX;
      if (a[1] === d[1] && b[1] === cc[1]) continue; // coluna acabou (pontas do paredão são mais baixas)
      const inG = Math.abs(th) < G.th && a[1] < G.ceil, hi = (a[1] + d[1]) / 2 > W.fallsTop(th) - 0.6;
      for (const tri of [[a, b, cc], [a, cc, d]]) {
        v.push(...tri.flat());
        c.setHex(hi ? 0x6f8f4a : inG ? 0x5a5a56 : 0x8b8a84).multiplyScalar(0.85 + 0.3 * rnd01(v.length * 0.37)); // musgo no alto, gruta escura
        for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
      }
    }
    // laje de pedra no chão da gruta e na beirada que leva até ela (o terreno ali pintaria grama)
    const slab = (th, r) => { const w = W.fallsWorld(Math.cos(th) * r, Math.sin(th) * r); return [w.x, F.floor + 0.03 + rnd01(th * 31 + r * 7) * 0.04, w.z]; };
    for (let i = 0; i < 24; i++) {
      const t0 = -1.6 + 3.2 * i / 24, t1 = -1.6 + 3.2 * (i + 1) / 24, deep = Math.abs((t0 + t1) / 2) < G.th - 0.03, r1 = F.R0 + (deep ? G.depth - 0.1 : -0.05);
      for (const [ra, rb] of [[F.R0 - 1.7, F.R0 - 0.6], [F.R0 - 0.6, r1]]) {
        const a = slab(t0, ra), b = slab(t1, ra), cc = slab(t1, rb), d = slab(t0, rb);
        for (const tri of [[a, b, cc], [a, cc, d]]) { v.push(...tri.flat()); c.setHex(0x7d7b74).multiplyScalar(0.8 + 0.3 * rnd01(i * 3.3 + ra)); for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b); }
      }
    }
    // tampa de rocha sobre a gruta (o terreno embaixo é o chão dela); canal raso no meio para o riacho
    const cap = (u, v2) => { const w = W.fallsWorld(u, v2), th = Math.atan2(v2, u); return [w.x, Math.abs(v2) < 1.5 ? F.chY - 0.15 : W.fallsTop(th) + 0.05 * Math.abs(v2) / 5, w.z]; };
    for (let i = 0; i < 8; i++) for (let k = 0; k < 6; k++) {
      const u0 = F.R0 - 0.3 + (F.cap + 0.3) * i / 8, u1 = F.R0 - 0.3 + (F.cap + 0.3) * (i + 1) / 8, v0 = -4.2 + 8.4 * k / 6, v1 = -4.2 + 8.4 * (k + 1) / 6;
      const a = cap(u0, v0), b = cap(u1, v0), cc = cap(u1, v1), d = cap(u0, v1);
      for (const tri of [[a, cc, b], [a, d, cc]]) { v.push(...tri.flat()); c.setHex(i === 0 ? 0x8b8a84 : 0x6f8f4a).multiplyScalar(0.85 + 0.3 * rnd01(i * 7 + k)); for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const cliff = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide }));
    cliff.castShadow = cliff.receiveShadow = true; scene.add(cliff); OVERWORLD.push(cliff);
    // água do poço (o lago redondo não chega até o pé da queda)
    const pool = new THREE.Mesh(new THREE.CircleGeometry(F.R0 - 1.2, 28).rotateX(-Math.PI / 2).translate(F.cx, LAKE.level, F.cz), FRESH_MAT); pool.renderOrder = 1; scene.add(pool); OVERWORLD.push(pool);
    // pedras na beirada que leva à gruta
    const rk2 = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    for (const [th, sc] of [[1.5, 0.9], [-1.45, 1], [1.05, 0.6], [-0.95, 0.7], [0.7, 0.5], [-0.62, 0.55]]) { const w = W.fallsWorld(Math.cos(th) * (F.R0 - 1.7), Math.sin(th) * (F.R0 - 1.7)); rk2.push([w.x, w.z, sc]); }
    const im2 = new THREE.InstancedMesh(NODE_MODELS.rock.geo, rockMat, rk2.length);
    rk2.forEach(([x, z, sc], i) => im2.setMatrixAt(i, m4.compose(_v.set(x, LAKE.level - 0.2, z), q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), new THREE.Vector3(sc, sc * 0.8, sc))));
    im2.castShadow = true; im2.computeBoundingSphere(); scene.add(im2); OVERWORLD.push(im2);
  }
  { // nascente: a água brota entre pedras num degrau da serra (pocinha que borbulha)
    const S = W.SPRING, rk3 = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    for (const [a, d, sc] of [[0, 1.3, 1.1], [1.3, 1.2, 0.8], [2.4, 1.4, 0.9], [3.6, 1.1, 0.6], [4.6, 1.3, 1.0], [5.5, 1.5, 0.7]]) { const w = W.fallsWorld(W.SPRING_U + 0.6 + Math.cos(a) * d, W.streamV(W.SPRING_U) + Math.sin(a) * d); rk3.push([w.x, w.z, sc]); }
    const im3 = new THREE.InstancedMesh(NODE_MODELS.rock.geo, rockMat, rk3.length);
    rk3.forEach(([x, z, sc], i) => im3.setMatrixAt(i, m4.compose(_v.set(x, heightAt(x, z) - 0.25, z), q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 2.1), new THREE.Vector3(sc, sc * 0.9, sc))));
    im3.castShadow = true; im3.computeBoundingSphere(); scene.add(im3); OVERWORLD.push(im3);
    foamRing(S.x, S.y + 0.02, S.z, 0.9, 0.7, 0.6); SCENERY.spring = S;
  }
  { // arco-íris na névoa (dia claro): anéis finos coloridos, sempre de frente para a câmera
    const bands = [0xff4a3a, 0xffa23a, 0xfff04a, 0x5adc5a, 0x4aa0ff, 0x8a5aff].map((c, i) => part(new THREE.TorusGeometry(5.2 - i * 0.16, 0.08, 3, 28, Math.PI), c));
    const bow = new THREE.Mesh(merge(...bands), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    bow.position.set(b.x, LAKE.level - 0.6, b.z); bow.renderOrder = 3; scene.add(bow); OVERWORLD.push(bow); SCENERY.bow = bow;
  }
  { // rio vivo: correnteza (riscos de espuma descendo), espuma nas margens, pedras com espuma, peixes pulando
    const v = [], uv = [], fade = [], idx = []; let len = 0, pr = null;
    for (let s = 0, k = 0; s <= W.RIVER_END; s += 0.004, k++) {
      const p = W.riverPoint(s), y = W.riverY(s) + 0.07;
      if (pr) len += Math.hypot(p.x - pr.x, p.z - pr.z); pr = p;
      v.push(p.x - p.tz * 3.7, y, p.z + p.tx * 3.7, p.x + p.tz * 3.7, y, p.z - p.tx * 3.7); uv.push(0, len, 1, len);
      const f = Math.min(1, s / 0.012, (W.RIVER_END - s) / 0.03); fade.push(f, f); // some na saída do lago e no mar
      if (k) idx.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('fade', new THREE.Float32BufferAttribute(fade, 1)); g.setIndex(idx);
    const cur = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: V.shared.uTime, uFoam: { value: TEX.foam }, uDay: V.waterUniforms.uDay },
      vertexShader: 'attribute float fade; varying vec2 vUv; varying float vF; void main(){ vUv = uv; vF = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime, uDay; uniform sampler2D uFoam; varying vec2 vUv; varying float vF;
        void main(){ float u = vUv.x, v = vUv.y, wob = sin(v * 0.3 + uTime * 0.7) * 0.05;
          float a = texture2D(uFoam, vec2(u * 0.8 + wob, v * 0.045 - uTime * 0.2)).r, b = texture2D(uFoam, vec2(u * 1.6 + 0.37 - wob, v * 0.09 - uTime * 0.32)).r;
          float streak = step(0.55, a * 0.75 + b * 0.5) * smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.8, u); // riscos sólidos no meio (estilo chapado)
          float bank = step(min(u, 1.0 - u), 0.05 + 0.06 * b);                                                  // espuma presa na margem
          float glint = step(0.9, b) * step(0.45, a) * uDay;                                                    // brilho do sol na correnteza
          float m = max(max(streak * 0.5, bank * 0.75), glint * 0.7) * vF;
          gl_FragColor = vec4(vec3(0.93, 0.97, 0.98) * (0.12 + 0.88 * uDay), m); }` }));
    cur.renderOrder = 2; scene.add(cur); OVERWORLD.push(cur);
    const rk = [];
    for (let i = 0; i < 9; i++) { // pedras no leito, alternando os lados
      const s = W.RIVER_END * (0.08 + i * 0.1 + rnd01(i * 5.3) * 0.04), p = W.riverPoint(s), off = (i % 2 ? 1 : -1) * (0.6 + rnd01(i) * 1.6), x = p.x - p.tz * off, z = p.z + p.tx * off, y = W.riverY(s);
      rk.push([x, z, y, 0.55 + rnd01(i * 2.1) * 0.4]); foamRing(x, y + 0.08, z, 1.3, 0.9, 0.7); STATIC_COLLIDE.push([x, z, 0.55]);
    }
    const im = new THREE.InstancedMesh(NODE_MODELS.rock.geo, rockMat, rk.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    rk.forEach(([x, z, y, sc], i) => im.setMatrixAt(i, m4.compose(_v.set(x, y - 0.35, z), q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 2.3), new THREE.Vector3(sc, sc * 0.7, sc))));
    im.castShadow = true; im.computeBoundingSphere(); scene.add(im); OVERWORLD.push(im);
    // peixe que salta (um só, reaproveitado) + ondinha onde ele cai
    const fish = new THREE.Mesh(merge(part(Box(0.07, 0.12, 0.3), 0x9fb4bf), part(Box(0.02, 0.12, 0.1), 0x7f949f, { z: -0.19 })), mat); fish.visible = false;
    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0, depthWrite: false }));
    ripple.renderOrder = 2; scene.add(fish, ripple); OVERWORLD.push(fish, ripple);
    SCENERY.fish = { m: fish, ripple, t: -1, rt: -1 };
  }
  { // margens: touceiras de junco no rio e no lago, vitórias-régias no lago
    const reed = merge(...[0, 1, 2, 3, 4].map(i => part(Cyl(0.01, 0.025, 1.1 + rnd01(i) * 0.6, 3), 0x5f8a3a, { x: (rnd01(i * 3) - 0.5) * 0.4, z: (rnd01(i * 7) - 0.5) * 0.4, y: 0.6, rx: (rnd01(i * 9) - 0.5) * 0.3, rz: (rnd01(i * 11) - 0.5) * 0.3 })),
      part(Cyl(0.04, 0.04, 0.2, 5), 0x6b4a2f, { y: 1.45, x: 0.05 }), part(Cyl(0.04, 0.04, 0.2, 5), 0x6b4a2f, { y: 1.3, x: -0.12, z: 0.08 }));
    const pads = merge(part(Cyl(0.34, 0.34, 0.03, 7), 0x4f8f3a), part(Cyl(0.24, 0.24, 0.03, 7), 0x5c9a40, { x: 0.55, z: 0.2 }), part(Cyl(0.2, 0.2, 0.03, 6), 0x4a8536, { x: 0.1, z: -0.5 }),
      part(Dod(0.08), 0xf2a6c8, { x: 0.55, z: 0.2, y: 0.07, sy: 0.7 }));
    const rs = [], ls = [];
    for (let i = 0; i < 400 && rs.length < 90; i++) {
      const s = rnd01(i * 1.7) * W.RIVER_END, p = W.riverPoint(s), sd = i % 2 ? 1 : -1, off = sd * (3.9 + rnd01(i * 4.1) * 1.4), x = p.x - p.tz * off, z = p.z + p.tx * off, h = heightAt(x, z), y = W.riverY(s);
      if (h > y - 0.3 && h < y + 0.9) rs.push([x, h, z, 0.8 + rnd01(i * 6) * 0.5]);
    }
    for (let i = 0; i < 60; i++) {
      const a = rnd01(i * 2.9 + 1) * 6.283, x = LAKE.x + Math.cos(a) * (LAKE.r + 0.6 + rnd01(i) * 1.5), z = LAKE.z + Math.sin(a) * (LAKE.r + 0.6 + rnd01(i) * 1.5), h = heightAt(x, z);
      if (h > LAKE.level - 0.3 && h < LAKE.level + 1 && Math.hypot(x - b.x, z - b.z) > 5 && W.fallsLocal(x, z).r > W.FALLS.R0 + 2) rs.push([x, h, z, 0.8 + rnd01(i * 6) * 0.5]);
      const r2 = LAKE.r - 1.2 - rnd01(i * 3.3) * 3.5, px = LAKE.x + Math.cos(a + 0.3) * r2, pz = LAKE.z + Math.sin(a + 0.3) * r2;
      if (i % 3 === 0 && Math.hypot(px - b.x, pz - b.z) > 7) ls.push([px, LAKE.level + 0.02, pz, 0.8 + rnd01(i * 8) * 0.6]);
    }
    const up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    for (const [geo, list] of [[reed, rs], [pads, ls]]) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, z, sc], i) => im.setMatrixAt(i, m4.compose(_v.set(x, y - 0.05, z), q4.setFromAxisAngle(up, rnd01(i * 13) * 6.283), new THREE.Vector3(sc, sc, sc))));
      im.computeBoundingSphere(); scene.add(im); OVERWORLD.push(im);
    }
  }
  { // pedras nas margens da cascata dão forma ao leito
    const rk = [];
    for (let i = 4; i < W.WATERFALL.lip - 6; i += 3) { // margens do riacho lá em cima (a queda tem o paredão)
      const p = pts[i], q = pts[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, nx = -(q.z - p.z) / l, nz = (q.x - p.x) / l, w = 1.6 + 0.9 * i / pts.length;
      for (const sd of [-1, 1]) if (rnd01(i * 5 + sd) < 0.7) rk.push([p.x + nx * w * sd, p.z + nz * w * sd, 0.45 + rnd01(i * 3 + sd) * 0.45]);
    }
    const im = new THREE.InstancedMesh(NODE_MODELS.rock.geo, rockMat, rk.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
    const lowAt = (x, z) => Math.min(heightAt(x, z), heightAt(x + 0.6, z), heightAt(x - 0.6, z), heightAt(x, z + 0.6), heightAt(x, z - 0.6)); // na encosta: assenta pelo lado mais baixo
    rk.forEach(([x, z, sc], i) => im.setMatrixAt(i, m4.compose(_v.set(x, lowAt(x, z) - 0.1, z), q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i), new THREE.Vector3(sc, sc * 0.8, sc))));
    im.castShadow = true; im.computeBoundingSphere(); scene.add(im); OVERWORLD.push(im);
  }
  // mirante do pico: marco de pedras empilhadas e bandeira vermelha ao vento
  const S = W.SUMMIT, cairn = new THREE.Group(); // mesmas rochas texturizadas da ilha, empilhadas
  [0.62, 0.5, 0.4, 0.3].forEach((r, i) => { const s = new THREE.Mesh(V.rockGeometry(500 + i), rockMat); s.scale.set(r, r * 0.65, r); s.position.y = 0.2 + i * 0.36; s.rotation.y = i * 1.7; s.castShadow = true; cairn.add(s); });
  cairn.position.set(S.x, S.y - 0.15, S.z);
  const pole = new THREE.Mesh(Cyl(0.035, 0.04, 2.8, 5), new THREE.MeshStandardMaterial({ color: 0x7b5a3a })); pole.position.set(S.x + 0.1, S.y + 1.4, S.z);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55, 8, 2).translate(0.45, 0, 0), new THREE.MeshStandardMaterial({ color: 0xc8402f, emissive: 0x5a140c, side: THREE.DoubleSide, roughness: 0.9 })); // emissivo: contra o sol o pano não fica preto
  flag.position.set(S.x + 0.12, S.y + 2.5, S.z); SCENERY.flag = flag;
  scene.add(cairn, pole, flag); OVERWORLD.push(cairn, pole, flag); STATIC_COLLIDE.push([S.x, S.z, 0.7]);
  // acampamento abandonado: lona rasgada em "A", fogueira fria, troncos de assento, varal com pano
  const C = W.CAMP, cy = heightAt(C.x, C.z);
  const cloth = new THREE.MeshStandardMaterial({ color: 0xcfc2a0, side: THREE.DoubleSide, roughness: 1 });
  const tent = new THREE.Group();
  { // lona em "A": cumeeira a 1,8 m, abas até o chão; um canto caído (rasgado)
    const v = [-1.4, 1.8, 0, 1.4, 1.8, 0, 1.4, 0, 1.15, -1.4, 0.05, 1.15, -1.4, 1.8, 0, 1.4, 1.8, 0, 1.4, 0.6, -0.7, -1.4, 0, -1.15];
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); tg.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]); tg.computeVertexNormals();
    const m = new THREE.Mesh(tg, cloth); m.castShadow = true; tent.add(m);
  }
  tent.add(new THREE.Mesh(merge(part(Cyl(0.04, 0.04, 3, 5), 0x6b4a2f, { y: 1.82, rz: Math.PI / 2 }), part(Cyl(0.04, 0.04, 1.9, 5), 0x6b4a2f, { x: 1.45, y: 0.95 }), part(Cyl(0.04, 0.04, 1.9, 5), 0x6b4a2f, { x: -1.45, y: 0.95, rz: 0.2 })), mat));
  tent.position.set(C.x - 2.5, cy, C.z + 1.5); tent.rotation.y = 0.6;
  const ring = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; ring.push(part(Dod(0.17), 0x6d6a64, { x: Math.cos(a) * 0.55, y: 0.08, z: Math.sin(a) * 0.55, sy: 0.7 })); }
  ring.push(part(Cyl(0.07, 0.08, 0.9, 5), 0x2a2420, { y: 0.1, rz: Math.PI / 2, ry: 0.5 }), part(Cyl(0.07, 0.08, 0.8, 5), 0x2a2420, { y: 0.14, rz: Math.PI / 2, ry: -0.7 })); // carvão
  ring.push(part(Cyl(0.22, 0.24, 1.6, 7), 0x7b5a3a, { x: 1.6, y: 0.22, z: -0.6, rz: Math.PI / 2, ry: 0.3 }), part(Cyl(0.2, 0.22, 1.4, 7), 0x6e5034, { x: -0.5, y: 0.2, z: -1.7, rz: Math.PI / 2, ry: 1.5 }));
  const campfire = new THREE.Mesh(merge(...ring), mat); campfire.position.set(C.x, cy, C.z); campfire.castShadow = true;
  scene.add(tent, campfire); OVERWORLD.push(tent, campfire); STATIC_COLLIDE.push([tent.position.x, tent.position.z, 1.2]);
  // mangue na foz: touceiras de árvores com raízes-escora em arco até a lama, tronco curto que abre em galhos e copa de várias moitas
  const M = W.MANGROVE, mList = [], okM = (x, z) => { const h = heightAt(x, z); return h > SEA - 0.8 && h < SEA + 1.3; };
  for (let c = 0, tries = 0; c < 9 && tries < 300; tries++) { // centros das touceiras
    const a = rnd01(tries * 3.1) * 6.283, r = 4 + rnd01(tries * 7.7) * 30, cx = M.x + Math.cos(a) * r, cz = M.z + Math.sin(a) * r;
    if (!okM(cx, cz)) continue; c++;
    for (let k = 0, n = 0; k < 40 && n < 9; k++) { // árvores juntinhas: as copas se encostam
      const b = rnd01(c * 31 + k * 5.3) * 6.283, d = 1.8 + rnd01(c * 17 + k * 2.9) * 5.5, x = cx + Math.cos(b) * d, z = cz + Math.sin(b) * d;
      if (!okM(x, z) || mList.some(([px, pz]) => Math.hypot(px - x, pz - z) < 2.4)) continue;
      mList.push([x, z, 0.75 + rnd01(c * 7 + k) * 0.55, b * 3.7]); n++;
    }
  }
  const wood = [], bark = 0x5e4a36;
  for (let i = 0; i < 8; i++) { // raízes-escora: arco do tronco até o chão
    const a = i / 8 * 6.283 + rnd01(i) * 0.4, R = 0.9 + rnd01(i * 3) * 0.6, y0 = 0.7 + rnd01(i * 5) * 0.6;
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, y0, 0), new THREE.Vector3(Math.cos(a) * R * 0.6, y0 + 0.35, Math.sin(a) * R * 0.6), new THREE.Vector3(Math.cos(a) * R, -0.25, Math.sin(a) * R));
    wood.push(part(new THREE.TubeGeometry(curve, 6, 0.045 + rnd01(i * 7) * 0.02, 4), bark));
  }
  wood.push(part(Cyl(0.13, 0.17, 1.6, 6), bark, { y: 1.5 }));
  const tips = [[0.75, 3.0, 0.2], [-0.6, 3.2, 0.5], [0.1, 3.4, -0.75], [-0.2, 3.7, 0]];
  for (const [x, y, z] of tips) { // galhos do topo do tronco até cada moita
    const a = new THREE.Vector3(0, 2.2, 0), b = new THREE.Vector3(x * 0.8, y - 0.3, z * 0.8);
    wood.push(part(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.07, 5), bark));
  }
  const canopy = mergeGeometries(tips.map(([x, y, z], i) => FOL.bush.geo.clone().scale(1.9 + (i % 2) * 0.4, 1.3, 1.9 + (i % 2) * 0.4).translate(x, y - 0.7, z)));
  const mr = new THREE.InstancedMesh(merge(...wood), mat, mList.length), mc = new THREE.InstancedMesh(canopy, FOL.bush.mat, mList.length), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  mList.forEach(([x, z, sc, a], i) => {
    const y = Math.max(heightAt(x, z), SEA - 0.8);
    m4.compose(_v.set(x, y - 0.1, z), q4.setFromAxisAngle(up, a), new THREE.Vector3(sc, sc * (0.9 + rnd01(i) * 0.25), sc));
    mr.setMatrixAt(i, m4); mc.setMatrixAt(i, m4);
  });
  mr.castShadow = mc.castShadow = true; mr.computeBoundingSphere(); mc.computeBoundingSphere(); scene.add(mr, mc); OVERWORLD.push(mr, mc);
  for (const [x, z, sc] of mList) STATIC_COLLIDE.push([x, z, 0.35 * sc]); // tronco
  // ilhas do arquipélago no horizonte (só silhueta nesta fase)
  for (const I of W.DISTANT) {
    const g2 = new THREE.IcosahedronGeometry(1, 4), pp = g2.attributes.position, col = [];
    for (let i = 0; i < pp.count; i++) {
      let x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i); const n = W.fbm(x * 2 + I.x * 0.01, z * 2 + y);
      y = Math.max(-0.2, y) * (0.7 + n * 0.6); pp.setXYZ(i, x * I.r * (0.9 + n * 0.2), y * I.h, z * I.r * (0.7 + n * 0.3));
      const c = new THREE.Color(y < 0.06 ? 0xd9c38f : 0x3f6e34); col.push(c.r, c.g, c.b);
    }
    g2.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g2.computeVertexNormals();
    const isl = new THREE.Mesh(g2, mat); isl.position.set(I.x, SEA - 0.4, I.z); scene.add(isl); OVERWORLD.push(isl);
  }
  { // estação abandonada (ilha 6): antena treliçada com luz vermelha e o prédio do rádio (casca aberta: dá para entrar)
    const I = W.ISLES.find(k => k.id === 'station'), y0 = heightAt(I.x, I.z), ps = [];
    for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) ps.push(part(Box(0.12, 26, 0.12), 0x6a6e72, { x: x - 9, z, y: 13 }));
    for (let y = 1; y < 26; y += 2.2) ps.push(part(Box(1.5, 0.08, 0.08), 0x6a6e72, { x: -9, y, z: 0.7 }), part(Box(1.5, 0.08, 0.08), 0x6a6e72, { x: -9, y, z: -0.7 }), part(Box(0.08, 0.08, 1.5), 0x6a6e72, { x: -9.7, y }), part(Box(0.08, 0.08, 1.5), 0x6a6e72, { x: -8.3, y }));
    ps.push(part(Box(9, 0.25, 7), 0x8a8e90, { y: 3.4 }), part(Box(9, 3.4, 0.25), 0x9a9e9f, { y: 1.7, z: -3.4 }), part(Box(0.25, 3.4, 7), 0x9a9e9f, { x: -4.4, y: 1.7 }), part(Box(0.25, 3.4, 7), 0x9a9e9f, { x: 4.4, y: 1.7 }),
      part(Box(3, 3.4, 0.25), 0x9a9e9f, { x: -2.9, y: 1.7, z: 3.4 }), part(Box(3, 3.4, 0.25), 0x9a9e9f, { x: 2.9, y: 1.7, z: 3.4 }), part(Box(14, 0.3, 11), 0x7a7e80, { y: 0.1, x: -2 }));
    const st = new THREE.Mesh(merge(...ps), Object.assign(mat.clone(), { side: THREE.DoubleSide })); st.position.set(I.x, y0, I.z); st.castShadow = st.receiveShadow = true;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3a2a, fog: false })); lamp.position.set(I.x - 9, y0 + 26.4, I.z); SCENERY.lamp = lamp;
    scene.add(st, lamp); OVERWORLD.push(st, lamp); ISLE_DECOR.find(d => d.I === I).objs.push(st);
  }
}
function updateScenery(dt) {
  const t = V.shared.uTime.value;
  if (SCENERY.flag) { const f = SCENERY.flag; f.rotation.y = Math.sin(t * 1.3) * 0.25 + 0.4; const p = f.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(t * 6 + x * 5) * 0.08 * x); } p.needsUpdate = true; }
  if (sunsetTarp) { const p = sunsetTarp.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(t * 3.1 + x * 4 + p.getY(i) * 2) * 0.09 * x); } p.needsUpdate = true; } // lona batendo no vento
  if (SCENERY.lamp) SCENERY.lamp.visible = Math.sin(t * 2.2) > 0.2; // pisca
  // névoa da cachoeira
  const F = SCENERY.falls, fd = F ? Math.hypot(P.x - F.x, P.z - F.z) : 1e9;
  if (SCENERY.spring && Math.hypot(P.x - SCENERY.spring.x, P.z - SCENERY.spring.z) < 30 && Math.random() < dt * 3) burst(SCENERY.spring.x + (Math.random() - 0.5) * 0.6, SCENERY.spring.y + 0.05, SCENERY.spring.z + (Math.random() - 0.5) * 0.6, 0xeaf6ff, 1); // borbulha
  if (fd < 45) {
    if (Math.random() < dt * 10) burst(F.x + (Math.random() - 0.5) * 3, LAKE.level + 0.2, F.z + (Math.random() - 0.5) * 3, 0xeaf6ff, 3);
    const st = SCENERY.fallsSteep; if (st.length && Math.random() < dt * 8) { const p = st[Math.floor(Math.random() * st.length)]; burst(p.x + (Math.random() - 0.5), p.y + 0.3, p.z + (Math.random() - 0.5), 0xf4fbff, 1); } // spray nos degraus
  }
  const bow = SCENERY.bow; // arco-íris: só de dia, sem chuva, de frente para quem olha
  if (bow) { const fl = W.fallsLocal(P.x, P.z), inside = fl.r > W.FALLS.R0 - 0.8 && Math.abs(fl.th) < 0.7; const o = fd < 80 && !inside ? 0.22 * smooth(0.55, 0.85, V.waterUniforms.uDay.value) * (1 - WX.state.rain) : 0; bow.material.opacity += (o - bow.material.opacity) * Math.min(1, dt * 2); bow.visible = bow.material.opacity > 0.005; bow.rotation.y = Math.atan2(camera.position.x - bow.position.x, camera.position.z - bow.position.z); }
  const fi = SCENERY.fish; // peixe pulando no rio/lago, perto do jogador
  if (fi) {
    if (fi.t < 0 && Math.random() < dt * 0.3) {
      const inLake = Math.random() < 0.35, s = W.RIVER_END * (0.05 + Math.random() * 0.9), p = W.riverPoint(s), a = Math.random() * 6.283;
      const x = inLake ? LAKE.x + Math.cos(a) * LAKE.r * 0.6 * Math.random() : p.x, z = inLake ? LAKE.z + Math.sin(a) * LAKE.r * 0.6 * Math.random() : p.z, d = Math.hypot(P.x - x, P.z - z);
      if (d > 5 && d < 40) Object.assign(fi, { t: 0, x, z, y: inLake ? LAKE.level : W.riverY(s), dx: inLake ? Math.cos(a) : p.tx, dz: inLake ? Math.sin(a) : p.tz, h: 0.5 + Math.random() * 0.4 });
      if (fi.t === 0) { burst(x, fi.y + 0.1, z, 0xeaf6ff, 4); fi.m.visible = true; }
    }
    if (fi.t >= 0) {
      const T = 0.75, k = (fi.t += dt) / T, x = fi.x + fi.dx * k * 1.4, z = fi.z + fi.dz * k * 1.4;
      fi.m.position.set(x, fi.y + fi.h * 4 * k * (1 - k), z); fi.m.rotation.set(0, Math.atan2(fi.dx, fi.dz), 0); fi.m.rotateX(-(1 - 2 * k) * 1.1); // nariz acompanha o arco
      if (k >= 1) { fi.t = -1; fi.m.visible = false; burst(x, fi.y + 0.1, z, 0xeaf6ff, 5); fi.ripple.position.set(x, fi.y + 0.08, z); fi.rt = 0; }
    }
    if (fi.rt >= 0) { fi.rt += dt; const k = fi.rt / 1.6; fi.ripple.scale.setScalar(0.3 + k * 1.6); fi.ripple.material.opacity = 0.7 * (1 - k); if (k >= 1) { fi.rt = -1; fi.ripple.material.opacity = 0; } }
  }
}
// fauna da ilha: borboletas nas frutas silvestres, vaga-lumes na mata, galinhas perto dos ninhos
const FAUNA = (() => {
  const every = (arr, k) => arr.filter((_, i) => i % k === 0);
  const fruitSpots = every(nodes.filter(n => n.type.startsWith('wild_') || n.type === 'berry'), 3).slice(0, 22);
  const forestSpots = [...every(nodes.filter(n => n.type === 'jungle'), 14).slice(0, 16), ...[0, 1, 2, 3, 4, 5].map(i => ({ x: LAKE.x + Math.cos(i) * (LAKE.r + 4), z: LAKE.z + Math.sin(i) * (LAKE.r + 4) })), ...[0.15, 0.35, 0.55, 0.75].map(k => W.riverPoint(k * W.RIVER_END))]; // + margens do rio
  const w = createWildlife(scene, { fruitSpots, forestSpots, nestSpots: nodes.filter(n => n.type === 'nest') });
  OVERWORLD.push(w.group); return w;
})();
// animais caçáveis (src/creatures.js): capivaras na beira do rio, javalis e onças na mata (onças longe da praia inicial)
const CRE = (() => {
  const land = (x, z) => !waterAt(x, z) && heightAt(x, z) > SEA + 0.5 && W.coastDist(x, z) > 3, far = (x, z, r) => Math.hypot(x - W.SPAWN.x, z - W.SPAWN.z) > r, sp = [];
  for (let i = 0; i < 8; i++) { const p = W.riverPoint(W.RIVER_END * (0.1 + i * 0.1)), off = (i % 2 ? 1 : -1) * 9, x = p.x - p.tz * off, z = p.z + p.tx * off; if (land(x, z)) sp.push({ type: 'deer', x, z }); }
  const jungle = nodes.filter(n => n.type === 'jungle' && land(n.x + 2, n.z + 2));
  jungle.filter((n, i) => i % 23 === 5 && far(n.x, n.z, 50)).slice(0, 7).forEach(n => sp.push({ type: 'stag', x: n.x + 2, z: n.z + 2 }));
  jungle.filter((n, i) => i % 41 === 7 && far(n.x, n.z, 130)).slice(0, 3).forEach(n => sp.push({ type: 'wolf', x: n.x + 2, z: n.z + 2 }));
  return createCreatures(scene, sp, { heightAt: (x, z) => Math.max(heightAt(x, z), L.floorTop(structs, x, z) ?? -1e9), isLand: (x, z) => !waterAt(x, z) && heightAt(x, z) > SEA + 0.3 && W.slopeAt(x, z) < 0.9,
    blocked: (x, z, r) => L.blockingPiece(structs, x, z, r), part, merge, Box, Dod, mat });
})();
OVERWORLD.push(CRE.group);
const CAVE_CHUNKS = chunkMeshes.filter(im => im.boundingSphere.center.y < W.CAVE.y + 80); // a caverna fica 140 m abaixo do mar (x > 400 pegava as ilhas do leste)
OVERWORLD.push(...chunkMeshes.filter(im => !CAVE_CHUNKS.includes(im)));
CAVE_CHUNKS.forEach(im => { im.visible = false; });
const caveGroup = buildCave(TEX, HEIGHT_TEX); caveGroup.visible = false; scene.add(caveGroup);
const wobbles = [];
const CROP_GEO = {}; // fruta -> {geo, mat} (canteiros e silvestres compartilham)
loadBaked('assets/meshy/bottle.glb', 0.45, (geo, m) => { for (const ch of inst.bottle.chunks) { ch.full.geometry = geo; ch.full.material = m; } });
loadBaked('assets/meshy/chest.glb', 1.3, (geo, m) => { for (const ch of inst.chest.chunks) for (const im of [ch.full, ch.dep]) { im.geometry = geo; im.material = m; } });
for (const [t, [fruit, size]] of Object.entries(WILD)) loadBaked(`assets/meshy/plant_${fruit}.glb`, size, (geo, m) => {
  CROP_GEO[fruit] = { geo, mat: m, size };
  for (const ch of inst[t]?.chunks ?? []) { ch.full.geometry = geo; ch.full.material = m; ch.full.computeBoundingSphere(); ch.full.boundingSphere.radius += 8; }
  for (const s of structs) if (s.type === 'plot') s.cropKey = null; // força redesenhar canteiros
});

// ============ partículas (pool) ============
const PMAX = 96;
const pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), new THREE.MeshBasicMaterial(), PMAX);
pMesh.frustumCulled = false; scene.add(pMesh);
const parts = Array.from({ length: PMAX }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
for (let i = 0; i < PMAX; i++) { pMesh.setMatrixAt(i, ZERO); pMesh.setColorAt(i, _c.set(0xffffff)); }
let pNext = 0;
function burst(x, y, z, color, n = 8) {
  for (let k = 0; k < n; k++) {
    const i = pNext++ % PMAX, p = parts[i];
    Object.assign(p, { life: 0.5 + Math.random() * 0.3, x, y, z, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4 });
    pMesh.setColorAt(i, _c.set(color));
  }
  pMesh.instanceColor.needsUpdate = true;
}
function updateParticles(dt) {
  for (let i = 0; i < PMAX; i++) {
    const p = parts[i];
    if (p.life <= 0) continue;
    p.life -= dt; p.vy -= 12 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.life <= 0) { pMesh.setMatrixAt(i, ZERO); continue; }
    _m.makeScale(p.life * 1.6, p.life * 1.6, p.life * 1.6).setPosition(p.x, p.y, p.z); pMesh.setMatrixAt(i, _m);
  }
  pMesh.instanceMatrix.needsUpdate = true;
}

// anéis d'água (pool)
const rings = Array.from({ length: 4 }, () => {
  const r = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.4, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }));
  r.userData.t = 1; scene.add(r); return r;
});
let ringNext = 0;
function ripple(x, y, z) { const r = rings[ringNext++ % rings.length]; r.position.set(x, y + 0.02, z); r.userData.t = 0; }
function updateRings(dt) {
  for (const r of rings) { if (r.userData.t >= 1) { r.material.opacity = 0; continue; } r.userData.t += dt * 0.9; r.scale.setScalar(1 + r.userData.t * 4); r.material.opacity = 0.7 * (1 - r.userData.t); }
}

// ============ estruturas ============
const structs = [];
const PROPS = {}; // modelos do Meshy para construções, quando carregados
for (const [type, size] of [['campfire', 1.5], ['shelter', 3.6]]) loadModel(`assets/meshy/${type}.glb`, size, m => {
  PROPS[type] = m;
  for (const s of structs) if (s.type === type) { scene.remove(s.obj); s.obj = null; addStruct(s, true); }
});
// ---- peças da base (grade de 2 m; paredes ao longo de x, giradas pela borda) ----
const PIECE_GEO = (() => {
  const plank = (x, h, c) => part(Box(0.4, h, 0.2), c, { x, y: h / 2 - 1.2 }); // tábua de pé, 1,2 m enterrada (morro)
  const posts = [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].map(([x, z]) => part(Cyl(0.08, 0.1, 1.6, 6), 0x5e4430, { x, z, y: -0.85 }));
  return {
    floor: merge(...[-0.75, -0.25, 0.25, 0.75].map((x, i) => part(Box(0.48, 0.12, 2), i % 2 ? 0x9a7048 : 0x8a6440, { x, y: -0.06 })), ...posts, part(Box(2, 0.1, 0.12), 0x6e5034, { y: -0.2, z: -0.9 }), part(Box(2, 0.1, 0.12), 0x6e5034, { y: -0.2, z: 0.9 })),
    wall: merge(...[-0.8, -0.4, 0, 0.4, 0.8].map((x, i) => plank(x, 3.5 + (i % 2) * 0.15, i % 2 ? 0x8a6440 : 0x7b5a3a)), part(Box(2, 0.14, 0.12), 0x5e4430, { y: 0.5, z: 0.14 }), part(Box(2, 0.14, 0.12), 0x5e4430, { y: 1.8, z: 0.14 })),
    wall_stone: merge(...[0, 1, 2, 3, 4, 5].flatMap(r => [0, 1, 2].map(c => part(Box(0.64 + (r % 2 ? 0 : 0.02), 0.56, 0.34), [0x8d8f91, 0x9a9b98, 0x7f8183][(r + c) % 3], { x: (c - 1) * 0.66 + (r % 2 ? 0.1 : -0.1), y: r * 0.58 - 0.9 })))),
    door_frame: merge(part(Box(0.25, 3.6, 0.22), 0x6e5034, { x: -0.88, y: 0.6 }), part(Box(0.25, 3.6, 0.22), 0x6e5034, { x: 0.88, y: 0.6 }), part(Box(2, 0.3, 0.22), 0x6e5034, { y: 2.25 })),
    door: merge(...[0.17, 0.5, 0.83, 1.16].map((x, i) => part(Box(0.32, 2.05, 0.1), i % 2 ? 0x9a7048 : 0x8a6440, { x, y: 1.03 })), part(Box(1.3, 0.12, 0.12), 0x5e4430, { x: 0.65, y: 0.5, z: 0.08 }), part(Box(1.3, 0.12, 0.12), 0x5e4430, { x: 0.65, y: 1.6, z: 0.08 })),
    spikes: merge(part(Cyl(0.12, 0.12, 2, 6), 0x6e5034, { y: 0.35, rz: Math.PI / 2 }), ...[-0.8, -0.4, 0, 0.4, 0.8].flatMap((x, i) => [part(Cone(0.08, 1.5, 5), 0xa58a5a, { x, y: 0.75, z: 0.25, rx: 0.55 }), part(Cone(0.08, 1.3, 5), 0x9a7a4c, { x: x + 0.2, y: 0.65, z: -0.25, rx: -0.55 + i * 0.02 })])),
  };
})();
const torchFlameMat = new THREE.MeshBasicMaterial({ color: 0xffa23a, fog: false }), torchCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, fog: false });
function buildTorch() { // suporte na parede + cabo inclinado para fora + chama (pisca em updateFireLights)
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(part(Box(0.12, 0.3, 0.06), 0x5e4430, { z: 0.03 }), part(Cyl(0.035, 0.045, 0.6, 6), 0x7b5a3a, { y: 0.12, z: 0.16, rx: 0.45 }), part(Cyl(0.06, 0.05, 0.12, 6), 0x3a2e26, { y: 0.4, z: 0.29, rx: 0.45 })), mat));
  const flame = new THREE.Group(); flame.position.set(0, 0.5, 0.33);
  flame.add(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 6).translate(0, 0.14, 0), torchFlameMat), new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5).translate(0, 0.09, 0), torchCoreMat));
  g.add(flame); g.userData.flame = flame; return g;
}
function buildPiece(type, s) {
  const g = new THREE.Group();
  if (type === 'doorway') {
    g.add(new THREE.Mesh(PIECE_GEO.door_frame, mat));
    const pivot = new THREE.Group(); pivot.position.x = -0.75; pivot.add(new THREE.Mesh(PIECE_GEO.door, mat)); g.add(pivot);
    pivot.rotation.y = s.open ? -Math.PI / 2 : 0; g.userData.door = pivot;
  } else g.add(new THREE.Mesh(PIECE_GEO[type], mat));
  g.traverse(o => { if (o.isMesh) { o.castShadow = type !== 'floor'; o.receiveShadow = true; } });
  return g;
}
function buildStruct(type, s) {
  if (L.PIECES[type]) return buildPiece(type, s);
  if (type === 'torch') return buildTorch();
  if (type === 'plot') return s.soil ? buildSoil() : buildPlot();
  if (type === 'fish_trap') { // gaiola de bambu no fundo + boia na superfície
    const g = new THREE.Group(), depth = Math.max(0.3, SEA - heightAt(s.x, s.z));
    const bam = new THREE.MeshStandardMaterial({ color: 0xa8b45a, roughness: 0.8 });
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.7, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xa8b45a, wireframe: true }));
    cage.position.y = 0.35; g.add(cage);
    for (const y of [0.02, 0.7]) { const r = new THREE.Mesh(new THREE.TorusGeometry(y ? 0.45 : 0.55, 0.03, 4, 14), bam); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, depth, 4), new THREE.MeshStandardMaterial({ color: 0xcbb88a })); rope.position.y = 0.7 + (depth - 0.7) / 2; g.add(rope);
    const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe8542f, roughness: 0.5 })); buoy.position.y = depth; g.add(buoy);
    g.userData.buoy = buoy; return g;
  }
  if (type === 'lighthouse') return buildLighthouse(s?.stage ?? 0, !!s?.lit);
  const g = new THREE.Group();
  if (PROPS[type]) {
    g.add(PROPS[type].clone());
    if (type === 'campfire') {
      const flame = new THREE.Mesh(merge(part(Cone(0.3, 0.8, 5), 0xff8a2a, { y: 0.6 }), part(Cone(0.17, 0.55, 5), 0xffd25a, { y: 0.5 })), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55 }));
      g.add(flame); g.userData = { flame };
    }
  } else if (type === 'campfire') {
    const ps = [];
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; ps.push(part(Dod(0.2), 0x7d7d78, { x: Math.cos(a) * 0.62, y: 0.1, z: Math.sin(a) * 0.62, sy: 0.7 })); }
    ps.push(part(Cyl(0.07, 0.08, 1, 5), 0x6b4a2f, { y: 0.16, rz: Math.PI / 2, ry: 0.4 }), part(Cyl(0.07, 0.08, 1, 5), 0x5c3f27, { y: 0.2, rz: Math.PI / 2, ry: -0.8 }), part(Cyl(0.07, 0.08, 1, 5), 0x6b4a2f, { y: 0.24, rz: Math.PI / 2, ry: 1.6 }));
    const base = new THREE.Mesh(merge(...ps), mat); base.castShadow = true;
    const flame = new THREE.Mesh(merge(part(Cone(0.35, 0.9, 5), 0xff8a2a, { y: 0.65 }), part(Cone(0.2, 0.6, 5), 0xffd25a, { y: 0.55 })), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 }));
    g.add(base, flame); g.userData = { flame };
  } else if (type === 'hammock') {
    // dois postes de tronco, cordas e o pano caindo em curva (comprimento no eixo x local = para o mar)
    const cloth = new THREE.PlaneGeometry(2.6, 0.9, 16, 3).rotateX(-Math.PI / 2), cp = cloth.attributes.position;
    for (let i = 0; i < cp.count; i++) { const u = cp.getX(i) / 1.3, w = cp.getZ(i) / 0.45; cp.setY(i, 0.95 - 0.38 * (1 - u * u) + 0.12 * w * w); cp.setZ(i, cp.getZ(i) * (1 - 0.75 * u * u)); }
    const stripes = new Float32Array(cp.count * 3);
    for (let i = 0; i < cp.count; i++) { const c = new THREE.Color(Math.floor((cp.getZ(i) / 0.45 + 1) * 3.5) % 2 ? 0xd8452f : 0xf2e6c8); stripes.set([c.r, c.g, c.b], i * 3); }
    cloth.setAttribute('color', new THREE.BufferAttribute(stripes, 3)); cloth.computeVertexNormals();
    const clothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    const frame = merge(part(Cyl(0.09, 0.12, 2.1, 7), 0x7b5a3a, { x: -2.05, y: 1.05, rz: 0.08 }), part(Cyl(0.09, 0.12, 2.1, 7), 0x7b5a3a, { x: 2.05, y: 1.05, rz: -0.08 }),
      part(Cyl(0.015, 0.015, 1.1, 4), 0xcbb88a, { x: -1.68, y: 1.35, rz: 0.75 }), part(Cyl(0.015, 0.015, 1.1, 4), 0xcbb88a, { x: 1.68, y: 1.35, rz: -0.75 }));
    const fm = new THREE.Mesh(frame, mat), cm = new THREE.Mesh(cloth, clothMat);
    fm.castShadow = cm.castShadow = true; g.add(fm, cm);
  } else {
    const leaf = 0x6f8f3a;
    g.add(new THREE.Mesh(merge(
      part(Box(3.4, 0.12, 2.3), leaf, { x: -0.78, y: 1.0, rz: 0.82 }), part(Box(3.4, 0.12, 2.3), 0x7a9a42, { x: 0.78, y: 1.0, rz: -0.82 }),
      part(Cyl(0.07, 0.07, 3.6, 5), 0x6b4a2f, { y: 1.85, rz: Math.PI / 2 }), part(Cyl(0.06, 0.06, 2, 5), 0x6b4a2f, { x: 0, y: 0.95, z: 1.65, rz: 0 }),
      part(Cyl(0.06, 0.06, 2, 5), 0x6b4a2f, { x: 0, y: 0.95, z: -1.65 }), part(Box(2.6, 0.08, 3.2), 0xb59a62, { y: 0.04 }),
    ).rotateY(Math.PI / 2), mat));
    g.children[0].castShadow = true;
  }
  return g;
}
// farol: cresce a cada etapa reconstruída; aceso, ganha luz e um facho girando
function buildLighthouse(stage, lit) {
  const g = new THREE.Group(), H = stage >= 1 ? 11 : 3.2, ps = [];
  for (let i = 0; i < 11; i++) { const a = i * 0.57 + rnd01(i) * 0.3; ps.push(part(Dod(0.35 + rnd01(i + 9) * 0.45), 0x8b8a84, { x: Math.cos(a) * 2.8, y: 0.2, z: Math.sin(a) * 2.8, sy: 0.6 })); }
  ps.push(part(Cyl(2.1, 2.35, 0.6, 14), 0x9a958a, { y: 0.3 }));
  for (let i = 0, n = Math.ceil(H / 1.8); i < n; i++) { // faixas brancas e vermelhas, afinando para cima
    const h0 = i * 1.8, h1 = Math.min(H, h0 + 1.8);
    ps.push(part(Cyl(1.6 - h1 * 0.045, 1.6 - h0 * 0.045, h1 - h0, 16), i % 2 ? 0xc8402f : 0xf1ece0, { y: 0.6 + (h0 + h1) / 2 }));
  }
  if (stage === 0) for (let i = 0; i < 6; i++) ps.push(part(Box(0.55, 0.4 + rnd01(i + 3) * 0.9, 0.35), 0xe6e0d2, { x: Math.cos(i * 1.05) * 1.35, y: 3.9, z: Math.sin(i * 1.05) * 1.35, ry: -i * 1.05 })); // borda quebrada
  ps.push(part(Box(0.9, 1.8, 0.2), 0x5a3d26, { y: 1.5, x: 1.55, ry: Math.PI / 2 }));
  if (stage >= 2) {
    ps.push(part(Cyl(1.8, 1.8, 0.18, 18), 0x3a3a3a, { y: 0.6 + H }), part(new THREE.TorusGeometry(1.75, 0.04, 4, 28), 0x3a3a3a, { y: 1.45 + H, rx: Math.PI / 2 }));
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; ps.push(part(Cyl(0.03, 0.03, 0.85, 4), 0x3a3a3a, { x: Math.cos(a) * 1.75, y: 1.05 + H, z: Math.sin(a) * 1.75 })); }
  }
  if (stage >= 3) ps.push(part(Cyl(1.05, 1.05, 0.2, 14), 0x3a3a3a, { y: H + 3 }), part(Cone(1.25, 1.1, 14), 0xc8402f, { y: H + 3.65 }), part(Cyl(0.05, 0.05, 0.6, 5), 0x3a3a3a, { y: H + 4.4 }));
  const m = new THREE.Mesh(merge(...ps), mat); m.castShadow = m.receiveShadow = true; g.add(m);
  if (stage >= 3) { const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.2, 14, 1, true), crystalMat); lens.position.y = H + 1.8; g.add(lens); }
  if (lit) {
    const beam = new THREE.Group(); beam.position.y = H + 1.8;
    const cone = new THREE.ConeGeometry(5, 70, 18, 1, true).translate(0, -35, 0).rotateZ(Math.PI / 2);
    const bm = V.beamMaterial(0xfff1c2, 70); // some com a distância e nas bordas (não é um cone sólido)
    beam.add(new THREE.Mesh(cone, bm), new THREE.Mesh(cone, bm).rotateY(Math.PI));
    const pl = new THREE.PointLight(0xffe2a0, 40, 45, 1.4); pl.position.y = 0.3; beam.add(pl);
    g.add(beam); g.userData.beam = beam;
  }
  return g;
}
STATIC_COLLIDE.push([W.LIGHTHOUSE.x, W.LIGHTHOUSE.z, 2.3]);
function ensureCamp() {
  if (!structs.some(s => s.type === 'lighthouse')) addStruct({ type: 'lighthouse', x: W.LIGHTHOUSE.x, z: W.LIGHTHOUSE.z, rot: 0, prebuilt: true, stage: 0 });
  if (!structs.some(s => s.prebuilt && s.type === 'campfire')) {
    const c = W.SUNSET, sh = W.SUNSET_SHORE, l = Math.hypot(sh.x - c.x, sh.z - c.z);
    addStruct({ type: 'campfire', x: c.x + (sh.x - c.x) / l * 2.5, z: c.z + (sh.z - c.z) / l * 2.5, rot: 0, prebuilt: true });
  }
  if (!structs.some(s => s.prebuilt && s.type === 'hammock')) {
    const c = W.LAGOON, sh = W.LAGOON_SHORE;
    addStruct({ type: 'hammock', x: c.x, z: c.z, rot: Math.atan2(-(sh.z - c.z), sh.x - c.x), prebuilt: true }); // +x local aponta para o mar
  }
}
// descanso na rede: câmera deitada olhando o mar, o tempo passa rápido e a energia volta
const rest = { on: false, t: 0, s: null };
function startRest(s) {
  Object.assign(rest, { on: true, t: 0, s }); harvest.node = null; cancelFishing();
  const fx = Math.cos(s.rot), fz = -Math.sin(s.rot); // para onde a rede aponta
  Object.assign(P, { x: s.x - fx * 0.6, z: s.z - fz * 0.6, yaw: Math.atan2(-fx, -fz), pitch: -0.04 });
  flags.add('hammock'); toast('Descansando na rede… (W A S D para levantar)', 'good');
}
function updateRest(dt) {
  rest.t += dt;
  clock += dt * 24 / DAY_SECONDS * 20; // 20x: uma hora de jogo a cada ~1,25 s
  stats.stamina = Math.min(100, stats.stamina + dt * 30); stats.hp = Math.min(100, stats.hp + dt * 2);
  stats.food = Math.max(5, stats.food - dt * 0.4); stats.water = Math.max(5, stats.water - dt * 0.5);
  const sway = Math.sin(rest.t * 1.1);
  camera.position.set(P.x, heightAt(rest.s.x, rest.s.z) + 0.95 + sway * 0.02, P.z);
  camera.rotation.set(P.pitch + sway * 0.01, P.yaw + sway * 0.03, sway * 0.025);
  camera.updateMatrixWorld();
  hand.visible = false;
  if (['forward', 'back', 'left', 'right', 'jump'].some(down) || rest.t > 12) {
    rest.on = false; hand.visible = true;
    const fx = Math.cos(rest.s.rot), fz = -Math.sin(rest.s.rot);
    P.x = rest.s.x - fz * 1.3; P.z = rest.s.z + fx * 1.3; P.y = heightAt(P.x, P.z);
    toast('Energia restaurada ☀️', 'good');
  }
}
function addStruct(s, rebuild = false) { s.obj = buildStruct(s.type, s); s.obj.position.set(s.x, s.y ?? groundAt(s.x, s.z), s.z); s.obj.rotation.y = s.rot; scene.add(s.obj); if (!rebuild) structs.push(s); refreshGrassClear(); }
// canteiro = quadrado (gira junto), fogueira e abrigo = círculo
let grassAt = { x: 0, z: 0 }; // clareiras: as construções mais perto primeiro (o limite é por quadro)
function refreshGrassClear() {
  let P; try { P = window.game ? window.game.P : W.SPAWN; } catch { P = W.SPAWN; } // chamado também durante o carregamento, antes do jogador existir
  grassAt = { x: P.x, z: P.z };
  V.setGrassClear([[W.CAMP.x, W.CAMP.z, 5, 0], [W.SUMMIT.x, W.SUMMIT.z, 2.5, 0], [W.WATERFALL.x, W.WATERFALL.z, 3.5, 0], [W.GROTTO.x, W.GROTTO.z, 3, 0], ...[-1.2, -0.6, 0.6, 1.2].map(th => { const w = W.fallsWorld(Math.cos(th) * (W.FALLS.R0 - 1), Math.sin(th) * (W.FALLS.R0 - 1)); return [w.x, w.z, 1.6, 0]; }), ...structs.filter(s => !L.PIECES[s.type]?.edge && s.type !== 'torch').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)).map(s => s.type === 'plot' ? [s.x, s.z, s.soil ? 0.95 : 1.35, 1 + s.rot] : s.type === 'floor' ? [s.x, s.z, 1.15, 1] : L.PIECES[s.type] ? [s.x, s.z, 0.5, 0] : [s.x, s.z, { shelter: 2.2, hammock: 2.4, lighthouse: 3.4, torch: 0.01 }[s.type] ?? 1.1, 0])]); // + clareiras fixas dos locais
}
const fireLights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xff9a3c, 0, 16, 1.6); scene.add(l); return l; }); // fogueiras e tochas mais perto
// as 2 fogueiras mais próximas do jogador recebem as luzes
function updateFireLights(night) {
  if (inCave) {
    const [lamp, glow] = fireLights, now = performance.now();
    lamp.color.setHex(0xffc27a); lamp.distance = 28; lamp.position.set(P.x, P.y + 2.1, P.z);
    lamp.intensity = 14 * (0.93 + 0.07 * Math.sin(now / 70) * Math.sin(now / 37));
    let best = null, bd = 1e9;
    for (const n of nodes) if (n.type === 'crystal' && n.dep == null) { const d = Math.hypot(n.x - P.x, n.z - P.z); if (d < bd) { bd = d; best = n; } }
    glow.color.setHex(0x5fd0ff); glow.distance = 16; glow.intensity = best ? 18 : 0; fireLights[2].intensity = fireLights[3].intensity = 0;
    if (best) glow.position.set(best.x, best.y + 1, best.z);
    return;
  }
  const fires = structs.filter(s => s.type === 'campfire' || s.type === 'torch').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
  const handTorch = heldObjKey === 'torch' && hand.visible ? heldObj.children[0]?.children[0] : null; // tocha na mão também ilumina
  if (handTorch) fires.unshift({ type: 'torch', x: P.x, z: P.z, obj: handTorch });
  const now = performance.now();
  fireLights.forEach((l, i) => {
    const s = fires[i];
    if (!s) { l.intensity = 0; return; }
    const f = 0.85 + 0.15 * Math.sin(now / 90 + s.x) * Math.sin(now / 53), torch = s.type === 'torch';
    l.color.setHex(torch ? 0xffa64a : 0xff9a3c); l.distance = torch ? 13 : 16;
    if (torch) { const fl = s.obj.userData.flame.getWorldPosition(_v); l.position.set(fl.x, fl.y + 0.25, fl.z); } else l.position.set(s.x, s.obj.position.y + 1, s.z);
    l.intensity = (torch ? 1 + night * 11 : 2 + night * 20) * f;
  });
  for (const s of fires) s.obj.userData.flame?.scale.set(1, 0.85 + 0.15 * Math.sin(now / 90 + s.x), 1);
}
const ghost = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.3, 16), new THREE.MeshBasicMaterial({ color: 0x8fd14f, transparent: true, opacity: 0.35, depthWrite: false }));
ghost.visible = false; scene.add(ghost);
let ghostRot = 0;

// ============ viewmodel (mão) ============
const hand = new THREE.Group(); hand.position.set(0.24, -0.25, -0.56); hand.scale.setScalar(0.8); camera.add(hand);
const VM = {
  axe: merge(part(Cyl(0.025, 0.03, 0.7, 6), 0x7b5a3a, { y: 0 }), part(Box(0.2, 0.12, 0.05), 0x8d8f91, { x: 0.07, y: 0.3 }), part(Cyl(0.035, 0.035, 0.08, 5), 0xa58a5a, { y: 0.27, rx: Math.PI / 2 })),
  pickaxe: merge(part(Cyl(0.025, 0.03, 0.7, 6), 0x7b5a3a, {}), part(Box(0.38, 0.06, 0.06), 0x8d8f91, { y: 0.32 }), part(Cone(0.04, 0.12, 4), 0x8d8f91, { x: 0.24, y: 0.32, rz: -Math.PI / 2 })),
  rod: merge(part(Cyl(0.012, 0.024, 1.5, 5), 0x9b7a4c, { y: 0.55 }), part(Cyl(0.045, 0.045, 0.06, 8), 0x3a3a3a, { y: -0.05, rz: Math.PI / 2 })),
  hook: merge(part(Cyl(0.016, 0.02, 0.5, 6), 0x7b5a3a, { y: 0.05 }), part(new THREE.TorusGeometry(0.05, 0.012, 4, 10, Math.PI * 1.3), 0x6f747a, { y: 0.32, rz: Math.PI * 0.85 })), // cabo + gancho (corda sai da mão no laço)
  paddle: merge(part(Cyl(0.022, 0.026, 1.2, 6), 0x8a6a45, { y: 0.3 }), part(Box(0.16, 0.42, 0.03), 0x7b5a3a, { y: 0.95 })),
  spear: merge(part(Cyl(0.02, 0.025, 1.4, 6), 0x8a6a45, { y: 0.3 }), part(Cone(0.05, 0.22, 4), 0x8d8f91, { y: 1.1 }), part(Cyl(0.03, 0.03, 0.08, 5), 0xc9b27a, { y: 0.97 })), // cabo + ponta de pedra amarrada
  hoe: merge(part(Cyl(0.022, 0.026, 1.0, 6), 0x7b5a3a, { y: 0.15 }), part(Box(0.05, 0.08, 0.24), 0x8d8f91, { y: 0.62, z: 0.1, rx: 0.3 })),
};
const vmMesh = {};
for (const [k, g] of Object.entries(VM)) { const m = new THREE.Mesh(g, mat); m.visible = false; hand.add(m); vmMesh[k] = m; }
vmMesh.axe.rotation.set(-0.2, 0, 0.35); vmMesh.pickaxe.rotation.set(-0.2, 0, 0.35);
vmMesh.rod.rotation.set(-0.85, 0, 0.15); vmMesh.spear.rotation.set(-1.2, 0, 0.1); vmMesh.hoe.rotation.set(-0.2, 0, 0.35);
const rodTip = new THREE.Object3D(); rodTip.position.y = 1.3; vmMesh.rod.add(rodTip);
// ferramentas do Meshy: o modelo entra como filho do viewmodel (herda giro/visibilidade) e a primitiva some
const TOOL_FIT = { axe: { len: 0.75, y: -0.3, rot: [0, 0, 0] }, pickaxe: { len: 0.78, y: -0.3, rot: [0, 0, 0] }, rod: { len: 1.6, y: -0.15, rot: [0, 0, 0] } };
const TOOL_MODEL = {}; // cópia do modelo para a mão do personagem em 3ª pessoa
for (const [k, f] of Object.entries(TOOL_FIT)) loadModel(`assets/meshy/${k}.glb`, f.len, m => {
  m.position.y = f.y; m.rotation.set(...f.rot); TOOL_MODEL[k] = m.clone();
  m.traverse(o => { if (o.isMesh) o.castShadow = false; });
  vmMesh[k].geometry = new THREE.BufferGeometry(); vmMesh[k].add(m);
}, { anyAxis: true, alignY: true });
let swingT = 1;
// braço direito: antebraço, manga e mão com dedos de 3 falanges.
// A mão é montada num referencial "canônico" (cabo no eixo X, dorso em +z, dedos em +y) e girada para que
// o punho feche em volta do cabo da ferramenta e o pulso encontre o antebraço.
let SKIN = 0xc98d62, SKIN_D = 0xb87b52, SLEEVE = 0x8a7458; // trocados por recolorArms(look)
const armMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
const ARM_POS = new THREE.Vector3(0, 0.02, 0.02), ARM_ROT = new THREE.Euler(-0.95, 0.15, 0.4);
const tint = (g, color) => {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
const UP = new THREE.Vector3(0, 1, 0);
// osso: cilindro afinando de a até b + junta esférica em b
function bone(a, b, r0, r1, color = SKIN) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, 10, 1, true).translate(0, len / 2, 0)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate(a.x, a.y, a.z);
  return [tint(g, color), tint(new THREE.SphereGeometry(r1, 10, 6).translate(b.x, b.y, b.z), color)];
}
// dedo: cadeia de falanges que dobra em volta do eixo X (curl 1 = punho fechado, ~0.2 = mão relaxada)
const CURL_AXIS = new THREE.Vector3(-1, 0, 0);
function finger(x, scale, r, curl) {
  const out = [], p = new THREE.Vector3(x, 0, 0.037), d = UP.clone();
  out.push(tint(new THREE.SphereGeometry(r * 1.08, 10, 6).translate(p.x, p.y, p.z), SKIN_D)); // nó do dedo
  [[0.05, 1.5], [0.044, 1.3], [0.038, 1.15]].forEach(([len, ang], i) => {
    d.applyAxisAngle(CURL_AXIS, ang * curl / 2);
    const q = p.clone().addScaledVector(d, len * scale);
    out.push(...bone(p, q, r * (1 - i * 0.08), r * (0.92 - i * 0.08)));
    d.applyAxisAngle(CURL_AXIS, ang * curl / 2); p.copy(q);
  });
  return out;
}
function handGeometry(curl) {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const parts = [tint(new THREE.SphereGeometry(1, 16, 12).scale(0.046, 0.056, 0.021).translate(0, -0.052, 0.025), SKIN)]; // dorso + palma
  [[-0.03, 0.95, 0.0115], [-0.01, 1, 0.0112], [0.01, 0.96, 0.0105], [0.029, 0.8, 0.0092]].forEach(([x, sc, r]) => parts.push(...finger(x, sc, r, curl)));
  const B = V3(-0.04, -0.078, 0.014); // polegar: fecha por cima dos dedos no punho, solto na mão aberta
  const M = curl > 0.5 ? V3(-0.054, -0.036, -0.016) : V3(-0.066, -0.048, 0.006);
  const T = curl > 0.5 ? V3(-0.03, -0.008, -0.044) : V3(-0.086, -0.014, 0.0);
  parts.push(tint(new THREE.SphereGeometry(0.019, 10, 6).translate(B.x, B.y, B.z), SKIN), ...bone(B, M, 0.016, 0.0135), ...bone(M, T, 0.0135, 0.011));
  // gira a mão do referencial canônico para o do braço
  const qi = new THREE.Quaternion().setFromEuler(ARM_ROT).invert();
  const ax = UP.clone().applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0.35))).applyQuaternion(qi); // cabo do machado
  const xA = ax.clone().negate(), yA = new THREE.Vector3(0, 1, 0).addScaledVector(ax, -ax.y).normalize(); // pulso no lado do antebraço (-y)
  const H = new THREE.Matrix4().makeBasis(xA, yA, new THREE.Vector3().crossVectors(xA, yA));
  const hand = mergeGeometries(parts).applyMatrix4(H);
  const W0 = V3(0, -0.1, 0.022).applyMatrix4(H);
  return merge(hand,
    ...bone(W0, V3(0, -0.44, -0.005), 0.031, 0.045),                         // antebraço
    ...bone(V3(0, -0.4, -0.005), V3(0, -0.6, -0.01), 0.058, 0.062, SLEEVE),    // manga dobrada
    tint(new THREE.CylinderGeometry(0.066, 0.066, 0.035, 14).translate(0, -0.405, -0.005), 0x6f5c44));
}
const armFist = new THREE.Mesh(toCreasedNormals(handGeometry(1), 0.9), armMat);
const armOpen = new THREE.Mesh(toCreasedNormals(handGeometry(0.18), 0.9), armMat);
const arm = new THREE.Group(); arm.add(armFist, armOpen); armOpen.visible = false;
arm.position.copy(ARM_POS); arm.rotation.copy(ARM_ROT);
hand.add(arm);
let fpFromModel = false; // braço em 1ª pessoa = malha do próprio personagem (quando o modelo do Meshy carrega)
function recolorArms(look) {
  if (fpFromModel) return;
  SKIN = look.skin; SKIN_D = new THREE.Color(look.skin).multiplyScalar(0.88).getHex(); SLEEVE = look.shirt;
  for (const [m, c] of [[armFist, 1], [armOpen, 0.18]]) { m.geometry.dispose(); m.geometry = toCreasedNormals(handGeometry(c), 0.9); }
  if (typeof armLMesh !== 'undefined') armLMesh.geometry = armOpen.geometry;
}
const handBase = hand.position.clone();
const armL = new THREE.Group(); armL.scale.set(-0.8, 0.8, 0.8); camera.add(armL); armL.visible = false; // braço esquerdo = espelho do direito (só nadando)
const armLMesh = new THREE.Mesh(armOpen.geometry, armMat); armLMesh.position.copy(ARM_POS); armLMesh.rotation.copy(ARM_ROT); armL.add(armLMesh);
const anim = { reach: 1, eat: 1, rx: 0, ry: 0 }; // 0..1: animações curtas da mão; rx/ry: para onde a mão estica
// golpe com preparação: puxa para trás, acerta rápido, volta
function swingCurve(k) {
  if (k < 0.3) return 0.45 * Math.sin(k / 0.3 * Math.PI / 2);
  if (k < 0.5) return 0.45 - 1.6 * ((k - 0.3) / 0.2);
  return -1.15 * (1 - (k - 0.5) / 0.5) ** 2;
}
// item coletado: salta do lugar, faz um arco até a mão (que estica, abre e fecha) e some no punho
const flyers = [];
const _hp = new THREE.Vector3(), _ctl = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
function startReach(from) {
  camera.updateMatrixWorld(); _a.copy(from); camera.worldToLocal(_a);
  anim.rx = clamp(_a.x / Math.max(0.5, -_a.z), -0.6, 0.6); anim.ry = clamp(_a.y / Math.max(0.5, -_a.z), -0.6, 0.4); anim.reach = 0;
}
function flyToHand(geo, mat, from, scale = 1) {
  const m = new THREE.Mesh(geo, mat); m.position.copy(from); m.scale.setScalar(scale); scene.add(m);
  flyers.push({ m, from: from.clone(), s0: scale, t: 0 }); startReach(from);
}
function flyObjToHand(obj) { if (!obj.parent) scene.add(obj); flyers.push({ m: obj, from: obj.position.clone(), s0: obj.scale.x, t: 0 }); startReach(obj.position); }
const FLY_T = 0.5;
function updateFlyers(dt) {
  camera.localToWorld(_hp.set(0.22, -0.2, -0.5));
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i]; f.t += dt;
    const k = Math.min(1, f.t / FLY_T);
    // 0–25 %: pulo com leve aumento ("pop"); depois curva de Bézier até a mão, encolhendo
    const pop = Math.min(1, k / 0.25), lift = Math.sin(pop * Math.PI / 2) * 0.35;
    _a.copy(f.from); _a.y += lift;
    if (k < 0.25) { f.m.position.copy(_a); f.m.scale.setScalar(f.s0 * (1 + 0.18 * Math.sin(pop * Math.PI))); }
    else {
      const u = (k - 0.25) / 0.75, e = u * u * (3 - 2 * u);
      _ctl.lerpVectors(_a, _hp, 0.5); _ctl.y += 0.5;
      _b.lerpVectors(_a, _ctl, e); _ctl.lerp(_hp, e); f.m.position.lerpVectors(_b, _ctl, e);
      f.m.scale.setScalar(f.s0 * (1 - 0.9 * e * e));
    }
    f.m.rotation.y += dt * 7; f.m.rotation.x += dt * 3;
    if (k >= 1) { scene.remove(f.m); flyers.splice(i, 1); tone(880, 0.05, 'sine', 0.08, 1320); tone(1320, 0.06, 'sine', 0.05, null, 0.05); anim.grab = 0; }
  }
}
const fp = { phase: 0, run: 0, sx: 0, sy: 0, yaw: 0, pitch: 0, air: false, land: 0 }; // balanço da mão: passada, corrida, inércia do olhar, pouso
const SWING_KIND = it => !it || !it.tool ? 'punch' : it.tool === 'spear' ? 'stab' : it.tool === 'paddle' ? 'row' : it.tool === 'hoe' ? 'hoe' : 'chop';
function swingPose(kind, k) { // golpe por ferramenta: soco reto, estocada da lança, enxadada de cima, machadada na diagonal
  const sm = x => x * x * (3 - 2 * x), back = k < 0.25 ? sm(k / 0.25) : 0, hit = k < 0.25 ? 0 : k < 0.42 ? sm((k - 0.25) / 0.17) : 1 - sm((k - 0.42) / 0.58);
  if (kind === 'punch') { hand.position.z += 0.06 * back - 0.34 * hit; hand.position.x -= 0.14 * hit; hand.position.y += 0.05 * hit; hand.rotation.x += 0.15 * back - 0.25 * hit; hand.rotation.z += 0.3 * hit; }
  else if (kind === 'stab') { hand.position.z += 0.12 * back - 0.42 * hit; hand.position.x -= 0.06 * hit; hand.rotation.x += 0.1 * back - 0.15 * hit; }
  else if (kind === 'row') { hand.rotation.y += 0.6 * back - 0.9 * hit; hand.position.y -= 0.08 * hit; }
  else { const big = kind === 'hoe' ? 1.25 : 1; hand.rotation.x = swingCurve(k) * big; hand.rotation.z += 0.28 * hit; hand.position.z -= 0.08 * hit; hand.position.y += 0.06 * back - 0.05 * hit; }
}
function updateHand(dt, it, bob) {
  swingT = Math.min(1, swingT + dt * 3.2);
  anim.reach = Math.min(1, anim.reach + dt * 2.4); anim.eat = Math.min(1, anim.eat + dt * 1.6); anim.grab = Math.min(1, (anim.grab ?? 1) + dt * 4); anim.swap = Math.min(1, (anim.swap ?? 1) + dt * 3.5);
  // estica até o item (ida rápida, volta suave) e dá um "soquinho" quando o item chega
  const kr = anim.reach, r = kr < 0.35 ? Math.sin(kr / 0.35 * Math.PI / 2) : (1 - (kr - 0.35) / 0.65) ** 2, e = Math.sin(anim.eat * Math.PI), g = Math.sin(anim.grab * Math.PI) * 0.03;
  hand.position.set(handBase.x + r * (anim.rx * 0.35 - 0.12) - e * 0.22, handBase.y + r * (anim.ry * 0.3 + 0.02) + e * 0.2 + bob * 0.6 - g, handBase.z - r * 0.28 + e * 0.12 + g);
  hand.rotation.set(bob * 2 + r * 0.35 - e * 0.6 + g * 3, e * 0.5 + r * 0.3, 0);
  // sem ferramenta: mão aberta, que fecha enquanto pega algo
  armOpen.visible = !it?.tool && !(kr > 0.25 && kr < 0.9) && !heldFishKey && !heldObjKey && swingT >= 1; armFist.visible = !armOpen.visible;
  if (it?.tool === 'rod') hand.rotation.x = fishing.state === 'charging' ? fishing.power * 0.6 : fishing.state === 'reeling' ? -0.15 + Math.sin(performance.now() / 60) * 0.03 * fishing.tension : 0;
  // sem ferramenta: punho mais baixo e para o lado
  if (!it?.tool) { if (fpFromModel) { hand.position.y -= 0.02; hand.position.x -= 0.02; hand.rotation.z = -0.6; hand.rotation.x -= 0.15; } else { hand.position.y -= 0.05; hand.position.x += 0.06; hand.rotation.z = -0.35; } } // mão vazia: relaxada (o braço do modelo é mais comprido que o provisório)
  const sw = 1 - anim.swap; hand.position.y -= sw * sw * 0.45; hand.rotation.x -= sw * sw * 0.6; // troca de item: abaixa e volta
  // passada: a mão balança no ritmo dos passos (mais forte correndo); correndo o punho baixa e inclina para frente
  const spd = swim.on || !P.ground ? 0 : clamp(pSpeed / 7.5, 0, 1);
  fp.phase += dt * (1.5 + pSpeed * 1.35);
  fp.run += ((P.ground && !swim.on && pSpeed > 5.8 && swingT >= 1 ? 1 : 0) - fp.run) * Math.min(1, dt * 6);
  const A = 0.008 + 0.03 * spd;
  hand.position.x += Math.sin(fp.phase) * A; hand.position.y += (0.5 - Math.abs(Math.cos(fp.phase))) * A * 1.4; hand.rotation.z += Math.sin(fp.phase) * A * 2.5;
  hand.position.y -= fp.run * 0.06; hand.position.x += fp.run * 0.03; hand.rotation.x += fp.run * (0.4 + Math.sin(fp.phase * 2) * 0.12); hand.rotation.z -= fp.run * 0.2;
  // inércia do olhar: a mão atrasa um pouco quando você vira a câmera
  const dyaw = Math.atan2(Math.sin(P.yaw - fp.yaw), Math.cos(P.yaw - fp.yaw)), dpitch = P.pitch - fp.pitch; fp.yaw = P.yaw; fp.pitch = P.pitch;
  fp.sx += (clamp(dyaw * 3, -0.08, 0.08) - fp.sx) * Math.min(1, dt * 9); fp.sy += (clamp(dpitch * 3, -0.06, 0.06) - fp.sy) * Math.min(1, dt * 9);
  hand.position.x += fp.sx; hand.position.y -= fp.sy; hand.rotation.y += fp.sx * 2;
  // pouso de pulo: a mão afunda e volta
  if (fp.air && P.ground) fp.land = 1; fp.air = !P.ground; fp.land = Math.max(0, fp.land - dt * 4);
  hand.position.y -= Math.sin(fp.land * Math.PI) * 0.06;
  if (swingT < 1) swingPose(SWING_KIND(it), swingT);
  // nadando: os dois braços dão braçadas de peito (abre, puxa para trás, junta e estica para frente)
  armL.visible = swim.on && !rest.on && hand.visible;
  if (swim.on) {
    const moving = pSpeed > 0.5, k = moving ? (fp.swimT = (fp.swimT ?? 0) + dt * (2.2 + pSpeed * 0.5)) : performance.now() / 600;
    const c = Math.cos(k), s = Math.sin(k), out = moving ? Math.max(0, s) : 0.4 + s * 0.15, fwd = moving ? (c + 1) / 2 : 0.4;
    hand.position.set(handBase.x - 0.1 + out * 0.22, handBase.y + 0.02 + c * 0.04, handBase.z - 0.14 - fwd * 0.24); hand.rotation.set(-0.3 - fwd * 0.4, 0, -0.5 - out * 0.6);
    armL.position.set(-hand.position.x, hand.position.y, hand.position.z); armL.rotation.set(hand.rotation.x, -hand.rotation.y, -hand.rotation.z);
  }
}

// ============ pesca (visual) ============
const bobber = new THREE.Mesh(merge(part(new THREE.SphereGeometry(0.11, 8, 4, 0, 6.283, 0, Math.PI / 2), 0xd8382c), part(new THREE.SphereGeometry(0.11, 8, 4, 0, 6.283, Math.PI / 2, Math.PI / 2), 0xf2f2f2)), mat);
bobber.visible = false; scene.add(bobber);
const LINE_N = 14;
const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINE_N * 3), 3));
const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xf0f0f0, transparent: true, opacity: 0.75 }));
line.frustumCulled = false; line.visible = false; scene.add(line);
const castMarker = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.65, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8fd14f, transparent: true, opacity: 0.8, depthWrite: false }));
castMarker.visible = false; scene.add(castMarker);
const castFrom = new THREE.Vector3(), tipPos = new THREE.Vector3();

// ============ áudio (WebAudio sintetizado; sem assets) ============
let ac = null, master = null, noiseBuf = null;
function audio() {
  if (!ac) { ac = new AudioContext(); master = ac.createGain(); master.gain.value = settings.volume; master.connect(ac.destination); AMB = createAmbience(ac, master); }
  if (ac.state === 'suspended') ac.resume();
}
function tone(f, d, type = 'sine', g = 0.2, f2 = null, delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), gn = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(gn).connect(master); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, f, q = 1, g = 0.3, delay = 0) {
  if (!ac) return;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = noiseBuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime + delay, src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain();
  src.buffer = noiseBuf; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
  gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + d);
  src.connect(bp).connect(gn).connect(master); src.start(t, Math.random() * 0.4, d + 0.05);
}
const SFX = {
  chop: () => { noise(0.14, 420, 1.5, 0.6); tone(110, 0.1, 'triangle', 0.25, 70); },
  stone: () => { noise(0.09, 2200, 3, 0.45); tone(700, 0.06, 'square', 0.05, 400); },
  pick: () => tone(520, 0.09, 'sine', 0.16, 880),
  fell: () => { noise(0.6, 180, 0.8, 0.5); tone(80, 0.5, 'triangle', 0.25, 40); },
  splash: () => noise(0.4, 1100, 0.6, 0.35),
  bite: () => { tone(1250, 0.1, 'sine', 0.25); tone(1560, 0.12, 'sine', 0.25, null, 0.13); },
  catch: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.18, null, i * 0.09)),
  snap: () => { noise(0.06, 3500, 1, 0.5); tone(300, 0.2, 'sawtooth', 0.08, 120); },
  craft: () => { tone(392, 0.08, 'triangle', 0.18); tone(587, 0.12, 'triangle', 0.18, null, 0.08); },
  eat: () => { noise(0.08, 600, 2, 0.3); noise(0.08, 700, 2, 0.3, 0.12); },
  drink: () => { tone(300, 0.12, 'sine', 0.2, 520); tone(340, 0.12, 'sine', 0.2, 560, 0.15); },
  bad: () => tone(180, 0.15, 'square', 0.06),
  hurt: () => { noise(0.12, 300, 1, 0.5); tone(160, 0.18, 'sawtooth', 0.12, 90); },
  growl: () => { noise(0.7, 160, 0.7, 0.35); tone(90, 0.6, 'sawtooth', 0.08, 70); },
  howl: () => { tone(330, 1.3, 'sine', 0.12, 560); tone(560, 1.1, 'sine', 0.1, 300, 1.25); tone(300, 1.4, 'sine', 0.06, 470, 0.5); },
};
let ambT = 2, AMB = null, ambEnvT = 0;
function ambient(dt, isDay) {
  if (AMB && (ambEnvT -= dt) <= 0) { ambEnvT = 0.25; AMB.update(0.25, ambientEnv(isDay)); } // camadas por bioma
  if (!ac || (ambT -= dt) > 0) return;
  ambT = 2.5 + Math.random() * 4;
  if (inCave) { // gotas pingando e um ronco grave de vez em quando
    ambT = 0.8 + Math.random() * 2.2;
    const f = 1400 + Math.random() * 900; tone(f, 0.06, 'sine', 0.05, f * 0.55);
    if (Math.random() < 0.15) noise(2.5, 90, 0.5, 0.05);
    return;
  }
}
// onde o jogador está, em números de 0 a 1, para misturar as camadas do ambiente
function ambientEnv(isDay) {
  const near = (x, z, r0, r1) => 1 - smooth(r0, r1, Math.hypot(P.x - x, P.z - z));
  const t = W.coastDist(P.x, P.z);
  return {
    coast: inCave ? 0 : 1 - smooth(5, 70, Math.abs(t)), alt: smooth(20, 60, P.y), forest: smooth(0.42, 0.55, W.fbm(P.x / 48 + 11, P.z / 48 - 4)) * (t > 10 ? 1 : 0),
    lake: near(LAKE.x, LAKE.z, LAKE.r, LAKE.r + 40), falls: inCave ? 0 : Math.max(near(W.WATERFALL.x, W.WATERFALL.z, 6, 55), (r => r.s < W.RIVER_END ? 0.5 * (1 - smooth(4, 28, r.d)) : 0)(W.riverInfo(P.x, P.z))), // + murmúrio do rio
    night: !isDay, rain: inCave ? 0 : WX.state.rain, under: swim.under, cave: inCave, birds: 1 - smooth(10, 50, Math.abs(t)),
  };
}

// ============ estado de jogo ============
const P = { x: W.SPAWN.x, z: W.SPAWN.z, y: heightAt(W.SPAWN.x, W.SPAWN.z), vy: 0, yaw: Math.PI, pitch: -0.05, ground: true };
let stats = L.newStats();
const inv = new L.Inventory();
let sel = 0, clock = 7; // horas totais de jogo; começa às 07:00 do dia 1
const flags = new Set(), discovered = new Set();
const known = new Set(); // itens que você já teve: cada um revela as receitas que o usam
const buffs = {};        // efeitos de comida ativos: id -> segundos restantes
function discoverItems() { // itens novos na mochila revelam receitas
  for (const sl of inv.slots) {
    if (!sl || known.has(sl.id)) continue;
    const rev = L.revealedBy(sl.id, known); known.add(sl.id);
    if (rev.length) { toast(`📜 Nova${rev.length > 1 ? 's receitas' : ' receita'}: ${rev.map(r => ITEMS[r.id].name).join(', ')}`, 'gain'); invDirty = true; }
  }
}
let buffHTML = '';
function renderBuffs() { // chips dos efeitos ativos ao lado da vida/fome/sede
  const h = Object.entries(buffs).map(([k, t]) => `<span title="${L.BUFFS[k].name}: ${L.BUFFS[k].desc}">${L.BUFFS[k].icon} ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}</span>`).join('');
  if (h !== buffHTML) { buffHTML = h; $('#buffs').innerHTML = h; }
}
let objIndex = 0;
const prog = L.newProgress();
let skills = L.newSkills();
const swim = { on: false, under: false, o2: 15, max: 15, dist: 0, surf: SEA };
const EYE = new THREE.Vector3();
let hudHint = ''; // dica extra na linha de ajuda (ex.: materiais do Farol)
const drops = [], fallers = [], jumpers = [];
let inCave = false;
const outside = { x: 0, z: 0, yaw: 0 };
// jangada (uma só nesta fase); destroços e gancho ficam em seafaring.js
let raft = null, raftPaddle = null, raftSailDist = 0, raftAim = null, chestOpen = null;
const SEAF = createSeafaring(scene);
const CURRENT = { x: 0.3, z: 0.12 }; // correnteza leve para leste
const onRaftAt = (x, z) => !inCave && !!raft && !!RF.tileAt(raft, x, z, 0.15);
const groundAt = (x, z) => inCave ? W.caveFloor(x, z) : onRaftAt(x, z) ? Math.max(heightAt(x, z), SEAF.deckY) : onDock(x, z) ? Math.max(heightAt(x, z), DOCK.y) : Math.max(heightAt(x, z), L.floorTop(structs, x, z) ?? -1e9, W.fallsRoof(x, z, P.y) ?? -1e9); // pisos da base e o teto da gruta contam como chão
const waterHere = (x, z) => inCave ? W.caveWater(x, z) : waterAt(x, z);
const fishing = new L.Fishing();
let fishLog = {}; // diário de peixes: { id: { n, best } }
function logFish(id, kg) {
  const r = L.recordCatch(fishLog, id, kg);
  if (Object.keys(fishLog).length >= 6) flags.add('species_6');
  if (invTab === 'fish') invDirty = true;
  return r;
}
const LANDMARKS = W.landmarks();
const EXP_N = 64, explored = new Uint8Array(EXP_N * EXP_N);
const catches = []; // locais de captura para o mapa
let invDirty = true, shake = 0;
const harvest = { node: null, t: 0 }, cook = { t: 0 };

// ============ entrada (mapa de ações) ============
const keys = new Set();
let lmb = false, locked = false, openPanel = null;
let sprintLatch = false; // acessibilidade: correr por alternância
const down = a => (a === 'sprint' && settings.sprintToggle ? sprintLatch : keys.has(BIND[a]));
let freeMouse = false, mouseAvg = 20; // navegador recusou travar o mouse (prévia embutida, Esc recente...): joga com o mouse solto
const running = () => locked || ((freeMouse || DEBUG) && !openPanel);

let rebinding = null; // ação esperando a nova tecla
addEventListener('keydown', e => {
  if (!rebinding) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.code !== 'Escape') {
    const other = Object.keys(BIND).find(k => k !== rebinding && BIND[k] === e.code);
    if (other) BIND[other] = BIND[rebinding]; // tecla já usada: troca as duas
    BIND[rebinding] = e.code; settings.binds = { ...BIND }; saveSettings();
  }
  rebinding = null; renderKeys();
}, true);
function renderKeys() {
  $('#keyList').innerHTML = Object.entries(BIND_LABEL).map(([k, label]) => `<div><button class="kb ${rebinding === k ? 'wait' : ''}" data-rebind="${k}">${rebinding === k ? 'Pressione…' : keyName(BIND[k])}</button><span>${label}</span></div>`).join('');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rebind]'); if (b) { rebinding = b.dataset.rebind; renderKeys(); }
  if (e.target.closest('#keyReset')) { Object.assign(BIND, BIND_DEFAULT); delete settings.binds; saveSettings(); renderKeys(); }
});
addEventListener('keydown', e => { if (e.code === BIND.sprint && settings.sprintToggle && !e.repeat) sprintLatch = !sprintLatch; });
addEventListener('keydown', e => {
  audio();
  if (['Tab', 'F5', 'F9', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === BIND.inventory) return togglePanel('inv');
  if (e.code === BIND.map) return togglePanel('map');
  if (e.code === BIND.journal) return togglePanel('journal');
  if (e.code === BIND.skills) return togglePanel('inv', 'skills');
  if (e.code === 'Escape' && openPanel) return togglePanel(openPanel);
  if (e.code === 'Escape' && freeMouse) { freeMouse = false; keys.clear(); lmb = false; return showPause(true); } // mouse livre: Esc pausa
  if (e.code === BIND.save) return save();
  if (e.code === BIND.load) return load();
  if (!running()) return;
  keys.add(e.code);
  if (/^Digit[1-6]$/.test(e.code)) selectSlot(+e.code[5] - 1);
  if (e.code === BIND.interact) interactPress();
  if (e.code === BIND.rotate && target?.kind === 'struct' && target.s.type === 'doorway' && !ghost.visible) return repairPiece(target.s);
  if (e.code === BIND.rotate) { if (target?.kind === 'raft' && target.part.type === 'sail') { raft.sail.angle = P.yaw; toast('Vela apontada para onde você olha ⛵'); } else ghostRot += Math.PI / 4; }
  if (e.code === BIND.dismantle) dismantle();
  if (e.code === BIND.view) { settings.view = settings.view === 'third' ? 'first' : 'third'; saveSettings(); $('#sView').value = settings.view; }
});
addEventListener('keyup', e => keys.delete(e.code));
canvas.addEventListener('mousedown', e => {
  audio();
  if (!running()) return;
  if (e.button === 0) { lmb = true; lmbPress(); }
  if (e.button === 2) { cancelFishing('Linha recolhida'); if (SEAF.hook.state !== 'idle') SEAF.hook.cancel(); }
});
addEventListener('mouseup', e => { if (e.button === 0) { lmb = false; lmbRelease(); } });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => {
  if (!locked && !(freeMouse && !openPanel && (e.buttons & 2))) return; // mouse livre: olha segurando o botão direito
  // Chrome/Windows com pointer lock às vezes manda UM evento com salto absurdo (centenas/milhares de px, até no sentido
  // contrário) num movimento rápido: a câmera "trava e vira". Descarta o evento fora da curva da média recente.
  const m = Math.abs(e.movementX) + Math.abs(e.movementY);
  if (m > 200 && m > mouseAvg * 8) return;
  mouseAvg += (m - mouseAvg) * 0.2;
  P.yaw -= e.movementX * settings.sens;
  P.pitch = clamp(P.pitch - e.movementY * settings.sens, -1.5, 1.5);
});
addEventListener('wheel', e => { if (running()) selectSlot((sel + (e.deltaY > 0 ? 1 : HOTBAR - 1)) % HOTBAR); }, { passive: true });

// travar o mouse pode falhar (prévia embutida sem permissão, ou clique logo depois do Esc: o Chrome recusa por ~1 s).
// Antes o erro era engolido e o jogador ficava preso no menu: agora tenta de novo e, se falhar, entra com o mouse livre.
let lockTry = 0, lockFailAt = 0;
function lock() {
  // entrada bruta (sem aceleração do sistema): é o caminho em que o Chrome não gera os saltos de movimento
  const plain = () => { try { const r = canvas.requestPointerLock(); r?.catch?.(lockFailed); } catch { lockFailed(); } };
  try {
    const r = canvas.requestPointerLock({ unadjustedMovement: true });
    if (r?.catch) r.catch(e => e?.name === 'NotSupportedError' ? plain() : lockFailed()); // navegador/SO sem suporte: modo normal
  } catch { plain(); }
}
function lockFailed() {
  if (locked || performance.now() - lockFailAt < 300) return; // promessa + evento: o mesmo erro chega duas vezes
  lockFailAt = performance.now();
  if (lockTry++ === 0) return setTimeout(lock, 1100);
  freeMouse = true; showPause(false);
  toast('Mouse livre: segure o botão direito e arraste para olhar · Esc pausa', 'gain');
}
document.addEventListener('pointerlockerror', lockFailed);
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (locked) { lockTry = 0; freeMouse = false; }
  if (!locked) { keys.clear(); lmb = false; harvest.node = null; cancelFishing(); if (!openPanel) showPause(true); }
  else showPause(false);
});
function showPause(on) {
  $('#pause').hidden = !on;
  if (!on) return;
  let saved = null; try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* sem save */ }
  $('#bLoad').disabled = !saved;
  $('#pmLoadInfo').textContent = saved ? `Dia ${Math.floor(saved.clock / 24) + 1} · nível ${saved.prog?.level ?? 1} · F9` : 'Nenhum jogo salvo';
  const h = clock % 24, o = OBJECTIVES[objIndex], bar = (k, v, c) => `<div class="pm-vital"><span>${k}</span><div><i style="width:${Math.round(v)}%;background:${c}"></i></div><b>${Math.round(v)}</b></div>`;
  const bottles = [...flags].filter(f => f.startsWith('bottle:')).length;
  $('#pmTime').textContent = `Dia ${day()} · ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 6) * 10).padStart(2, '0')}`;
  $('#pmWhere').textContent = inCave ? 'Caverna da Serra do Norte' : (LANDMARKS.filter(l => discovered.has(l.id)).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]?.name ?? 'Ilha desconhecida');
  $('#pmCard').innerHTML = `
    <div class="pm-sec"><small>Capítulo ${L.chapterOf(objIndex) + 1} · ${L.CHAPTERS[L.chapterOf(objIndex)].name}</small><b>${o ? o.text : 'Ilha explorada! Continue sobrevivendo.'}</b>
      <div class="pm-obj"><i style="width:${Math.round(objIndex / OBJECTIVES.length * 100)}%"></i></div><em>${objIndex} de ${OBJECTIVES.length} concluídos</em></div>
    <div class="pm-sec"><small>Sobrevivência</small>${bar('Vida', stats.hp, 'var(--hp)')}${bar('Fome', stats.food, 'var(--food)')}${bar('Sede', stats.water, 'var(--water)')}</div>
    <div class="pm-stats"><div><b>${prog.level}</b><small>Nível</small></div><div><b>${discovered.size}/${LANDMARKS.length}</b><small>Lugares</small></div><div><b>${bottles}/${L.MESSAGES.length}</b><small>Mensagens</small></div></div>
    <div class="pm-sec"><small>Habilidades</small><div class="pm-skills">${Object.entries(L.SKILLS).map(([k, d]) => `<span title="${d.name}" style="--c:${d.color}">${d.icon}<b>${skills[k].lv}</b><em>${d.name}</em></span>`).join('')}</div></div>`;
  requestAnimationFrame(() => $('#bPlay').focus({ preventScroll: true }));
}
// navegação por teclado no menu (setas + Enter, como em console)
$('#pause').addEventListener('keydown', e => {
  if (!['ArrowUp', 'ArrowDown'].includes(e.code)) return;
  const items = [...document.querySelectorAll('#pause .pm-item:not(:disabled)')], i = items.indexOf(document.activeElement);
  items[(i + (e.code === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); e.preventDefault();
});
function togglePanel(name, tab) {
  const el = $('#' + (name === 'inv' ? 'inv' : name));
  if (name === 'inv' && openPanel === 'inv' && tab && tab !== invTab) { invTab = tab; renderInventory(); return; }
  $('#tip').hidden = true;
  if (openPanel === name) {
    el.hidden = true; openPanel = null; document.body.classList.remove('ui');
    if (!DEBUG && !freeMouse) { showPause(true); lock(); }
    return;
  }
  if (openPanel) $('#' + openPanel).hidden = true;
  cancelFishing(); harvest.node = null;
  openPanel = name; el.hidden = false; $('#pause').hidden = true; document.body.classList.add('ui');
  if (name === 'inv') { invTab = tab || 'craft'; if (invTab !== 'chest') chestOpen = null; $('[data-itab="chest"]').hidden = invTab !== 'chest'; renderInventory(); }
  if (name === 'map') drawMap();
  if (name === 'journal') renderJournal();
  if (locked) document.exitPointerLock();
}
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => togglePanel(openPanel)));
$('#bPlay').onclick = () => { audio(); lockTry = 0; lock(); };
$('#bSave').onclick = () => save();
$('#bLoad').onclick = () => { load(); };
$('#bNew').onclick = () => $('#pmConfirm').showModal();
$('#pmConfirm').addEventListener('close', () => { if ($('#pmConfirm').returnValue === 'yes') location.reload(); });
// ---- configurações (menu de pausa) ----
function openTab(name) {
  $('#pmRight').hidden = false;
  document.querySelectorAll('.pm-page').forEach(p => { p.hidden = p.dataset.page !== name; });
  document.querySelectorAll('.pm-tabs button[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('.pm-item[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === (['gfx', 'audio', 'game'].includes(name) ? 'gfx' : name))); // Configurações cobre gráficos/áudio/jogo
}
document.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => openTab(b.dataset.tab); });
$('#pmClose').onclick = () => { $('#pmRight').hidden = true; document.querySelectorAll('.pm-item').forEach(b => b.classList.remove('active')); };
function applySettings() {
  if (master) master.gain.value = settings.volume;
  camera.fov = settings.fov; camera.updateProjectionMatrix();
  sun.castShadow = settings.shadows && !inCave;
  grass.visible = settings.grass && !inCave;
  $('#fps').hidden = !settings.showFps;
  document.documentElement.style.setProperty('--ui', settings.uiScale ?? 1); document.body.classList.toggle('hc', !!settings.contrast);
  $('#sUiV').textContent = `${Math.round((settings.uiScale ?? 1) * 100)}%`;
  if (settings.quality === 'auto') { RS.min = 0.5; RS.max = Math.min(devicePixelRatio, 1.5); }
  else { RS.min = RS.max = RS.scale = +settings.quality; renderer.setPixelRatio(RS.scale); resize(); }
  $('#sFovV').textContent = `${settings.fov}°`; $('#sVolV').textContent = `${Math.round(settings.volume * 100)}%`; $('#sSensV').textContent = (settings.sens * 1000).toFixed(1);
}
const bindSetting = (id, key, read = e => e.target.value, prop = 'value') => {
  const el = $(id); el[prop] = settings[key];
  el.addEventListener(prop === 'checked' ? 'change' : 'input', e => { settings[key] = read(e); saveSettings(); applySettings(); });
};
bindSetting('#sQuality', 'quality');
bindSetting('#sShadows', 'shadows', e => e.target.checked, 'checked');
bindSetting('#sGrass', 'grass', e => e.target.checked, 'checked');
bindSetting('#sFov', 'fov', e => +e.target.value);
bindSetting('#sFps', 'showFps', e => e.target.checked, 'checked');
bindSetting('#sVol', 'volume', e => +e.target.value);
bindSetting('#sSens', 'sens', e => +e.target.value);
bindSetting('#sShake', 'shake', e => e.target.checked, 'checked');
bindSetting('#sView', 'view');
bindSetting('#sUi', 'uiScale', e => +e.target.value);
bindSetting('#sContrast', 'contrast', e => e.target.checked, 'checked');
bindSetting('#sSprintToggle', 'sprintToggle', e => { sprintLatch = false; return e.target.checked; }, 'checked');
renderKeys();

function selectSlot(i) { if (i === sel) return; sel = i; anim.swap = 0; harvest.node = null; invDirty = true; if (fishing.active && heldItem()?.tool !== 'rod') cancelFishing('Linha recolhida'); if (SEAF.hook.state !== 'idle' && heldItem()?.tool !== 'hook') SEAF.hook.cancel(); }
const heldSlot = () => inv.slots[sel];
const heldItem = () => heldSlot() && ITEMS[heldSlot().id];

// ============ feedback ============
function toast(text, cls = '') {
  const box = $('#toasts');
  while (box.children.length > 4) box.lastChild.remove();
  const d = document.createElement('div'); d.className = 'toast ' + cls; d.textContent = text;
  box.prepend(d); setTimeout(() => d.remove(), 2600);
}
let lastBad = '', lastBadT = 0;
function bad(msg) { const now = performance.now(); if (msg === lastBad && now - lastBadT < 1500) return; lastBad = msg; lastBadT = now; toast(msg, 'bad'); SFX.bad(); }
const addShake = a => { if (settings.shake) shake = Math.min(1, shake + a); };
function gainToasts(g) { for (const [id, q] of Object.entries(g)) feedAdd(id, q); }

// ============ interação ============
const fwd = new THREE.Vector3();
function findTarget() {
  camera.getWorldDirection(fwd);
  const ex = EYE.x, ey = EYE.y, ez = EYE.z; // olhos do personagem (em 3ª pessoa a câmera fica atrás)
  let best = null, bestDot = 0.9;
  // entrada / saída da caverna
  const portal = inCave ? { x: W.CAVE_EXIT.x, z: W.CAVE_EXIT.z, y: W.caveFloor(W.CAVE_EXIT.x, W.CAVE_EXIT.z) + 1.5, r: 4.5 } : { x: W.CAVE.mouth.x, z: W.CAVE.mouth.z, y: heightAt(W.CAVE.mouth.x, W.CAVE.mouth.z) + 2, r: 8 };
  {
    const dx = portal.x - ex, dz = portal.z - ez, dy = portal.y - ey, len = Math.hypot(dx, dy, dz);
    if (Math.hypot(dx, dz) < portal.r && (dx * fwd.x + dy * fwd.y + dz * fwd.z) / len > 0.7) return { kind: 'portal' };
  }
  for (const n of nodes) {
    if (n.dep != null || n.gone) continue;
    const dx = n.x - ex, dz = n.z - ez;
    if (dx * dx + dz * dz > REACH * REACH) continue;
    const dy = n.y + FOCUS[n.type] * n.s - ey, len = Math.hypot(dx, dy, dz);
    const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / len;
    if (dot > bestDot) { bestDot = dot; best = { kind: 'node', node: n }; }
  }
  for (const s of structs) {
    const dx = s.x - ex, dz = s.z - ez;
    if (dx * dx + dz * dz > (REACH + 0.6) ** 2) continue;
    const dy = (s.type === 'fish_trap' ? SEA : s.obj.position.y + ({ shelter: 1, hammock: 0.7, lighthouse: 1.2, floor: 0, wall: 1.2, wall_stone: 1.2, doorway: 1.2, spikes: 0.6, torch: 0.4 }[s.type] ?? 0.4)) - ey, len = Math.hypot(dx, dy, dz);
    const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / len;
    if (dot > bestDot - 0.05) { bestDot = dot; best = { kind: 'struct', s }; }
  }
  for (const d of drops) {
    const dx = d.x - ex, dz = d.z - ez;
    if (dx * dx + dz * dz > REACH * REACH) continue;
    const dy = d.obj.position.y + 0.1 - ey, len = Math.hypot(dx, dy, dz);
    const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / len;
    if (dot > bestDot - 0.03) { bestDot = dot; best = { kind: 'drop', d }; }
  }
  if (raft && !inCave) for (const p of raft.parts) {
    const w = SEAF.partWorld(raft, p), dx = w.x - ex, dz = w.z - ez;
    if (dx * dx + dz * dz > (REACH + 0.5) ** 2) continue;
    const dy = w.y - ey, len = Math.hypot(dx, dy, dz), dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / len;
    if (dot > bestDot - 0.05) { bestDot = dot; best = { kind: 'raft', part: p }; }
  }
  if (!inCave) for (const c of crabs) {
    if (c.hidden > 0) continue;
    const dx = c.x - ex, dz = c.z - ez;
    if (dx * dx + dz * dz > 2.4 * 2.4) continue;
    const dy = c.obj.position.y + 0.1 - ey, len = Math.hypot(dx, dy, dz);
    if ((dx * fwd.x + dy * fwd.y + dz * fwd.z) / len > bestDot - 0.08) { bestDot = 1; best = { kind: 'crab', c }; }
  }
  if (!inCave) for (const a of CRE.alive()) { // animais: alvo preferido quando estão na mira
    const dx = a.x - ex, dz = a.z - ez, reach = REACH + (heldItem()?.tool === 'spear' ? 1.2 : 0.4) + a.def.r;
    if (dx * dx + dz * dz > reach * reach) continue;
    const dy = a.g.position.y + 0.6 - ey, len = Math.hypot(dx, dy, dz);
    if ((dx * fwd.x + dy * fwd.y + dz * fwd.z) / len > bestDot - 0.12) { bestDot = 1; best = { kind: 'animal', a }; }
  }
  if (best) return best;
  if (fwd.y < -0.2 && !swim.on) for (let t = 0.5; t < 4.5; t += 0.25) { // nadando não há "beber água"
    const x = ex + fwd.x * t, y = ey + fwd.y * t, z = ez + fwd.z * t, w = waterHere(x, z);
    if (w && y <= w.surface) return { kind: 'water', w };
    if (y <= groundAt(x, z)) break;
  }
  return null;
}
let target = null;

// ---- combate ----
let atkCD = 0;
const ARMED = it => !it || !['food', 'seed', 'place', 'raft'].includes(it.kind) && !['rod', 'hook', 'paddle'].includes(it.tool); // dá para bater com isto na mão?
function attack(a) {
  const it = heldItem();
  if (atkCD > 0) return;
  if (stats.stamina < 4) return bad('Sem energia para atacar');
  atkCD = it?.tool === 'spear' ? 0.7 : SWING; stats.stamina -= 4; swingT = 0; addShake(0.15); SFX.chop();
  const r = CRE.hit(a, L.weaponDmg(it, skills.hunting.lv, buffs), P.x, P.z);
  burst(a.x, a.g.position.y + 0.6, a.z, 0xb03a2a, 8); gainSkill('hunting', L.SKILL_XP.hunt);
  const slot = heldSlot(); if (it?.dur && slot.dur != null && --slot.dur <= 0) { inv.slots[sel] = null; toast(`${it.name} quebrou!`, 'bad'); }
  invDirty = true;
  if (!r.killed) return;
  const got = {}; for (const [id, q] of Object.entries(r.loot)) { const left = inv.add(id, q); if (q - left) got[id] = q - left; }
  gainToasts(got); if (Object.keys(got).length < Object.keys(r.loot).length) bad('Inventário cheio — parte do saque ficou');
  SFX.catch(); gainXp(L.XP.hunt); gainSkill('hunting', L.SKILL_XP.kill); flags.add('hunt_' + a.type); toast(`${a.def.name} abatido`, 'gain');
}
function hurtBy(dmg, a) { // mordida / chifrada
  const d = L.damageTaken(dmg, inv, buffs);
  stats.hp = Math.max(0, stats.hp - d); addShake(0.5); SFX.hurt(); toast(`${a.def.name}: −${d} de vida`, 'bad');
}
function onAggro(a) { if (a.def.temper === 'hunt' || a.type === 'stag') { SFX.growl(); toast(a.def.temper === 'hunt' ? `${a.def.name} está caçando você! Corra ou lute` : `${a.def.name} irritado!`, 'bad'); } }
// ---- base: construir, consertar, mordidas, matilha noturna ----
let pieceAim = null;
const pieceGhost = { id: null, obj: null, mat: new THREE.MeshBasicMaterial({ color: 0x8fd14f, transparent: true, opacity: 0.45, depthWrite: false }) };
function pieceGhostFor(id) { // fantasma = o próprio modelo da peça, translúcido
  if (pieceGhost.id === id) return;
  if (pieceGhost.obj) scene.remove(pieceGhost.obj);
  pieceGhost.id = id; pieceGhost.obj = null;
  if (!id) return;
  const o = buildStruct(id, {}); o.traverse(m => { if (m.isMesh) { m.material = pieceGhost.mat; m.castShadow = false; } }); o.renderOrder = 5;
  scene.add(o); pieceGhost.obj = o;
}
function aimPiece(type) { // onde a mira toca o chão (até 7 m), encaixado na grade
  camera.getWorldDirection(fwd);
  let x = P.x - Math.sin(P.yaw) * 3, z = P.z - Math.cos(P.yaw) * 3;
  for (let t = 1; t < 7; t += 0.2) { const px = EYE.x + fwd.x * t, py = EYE.y + fwd.y * t, pz = EYE.z + fwd.z * t; if (py <= groundAt(px, pz)) { x = px; z = pz; break; } }
  const a = L.snapPiece(type, x, z), edge = L.PIECES[type].edge;
  let y, why = '';
  if (edge) { // parede: em cima do piso vizinho, senão no ponto mais alto das pontas (a base dela fica enterrada)
    const [x1, z1, x2, z2] = L.pieceSeg(a), nx = (z2 - z1) / 2, nz = -(x2 - x1) / 2;
    const f = Math.max(L.floorTop(structs, a.x + nx * 0.9, a.z + nz * 0.9) ?? -1e9, L.floorTop(structs, a.x - nx * 0.9, a.z - nz * 0.9) ?? -1e9);
    y = f > -1e9 ? f : Math.max(heightAt(x1, z1), heightAt(x2, z2), heightAt(a.x, a.z));
    if (structs.some(s => L.PIECES[s.type]?.edge && Math.abs(s.x - a.x) < 0.1 && Math.abs(s.z - a.z) < 0.1)) why = 'Já tem uma peça nesta borda';
    else if (L.segDist([x1, z1, x2, z2], P.x, P.z) < 0.6) why = 'Saia da frente da parede';
    else if (nodes.some(n => n.dep == null && !n.gone && COLLIDE[n.type] && L.segDist([x1, z1, x2, z2], n.x, n.z) < 0.7)) why = 'Árvore ou pedra no caminho';
  } else {
    y = Math.max(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([i, j]) => heightAt(a.x + i, a.z + j))) + 0.12;
    if (L.floorTop(structs, a.x, a.z) != null) why = 'Já tem piso aqui';
    else if (nodes.some(n => n.dep == null && !n.gone && COLLIDE[n.type] && Math.abs(n.x - a.x) < 1.3 && Math.abs(n.z - a.z) < 1.3)) why = 'Árvore ou pedra no caminho';
    else if (y - heightAt(a.x, a.z) > 1.4) why = 'Morro íngreme demais para o piso';
  }
  if (!why && (waterAt(a.x, a.z) || heightAt(a.x, a.z) < SEA + 0.3)) why = 'Não dá para construir na água';
  if (!why && W.slopeAt(a.x, a.z) > 0.6) why = 'Chão íngreme demais';
  if (!why && Math.hypot(a.x - P.x, a.z - P.z) > 7) why = 'Longe demais';
  return { ...a, y, ok: !why, why };
}
function aimTorch() { // pendura na face da parede mirada, do lado de quem olha
  const s = target?.kind === 'struct' && (s => ['wall', 'wall_stone'].includes(s.type) ? s : null)(target.s);
  if (!s) return { x: 0, z: 0, y: -100, rot: 0, ok: false, why: 'Mire numa parede para pendurar a tocha' };
  const [x1, z1, x2, z2] = L.pieceSeg(s), nx = (z2 - z1) / 2, nz = -(x2 - x1) / 2, side = Math.sign((P.x - s.x) * nx + (P.z - s.z) * nz) || 1;
  const x = s.x + nx * side * 0.16, z = s.z + nz * side * 0.16, rot = Math.atan2(nx * side, nz * side);
  const taken = structs.some(t => t.type === 'torch' && Math.hypot(t.x - x, t.z - z) < 0.3);
  return { x, z, y: (s.y ?? heightAt(s.x, s.z)) + 1.6, rot, ok: !taken, why: taken ? 'Já tem uma tocha aqui' : '' };
}
const torchesOn = s => { const seg = L.pieceSeg(s); return structs.filter(t => t.type === 'torch' && L.segDist(seg, t.x, t.z) < 0.3 && Math.abs(t.y - (s.y ?? 0) - 1.6) < 0.5); };
function removeStruct(s) {
  if (L.PIECES[s.type]?.edge) for (const t of torchesOn(s)) removeStruct(t); // parede caiu: a tocha cai junto
  scene.remove(s.obj); structs.splice(structs.indexOf(s), 1); refreshGrassClear();
}
function repairPiece(s) {
  const P0 = L.PIECES[s.type];
  if (!P0.hp || s.hp >= P0.hp) return bad('Não precisa de conserto');
  if (!inv.count(P0.repair)) return bad(`Precisa de ${ITEMS[P0.repair].name} para consertar`);
  inv.remove(P0.repair, 1); s.hp = Math.min(P0.hp, s.hp + 60); invDirty = true; swingT = 0; SFX.chop(); burst(s.x, (s.y ?? 0) + 1, s.z, 0xc9a26a, 6);
}
function baseCenter() { // centro das peças da base (para onde a matilha corre)
  let x = 0, z = 0, n = 0;
  for (const s of structs) if (L.PIECES[s.type]) { x += s.x; z += s.z; n++; }
  return n ? { x: x / n, z: z / n, n } : null;
}
function bitePiece(s, dmg, a) { // lobo morde parede/estaca/porta
  if (!structs.includes(s)) return;
  const P0 = L.PIECES[s.type];
  s.hp = (s.hp ?? P0.hp) - dmg; burst(a.x, (s.y ?? heightAt(s.x, s.z)) + 0.8, a.z, s.type === 'wall_stone' ? 0xa9a9a2 : 0xa58a5a, 5);
  if (Math.hypot(P.x - s.x, P.z - s.z) < 40) SFX.chop();
  if (P0.thorns) CRE.hit(a, P0.thorns, s.x, s.z); // estaca fere quem morde
  if (s.hp <= 0) { removeStruct(s); SFX.fell(); addShake(0.2); burst(s.x, (s.y ?? 0) + 1, s.z, 0x8a6440, 16); toast(`${ITEMS[s.type].name} destruída!`, 'bad'); }
}
// matilha: uma por noite (20h30–3h), se você tem base (3+ peças) e está a até 60 m dela; cresce com os dias
function updateRaids() {
  const h = clock % 24, key = 'raid' + Math.floor((clock - 12) / 24);
  if (inCave || !(h >= 20.5 || h < 3) || flags.has(key)) return;
  const b = baseCenter();
  if (!b || b.n < 3 || Math.hypot(P.x - b.x, P.z - b.z) > 60) return;
  flags.add(key);
  const size = Math.min(6, 2 + Math.floor(clock / 48)), pts = [];
  for (let i = 0; i < 60 && pts.length < size; i++) {
    const a = Math.random() * 6.283, r = 38 + Math.random() * 12, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r;
    if (!waterAt(x, z) && heightAt(x, z) > SEA + 0.5 && Math.hypot(x, z) < 270) pts.push({ x, z });
  }
  if (!pts.length) return;
  CRE.raid('wolf', pts); SFX.howl(); addShake(0.15);
  toast(`Uivos na mata… uma matilha de ${pts.length} lobos vem atacar sua base!`, 'bad');
}
const startRaid = () => { flags.delete('raid' + Math.floor((clock - 12) / 24)); if (!(clock % 24 >= 20.5 || clock % 24 < 3)) clock = Math.floor(clock / 24) * 24 + 21; }; // QA/debug

// ---- arar a terra (enxada): quadrado de 1,4 m na grade, onde a mira toca o chão ----
let tillSpot = null;
function findTill() {
  camera.getWorldDirection(fwd);
  for (let t = 0.6; t < 4.5; t += 0.2) {
    const x = EYE.x + fwd.x * t, y = EYE.y + fwd.y * t, z = EYE.z + fwd.z * t;
    if (y > heightAt(x, z)) continue;
    const gx = Math.round(x / 1.4) * 1.4, gz = Math.round(z / 1.4) * 1.4;
    const ok = !waterAt(gx, gz) && heightAt(gx, gz) > SEA + 1.2 && W.slopeAt(gx, gz) < 0.4 && Math.hypot(gx - P.x, gz - P.z) > 0.9 &&
      !structs.some(s => Math.hypot(s.x - gx, s.z - gz) < (s.type === 'plot' ? 1.3 : 2.5)) && !nodes.some(n => n.dep == null && !n.gone && COLLIDE[n.type] && Math.hypot(n.x - gx, n.z - gz) < 1.3);
    return { x: gx, z: gz, ok };
  }
  return null;
}

function doHit(n) {
  const def = NODES[n.type];
  const sk = L.nodeSkill(n.type), r = L.hitNode(n, inv, sel, stats, clock, { extra: sk === 'gather' ? L.PERK.gatherExtra(skills.gather.lv) : 0 });
  if (!r.ok) return bad(r.msg);
  invDirty = true; NETC?.node(n.i, n.hp, n.dep); // mundo compartilhado: os outros veem o golpe / o recurso sumir
  const cy = n.y + FOCUS[n.type] * n.s;
  burst(n.x, cy, n.z, CHIP[n.type], def.tool ? 7 : 5);
  if (def.tool) {
    swingT = 0; addShake(0.25); (def.tool === 'pickaxe' ? SFX.stone : SFX.chop)(); wobbles.push({ n, t: 0 });
    if (def.tool === 'axe') { const top = { tree: 4.8, jungle: 8.5, palm: 6, palm_lean: 6 }[n.type] ?? 4; burst(n.x, n.y + top * n.s, n.z, 0x4f8f35, 7); } // folhas caem da copa
    else burst(n.x, cy, n.z, 0xc9c4b8, 5); // poeira de pedra
  }
  else { SFX.pick(); const M = NODE_MODELS[n.type]; flyToHand(M.geo, M.mat, _v.set(n.x, n.y + 0.2, n.z), n.s * ({ stick: 0.8, pebble: 1, mushroom: 1, coconut: 1, shell: 1.4 }[n.type] ?? (n.type === 'wild_banana' || n.type === 'wild_mango' ? 0.1 : 0.3))); }
  gainToasts(r.gained);
  gainXp(def.tool ? L.XP.hit : L.XP.gather); gainSkill(sk, def.tool ? L.SKILL_XP.hit : L.SKILL_XP.gather);
  if (Object.keys(r.lost).length) bad('Inventário cheio — parte se perdeu');
  if (r.depleted) {
    placeNode(n);
    if (def.tool && !r.drops) { burst(n.x, cy + 1, n.z, CHIP[n.type], 14); addShake(0.4); }
    if (r.drops) { fellTree(n, r.drops); flags.add('fell_tree'); gainXp(L.XP.fell); gainSkill('gather', L.SKILL_XP.fell); }
    if (def.page != null && !flags.has('page:' + def.page)) {
      flags.add('page:' + def.page); gainXp(25); SFX.catch();
      toast(`📖 ${L.JOURNAL[def.page].title} — nova página no Diário (J)`, 'gain');
    }
    if (n.type === 'bottle') {
      const found = [...flags].filter(f => f.startsWith('bottle:')).length;
      flags.add('bottle:' + found); gainXp(20);
      toast(`📜 "${L.MESSAGES[found % L.MESSAGES.length]}"`, 'gain');
      toast(`Mensagens encontradas: ${found + 1}/${L.MESSAGES.length}`, 'good');
      if (found + 1 >= 5) flags.add('bottles5');
    }
    if (n.type === 'bamboo') flags.add('cut_bamboo');
    flags.add('got_' + n.type);
    if (n.type === 'oyster') { flags.add('oyster'); gainSkill('swimming', L.SKILL_XP.oyster); if (r.gained.pearl) { toast('Uma pérola! ⚪', 'gain'); SFX.catch(); } }
    if (n.type === 'chest') { flags.add('cave_chest'); gainXp(40); SFX.catch(); toast('Você encontrou o baú do capitão! 💰', 'gain'); burst(n.x, n.y + 0.8, n.z, 0xf6d36a, 20); }
  }
  if (r.broke) { toast(`${ITEMS[NODES[n.type].tool].name} quebrou!`, 'bad'); invDirty = true; }
}

function interactPress() {
  const t = target;
  if (!t) return;
  if (t.kind === 'node') {
    const def = NODES[t.node.type];
    if (def.tool) return bad(L.canHarvest(def, heldSlot()) ? `Segure o botão esquerdo para ${def.verb.toLowerCase()}` : `Precisa de ${ITEMS[def.tool].name}`);
    doHit(t.node);
  } else if (t.kind === 'portal') {
    inCave ? exitCave() : enterCave();
  } else if (t.kind === 'crab') {
    catchCrab(t.c);
  } else if (t.kind === 'drop') {
    const d = t.d, left = inv.add(d.item, d.qty);
    if (left === d.qty) return bad('Inventário cheio');
    feedAdd(d.item, d.qty - left); SFX.pick(); invDirty = true; gainXp(L.XP.gather);
    if (left) d.qty = left; else { drops.splice(drops.indexOf(d), 1); flyObjToHand(d.obj); }
  } else if (t.kind === 'struct' && t.s.type === 'fish_trap') {
    const c = t.s.catch ?? [];
    if (!c.length) return bad('Armadilha vazia — volte mais tarde');
    while (c.length && !inv.add(c[0] + '_raw', 1)) { const id = c.shift(); feedAdd(id + '_raw', 1); logFish(id, L.rollKg(id)); gainSkill('fishing', L.SKILL_XP.catch / 2); }
    if (c.length) bad('Inventário cheio');
    SFX.catch(); invDirty = true; gainXp(L.XP.catch / 2); ripple(t.s.x, SEA, t.s.z);
  } else if (t.kind === 'struct' && t.s.type === 'plot') {
    const r = L.harvestPlot(t.s, inv, clock);
    if (!r.ok) return bad(t.s.crop ? `${L.CROPS[t.s.crop].name} ainda crescendo` : 'Equipe uma semente e clique no canteiro');
    gainToasts(r.gained); SFX.catch(); flags.add('harvest_crop'); gainXp(L.XP.harvest); gainSkill('farming', L.SKILL_XP.harvest); invDirty = true;
    burst(t.s.x, t.s.obj.position.y + 0.8, t.s.z, 0x9fe05a, 12); updateCrop(t.s);
  } else if (t.kind === 'water') {
    if (t.w.kind !== 'fresh') return bad('Água salgada — não dá para beber');
    stats.water = Math.min(100, stats.water + 30); SFX.drink(); toast('+30 Sede 💧', 'good');
  } else if (t.kind === 'struct' && t.s.type === 'lighthouse') {
    const s = t.s, stage = s.stage ?? 0;
    if (stage < L.BEACON.length) {
      const r = L.repairBeacon(stage, inv, skills);
      if (!r.ok) return bad(r.msg);
      s.stage = r.stage; invDirty = true; flags.add('beacon' + r.stage); gainXp(60); gainSkill('building', L.SKILL_XP.beacon);
      SFX.catch(); addShake(0.35); burst(s.x, heightAt(s.x, s.z) + 3, s.z, 0xe6e0d2, 24);
      scene.remove(s.obj); addStruct(s, true);
      toast(`Farol ${r.stage}/${L.BEACON.length}: ${L.BEACON[stage].name} concluída!`, 'gain');
    } else if (!s.lit) {
      if (!L.isNight(clock)) return bad('Acenda o Farol à noite, quando a luz é vista de longe');
      s.lit = true; scene.remove(s.obj); addStruct(s, true); startRescue();
    }
  } else if (t.kind === 'raft') {
    const p = t.part;
    if (p.type === 'sail') { raft.sail.open = !raft.sail.open; if (raft.sail.open) raft.sail.angle = P.yaw; SFX.craft(); toast(raft.sail.open ? 'Vela aberta — aponta para onde você olha (R muda)' : 'Vela recolhida', 'good'); }
    else if (p.type === 'anchor') {
      raft.anchored = !raft.anchored; noise(0.5, 300, 0.6, 0.3); toast(raft.anchored ? 'Âncora lançada ⚓' : 'Âncora recolhida', 'good');
      if (raft.anchored && W.coastDist(raft.x, raft.z) < -30) flags.add('anchor_sea');
    } else if (p.type === 'raft_chest') { chestOpen = p; togglePanel('inv', 'chest'); }
    else if (p.type === 'purifier') {
      if (!p.cups) return bad('Ainda destilando — volte em breve');
      p.cups--; stats.water = Math.min(100, stats.water + 30); SFX.drink(); toast('+30 Sede 💧 (água destilada)', 'good');
    }
  } else if (t.kind === 'struct' && L.PIECES[t.s.type]) {
    if (t.s.type === 'doorway') { t.s.open = !t.s.open; t.s.obj.userData.door.rotation.y = t.s.open ? -Math.PI / 2 : 0; SFX.chop(); }
    else repairPiece(t.s);
  } else if (t.kind === 'struct' && t.s.type === 'hammock') {
    startRest(t.s);
  } else if (t.kind === 'struct' && t.s.type === 'shelter') {
    if (!L.isNight(clock)) return bad('Só dá para dormir à noite');
    const h = clock % 24, add = h >= 19 ? 24 - h + 6 : 6 - h;
    clock += add; stats.food = Math.max(5, stats.food - 12); stats.water = Math.max(5, stats.water - 15);
    stats.hp = Math.min(100, stats.hp + 30); stats.stamina = 100;
    toast('Você dormiu até o amanhecer', 'good'); save();
  }
}

function lmbPress() {
  const it = heldItem();
  if (target?.kind === 'animal' && ARMED(it)) return; // o golpe sai no laço (segurar = golpes seguidos)
  if (it?.tool === 'hoe' && !(target?.kind === 'struct' && target.s.type === 'plot')) {
    if (!tillSpot?.ok) return bad('Mire num chão de terra ou grama, longe da água e das construções');
    if (stats.stamina < 2) return bad('Sem energia');
    addStruct({ type: 'plot', soil: true, x: tillSpot.x, z: tillSpot.z, rot: 0 });
    stats.stamina -= 2; swingT = 0; SFX.chop(); burst(tillSpot.x, heightAt(tillSpot.x, tillSpot.z) + 0.2, tillSpot.z, 0x7a5a3a, 10);
    const slot = heldSlot(); if (--slot.dur <= 0) { inv.slots[sel] = null; toast('Enxada quebrou!', 'bad'); }
    invDirty = true; flags.add('till'); gainSkill('farming', 2);
    return;
  }
  if (it?.tool === 'hook') { if (SEAF.hook.state === 'idle') SEAF.hook.charge(); return; } // segurar puxa (no laço)
  if (it?.tool === 'paddle') {
    if (!raft || !onRaftAt(P.x, P.z)) return bad('Use o remo em cima da jangada');
    if (raft.anchored) return bad('Recolha a âncora antes de remar');
    if (stats.stamina < 3) return bad('Sem energia para remar');
    const f = RF.forward(P.yaw), k = 1.5 / (1 + raft.tiles.length * 0.08);
    raftPaddle = { x: f.x * k, z: f.z * k }; stats.stamina -= 3; swingT = 0; SFX.splash();
    const slot = heldSlot(); if (--slot.dur <= 0) { inv.slots[sel] = null; toast('Remo quebrou!', 'bad'); } invDirty = true;
    return;
  }
  if (it?.kind === 'raft' || (heldSlot()?.id === 'campfire' && raftAim?.tile)) return placeRaftItem();
  if (it?.tool === 'rod') {
    if (fishing.state === 'idle') { fishing.beginCharge(); return; }
    const r = fishing.press();
    if (r?.event === 'hooked') { toast('Fisgou! Segure e solte para puxar', 'good'); addShake(0.3); }
    if (r?.event === 'early') toast('Linha recolhida');
    return;
  }
  if (it?.kind === 'food') {
    const id = heldSlot().id, r = L.eatSlot(inv, sel, stats);
    if (!r.ok) return bad(r.msg);
    invDirty = true; SFX.eat(); anim.eat = 0; stats.food = Math.min(100, stats.food + (ITEMS[id].food || 0) * (L.PERK.foodMul(skills.cooking.lv) - 1)); toast(`Comeu ${ITEMS[id].name} (+${ITEMS[id].food} Fome)`, 'good');
    if (r.buff) { L.addBuff(buffs, r.buff); const b = L.BUFFS[r.buff[0]]; toast(`${b.icon} ${b.name}: ${b.desc} (${Math.round(r.buff[1] / 60 * 10) / 10} min)`, 'gain'); }
    if (id.endsWith('_cooked')) flags.add('eat_cooked');
    if (id === 'coconut') { flags.add('eat_coconut'); toast('Água de coco geladinha 🥥', 'good'); }
    return;
  }
  if (it?.kind === 'seed') {
    if (target?.kind !== 'struct' || target.s.type !== 'plot') return bad('Mire na terra arada (enxada) para plantar');
    const r = L.plant(target.s, inv, sel, prog.level, clock, L.PERK.growSpeed(skills.farming.lv));
    if (!r.ok) return bad(r.msg);
    invDirty = true; SFX.craft(); flags.add('plant'); gainXp(L.XP.plant); gainSkill('farming', L.SKILL_XP.plant); updateCrop(target.s);
    toast(`Plantou ${L.CROPS[r.crop].name} — pronto em ${L.CROPS[r.crop].hours} h de jogo`, 'good');
    return;
  }
  if (it?.kind === 'place') {
    if (inCave) return bad('Não dá para construir dentro da caverna');
    const id = heldSlot().id;
    if ((L.PIECES[id] || id === 'torch') ? !pieceAim?.ok || !pieceGhost.obj : !ghost.visible || !ghost.userData.ok) return bad((L.PIECES[id] || id === 'torch') && pieceAim?.why || 'Local inválido para construir');
    if ((L.PIECES[id] || id === 'torch')) addStruct({ type: id, x: pieceAim.x, z: pieceAim.z, rot: pieceAim.rot, y: pieceAim.y, hp: L.PIECES[id]?.hp ?? undefined });
    else addStruct({ type: id, x: ghost.position.x, z: ghost.position.z, rot: ghostRot });
    inv.removeAt(sel); invDirty = true; SFX.craft(); flags.add('place_' + id); gainSkill('building', L.SKILL_XP.place);
    toast(`Construído: ${ITEMS[id].name}`, 'good');
  }
}
function lmbRelease() {
  if (SEAF.hook.state === 'charging') { camera.updateMatrixWorld(); camera.getWorldDirection(_v); camera.localToWorld(_hookHand.set(0.25, -0.25, -0.6)); SEAF.hook.throw(_hookHand, _v); noise(0.2, 900, 1, 0.15); return; }
  if (fishing.state !== 'charging') return;
  const p = castTarget(), w = waterHere(p.x, p.z);
  const birds = w && w.kind !== 'fresh' && SEA_LIFE.nearSchool(p.x, p.z);
  const bait = inv.count('bait') > 0;
  const r = fishing.release(w, clock, L.biteMul(L.weatherAt(clock)) * (birds ? 0.6 : 1), bait); // chuva e cardume (gaivotas) = mordida mais rápida
  if (r?.event === 'cast' && bait) { inv.remove('bait', 1); invDirty = true; }
  if (birds && r?.event === 'cast' && !flags.has('hint_birds')) { flags.add('hint_birds'); toast('Gaivotas circulando = cardume embaixo. Os peixes mordem mais rápido aqui 🐟', 'gain'); }
  if (r?.event === 'invalid') return bad(w ? 'Água rasa demais' : 'Mire na água para lançar');
  camera.updateMatrixWorld(); rodTip.getWorldPosition(castFrom);
}
function castTarget() {
  const d = (4 + fishing.power * 16) * (heldItem()?.tier === 2 ? 1.4 : 1); // vara de bambu lança mais longe
  return { x: P.x - Math.sin(P.yaw) * d, z: P.z - Math.cos(P.yaw) * d };
}
function cancelFishing(msg) {
  const r = fishing.cancel();
  if (r && msg) toast(msg);
}

// ============ jangada: construir, desmontar, baú ============
const _hookHand = new THREE.Vector3();
const raftGhost = new THREE.Mesh(new THREE.BoxGeometry(RF.TILE, 0.3, RF.TILE), new THREE.MeshBasicMaterial({ color: 0x8fd14f, transparent: true, opacity: 0.35, depthWrite: false }));
raftGhost.visible = false; scene.add(raftGhost);
const RAFT_PARTS = { sail: 'sail', sail2: 'sail', anchor: 'anchor', raft_chest: 'raft_chest', campfire: 'campfire', net: 'net', purifier: 'purifier' };
// onde a mira cruza o plano do deck (até 9 m); tile = fundação existente ali; free = vaga encostada
function aimRaft() {
  if (inCave) return null;
  camera.getWorldDirection(_v);
  const y = raft ? SEAF.deckY : SEA + RF.DECK;
  if (_v.y > -0.05) return null;
  const t = (y - EYE.y) / _v.y, x = EYE.x + _v.x * t, z = EYE.z + _v.z * t;
  if (t > 9 || t < 0.5) return null;
  if (!raft) return { x, z, i: 0, j: 0, tile: null };
  const l = RF.toLocal(raft, x, z), i = Math.round(l.x / RF.TILE), j = Math.round(l.z / RF.TILE);
  return { x, z, i, j, tile: raft.tiles.some(([a, b]) => a === i && b === j) ? [i, j] : null };
}
function updateRaftGhost(it) {
  raftAim = aimRaft();
  const id = heldSlot()?.id, show = !!raftAim && (it?.kind === 'raft' || (id === 'campfire' && raftAim.tile));
  raftGhost.visible = show;
  if (!show) return;
  let ok, msg = '';
  if (id === 'foundation') {
    if (!raft) { const w = waterAt(raftAim.x, raftAim.z); ok = !!w && w.kind !== 'fresh' && w.depth > 0.3; msg = ok ? '' : 'A primeira fundação vai na água do mar';  }
    else { const c = RF.canAddTile(raft, raftAim.i, raftAim.j); ok = c.ok; msg = c.msg ?? ''; }
  } else { const c = raft ? RF.canPlacePart(raft, RAFT_PARTS[id], raftAim.i, raftAim.j) : { ok: false, msg: 'Monte uma fundação primeiro' }; ok = c.ok; msg = c.msg ?? ''; }
  const w = raft ? RF.toWorld(raft, raftAim.i * RF.TILE, raftAim.j * RF.TILE) : raftAim;
  raftGhost.position.set(w.x, (raft ? SEAF.deckY : SEA + RF.DECK) + (id === 'foundation' ? -0.1 : 0.3), w.z);
  raftGhost.rotation.y = raft ? raft.yaw : P.yaw; raftGhost.scale.setScalar(id === 'foundation' ? 1 : 0.6);
  raftGhost.material.color.setHex(ok ? 0x8fd14f : 0xef6b5b); raftGhost.userData = { ok, msg };
  hudHint = ok ? (id === 'foundation' ? 'LMB: colocar fundação' : `LMB: instalar ${ITEMS[id].name}`) + ' · X: desmontar o que estiver na mira' : msg;
}
function placeRaftItem() {
  const id = heldSlot().id;
  if (!raftGhost.visible || !raftGhost.userData.ok) return bad(raftGhost.userData.msg || 'Mire na jangada');
  if (id === 'foundation') {
    if (!raft) { raft = RF.newRaft(raftAim.x, raftAim.z, Math.round(P.yaw / (Math.PI / 2)) * Math.PI / 2); flags.add('raft_built'); toast('Primeira fundação na água! Suba nela e continue montando 🛶', 'gain'); }
    else RF.addTile(raft, raftAim.i, raftAim.j);
  } else { RF.placePart(raft, RAFT_PARTS[id], raftAim.i, raftAim.j, id === 'raft_chest' ? { items: Array(12).fill(null) } : id === 'sail2' ? { tier: 2 } : {}); flags.add('place_' + id); }
  inv.removeAt(sel); invDirty = true; SFX.craft(); gainSkill('building', L.SKILL_XP.place); gainXp(L.XP.craft);
}
// segurar E numa fogueira (terra ou jangada) assa uma comida crua por vez
function cookAt(dt) {
  const raw = inv.slots.filter(s => s && ITEMS[s.id].raw).reduce((a, s) => a + s.qty, 0);
  if (!raw || !down('interact')) { cook.t = 0; return [raw ? `Segure E — Assar comida (${raw})` : 'Fogueira — asse carne, peixe ou ovo · pratos em Inventário › Cozinha', 0]; }
  const cookT = COOK_TIME / L.PERK.cookSpeed(skills.cooking.lv);
  cook.t += dt;
  if (cook.t >= cookT) {
    cook.t = 0; const to = L.cookOne(inv);
    if (to) { invDirty = true; flags.add('cook'); SFX.craft(); gainXp(L.XP.cook); gainSkill('cooking', L.SKILL_XP.cook); toast(`${ITEMS[to].name} pronto! ${ITEMS[to].icon}`, 'good'); }
  }
  return [`Segure E — Assar comida (${raw})`, cook.t / cookT];
}
// X: desmonta a peça mirada ou a fundação sob a mira e devolve o item
function dismantle() {
  if (target?.kind === 'struct' && (L.PIECES[target.s.type] || target.s.type === 'torch') && !inCave) { // devolve a própria peça
    const s = target.s;
    if (inv.add(s.type, 1)) return bad('Inventário cheio');
    removeStruct(s); SFX.craft(); invDirty = true; toast(`Desmontou: ${ITEMS[s.type].name}`);
    return;
  }
  if (!raft || inCave) return;
  let id = null;
  if (target?.kind === 'raft') {
    const p = target.part;
    if (p.type === 'raft_chest' && p.items?.some(Boolean)) return bad('Esvazie o baú antes');
    RF.removePart(raft, p.i, p.j); id = p.type === 'sail' && p.tier === 2 ? 'sail2' : p.type;
  } else if (raftAim?.tile) {
    if (onRaftAt(P.x, P.z) && raft.tiles.length === 1) return bad('Saia da jangada antes de desmontar a última fundação');
    if (raft.tiles.length === 1) { raft = null; id = 'foundation'; }
    else { const r = RF.removeTile(raft, ...raftAim.tile); if (!r.ok) return bad(r.msg); id = 'foundation'; }
  }
  if (!id) return;
  if (inv.add(id, 1)) bad('Inventário cheio — a peça caiu na água');
  else toast(`Desmontado: ${ITEMS[id].name}`, 'good');
  SFX.chop(); invDirty = true;
}

// ============ nível / XP ============
function gainXp(amount) {
  const ups = L.addXp(prog, amount);
  if (!ups) return;
  SFX.catch(); addShake(0.2);
  toast(`⭐ Nível ${prog.level}!`, 'good');
  const unlocked = [...RECIPES.filter(r => r.level === prog.level).map(r => ITEMS[r.id].name), ...Object.values(L.CROPS).filter(c => c.level === prog.level).map(c => `plantar ${c.name}`)];
  if (unlocked.length) toast(`Desbloqueado: ${unlocked.join(', ')}`, 'gain');
  const el = $('#xp'); el.classList.remove('up'); void el.offsetWidth; el.classList.add('up');
}

// ============ árvores caindo + toras ============
const logGeo = new THREE.CylinderGeometry(0.17, 0.2, 1.3, 8).rotateZ(Math.PI / 2);
const fiberGeo = FOL.bush.geo.clone().scale(0.45, 0.3, 0.45);
function spawnDrop(item, qty, x, z) {
  const obj = item === 'wood' ? new THREE.Mesh(logGeo, FOL.barkMat) : new THREE.Mesh(fiberGeo, FOL.bush.mat);
  obj.position.set(x, groundAt(x, z) + (item === 'wood' ? 0.18 : 0.02), z); obj.rotation.y = Math.random() * 6.283;
  obj.castShadow = true; scene.add(obj);
  drops.push({ item, qty, x, z, obj });
}
function fellTree(n, dropTable) {
  const M = modelOf(n), mesh = new THREE.Mesh(M.geo, M.mat), pivot = new THREE.Group();
  mesh.rotation.y = n.rot; mesh.scale.setScalar(n.s); mesh.castShadow = true;
  pivot.position.set(n.x, n.y - 0.05, n.z); pivot.add(mesh); scene.add(pivot);
  let dx = n.x - P.x, dz = n.z - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  fallers.push({ pivot, n, dx, dz, t: 0, land: -1, axis: new THREE.Vector3(dz, 0, -dx), dropTable });
  SFX.fell(); addShake(0.25);
}
function updateFallers(dt) {
  for (let i = fallers.length - 1; i >= 0; i--) {
    const f = fallers[i]; f.t += dt;
    let a;
    if (f.land < 0) {
      a = 0.03 + Math.pow(f.t / 1.3, 2.2) * Math.PI / 2; // começa devagar, acelera
      if (a >= Math.PI / 2) {
        a = Math.PI / 2; f.land = f.t;
        // impacto: tremor, folhas, som e toras ao longo do tronco
        addShake(0.55); noise(0.35, 140, 0.7, 0.6); tone(60, 0.35, 'triangle', 0.3, 35);
        const len = (f.n.type.startsWith('palm') ? 6 : 5) * f.n.s;
        for (let k = 0; k < 6; k++) { const t = 0.4 + k / 6 * len; burst(f.n.x + f.dx * t, f.n.y + 0.6, f.n.z + f.dz * t, k > 3 ? 0x4f8f35 : 0x8a6440, 6); }
        let k = 0;
        for (const [item, qty] of Object.entries(f.dropTable)) {
          const per = item === 'wood' ? 2 : qty, cnt = Math.ceil(qty / per);
          for (let c = 0; c < cnt; c++, k++) {
            const t = 1.2 + k * 1.1, side = (k % 2 ? 0.6 : -0.6);
            spawnDrop(item, Math.min(per, qty - c * per), f.n.x + f.dx * t + f.dz * side, f.n.z + f.dz * t - f.dx * side);
          }
        }
      }
    } else {
      const t = f.t - f.land;
      a = Math.PI / 2 - 0.09 * Math.abs(Math.sin(t * 9)) * Math.exp(-t * 4); // quique
      if (t > 1.4) f.pivot.scale.setScalar(Math.max(0.001, 1 - (t - 1.4) / 0.6));
      if (t > 2) { scene.remove(f.pivot); fallers.splice(i, 1); continue; }
    }
    f.pivot.quaternion.setFromAxisAngle(f.axis, a);
  }
}

// ============ canteiros ============
const soilMat = new THREE.MeshStandardMaterial({ map: TEX.dirt, roughness: 1, color: 0x9a7a55 });
const tilledMat = new THREE.MeshStandardMaterial({ map: TEX.dirt, roughness: 1, color: 0x7a5a3c });
const tilledGeo = mergeGeometries([new THREE.BoxGeometry(1.3, 0.1, 1.3).translate(0, -0.01, 0), ...[-0.4, 0, 0.4].map(z => new THREE.BoxGeometry(1.2, 0.08, 0.2).translate(0, 0.06, z))]);
function buildSoil() { // terra arada direto no chão: monte baixo com sulcos, sem moldura
  const g = new THREE.Group(), m = new THREE.Mesh(tilledGeo, tilledMat); m.receiveShadow = true;
  const crop = new THREE.Group(); crop.position.y = 0.08;
  g.add(m, crop); g.userData.crop = crop; return g;
}
function buildPlot() {
  const g = new THREE.Group();
  const soil = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 1.8), soilMat); soil.position.y = 0.11; soil.receiveShadow = true;
  const frame = new THREE.Mesh(mergeGeometries([
    new THREE.BoxGeometry(2, 0.28, 0.12).translate(0, 0.14, 0.95), new THREE.BoxGeometry(2, 0.28, 0.12).translate(0, 0.14, -0.95),
    new THREE.BoxGeometry(0.12, 0.28, 1.8).translate(0.95, 0.14, 0), new THREE.BoxGeometry(0.12, 0.28, 1.8).translate(-0.95, 0.14, 0)]), FOL.barkMat);
  frame.castShadow = true;
  const crop = new THREE.Group(); crop.position.y = 0.22;
  g.add(soil, frame, crop); g.userData.crop = crop;
  return g;
}
const sproutGeo = mergeGeometries([0, 1, 2, 3].map(i => new THREE.ConeGeometry(0.05, 0.35, 4).translate(0, 0.17, 0).rotateZ(0.35).rotateY(i * 1.57)));
const sproutMat = new THREE.MeshStandardMaterial({ color: 0x6fbf3a, roughness: 0.8 });
function updateCrop(s) {
  const g = L.growth(s, clock), key = s.crop ? `${s.crop}:${Math.min(10, Math.floor(g * 10))}:${!!CROP_GEO[s.crop]}` : 'empty';
  if (s.cropKey === key || !s.obj) return;
  s.cropKey = key;
  const box = s.obj.userData.crop; box.clear();
  if (!s.crop) return;
  if (g < 0.2) { box.add(new THREE.Mesh(sproutGeo, sproutMat)); box.scale.setScalar(0.6 + g * 2); return; }
  const C = s.crop === 'berries' ? { geo: FOL.berry.geo, mat: FOL.berry.mat, size: 1 } : CROP_GEO[s.crop] ?? { geo: FOL.berry.geo, mat: FOL.berry.mat, size: 1 };
  const m = new THREE.Mesh(C.geo, C.mat); m.castShadow = true;
  // planta do canteiro cabe no canteiro: no máximo ~1,6 m de largura
  const fit = Math.min(1, 1.6 / C.size) * (C.size > 3 ? 1.6 : 1);
  box.add(m); box.scale.setScalar((0.35 + 0.65 * g) * fit);
  if (g >= 1) burst(s.x, s.obj.position.y + 0.6, s.z, 0xf6e27a, 6); // brilho: pronto para colher
}

// ============ peixes 3D (Meshy): salto ao pescar + peixe na mão ============
const FISH_MODEL = {};
// atum usa o modelo da garoupa, maior
const FISH_MESH = { tuna: 'grouper', mahi: 'grouper', parrotfish: 'snapper', barracuda: 'snapper' }; // ponytail: modelos emprestados até haver os próprios
for (const f of L.FISH) if (f.id !== 'lobster') loadModel(`assets/meshy/fish_${FISH_MESH[f.id] ?? f.id}.glb`, { grouper: 0.75, sardine: 0.32, tuna: 1, mahi: 0.85, barracuda: 0.7 }[f.id] ?? 0.5, m => { FISH_MODEL[f.id] = m; }, { anyAxis: true });
function fishJump(id, from) {
  const tpl = FISH_MODEL[id];
  if (!tpl) return;
  const m = tpl.clone(); m.position.copy(from); scene.add(m);
  jumpers.push({ m, t: 0, from: from.clone() });
  for (let i = 0; i < 3; i++) burst(from.x, from.y + 0.1, from.z, 0xcfeaff, 6);
}
const handTarget = new THREE.Vector3();
function updateJumpers(dt) {
  for (let i = jumpers.length - 1; i >= 0; i--) {
    const j = jumpers[i]; j.t += dt;
    const k = Math.min(1, j.t / 0.9);
    camera.localToWorld(handTarget.set(0.25, -0.25, -0.7));
    j.m.position.lerpVectors(j.from, handTarget, k); j.m.position.y += Math.sin(k * Math.PI) * 2.2;
    j.m.rotation.set(Math.sin(j.t * 18) * 0.5, j.t * 6, Math.sin(j.t * 13) * 0.6);
    if (k >= 1) { scene.remove(j.m); jumpers.splice(i, 1); }
  }
}
const heldFish = new THREE.Group(); heldFish.position.set(-0.12, 0.12, -0.15); heldFish.rotation.set(0.35, 1.9, 0.25); heldFish.scale.setScalar(0.55); hand.add(heldFish);
let heldFishKey = '';
// ============ item na mão: qualquer item que não seja ferramenta ganha um modelinho (antes só peixe aparecia) ============
const Sph = (r, w = 7, h = 5) => new THREE.SphereGeometry(r, w, h);
const bowl = c => merge(part(new THREE.SphereGeometry(0.1, 10, 4, 0, 6.283, Math.PI / 2, Math.PI / 2), 0x8a6440), part(Cyl(0.092, 0.092, 0.012, 10), c, { y: -0.012 })); // tigela com comida
const meatGeo = c => merge(part(Dod(0.07), c, { sx: 1.4, sy: 0.6 }), part(Cyl(0.014, 0.014, 0.12, 5), 0xeee6d2, { x: 0.11, rz: Math.PI / 2 }), part(Sph(0.022), 0xeee6d2, { x: 0.17 }));
const HELD_GEO = {
  wood: () => merge(part(Cyl(0.06, 0.065, 0.42, 7), 0x8a6440, { rz: Math.PI / 2 }), part(Cyl(0.056, 0.056, 0.01, 7), 0xd6b47a, { x: 0.215, rz: Math.PI / 2 }), part(Cyl(0.056, 0.056, 0.01, 7), 0xd6b47a, { x: -0.215, rz: Math.PI / 2 })),
  stone: () => part(Dod(0.08), 0x9a9a96, { sy: 0.8 }),
  fiber: () => merge(...[0, 1, 2, 3, 4].map(i => part(Box(0.016, 0.3, 0.008), 0x7cc251, { x: (i - 2) * 0.013, y: 0.06, rz: (i - 2) * 0.12 })), part(Cyl(0.032, 0.032, 0.03, 6), 0xc9a26a)),
  rope: () => part(new THREE.TorusGeometry(0.07, 0.022, 5, 12), 0xd6b47a, { rx: Math.PI / 2 }),
  cloth: () => part(Cyl(0.05, 0.05, 0.26, 8), 0xeeeae2, { rz: Math.PI / 2 }),
  hide: () => part(Box(0.24, 0.02, 0.18), 0xb08050, { rx: 0.3 }),
  scrap: () => merge(part(Box(0.12, 0.04, 0.09), 0x9fb3c8, { rz: 0.3 }), part(Cyl(0.04, 0.04, 0.03, 6), 0x7d8a92, { x: 0.05, y: 0.03, rx: Math.PI / 2 })),
  bamboo: () => merge(part(Cyl(0.028, 0.028, 0.5, 6), 0xb7c25e, { rz: 1.2 }), part(Cyl(0.033, 0.033, 0.02, 6), 0x8a9a40, { rz: 1.2 })),
  iron_ore: () => merge(part(Dod(0.08), 0x6a5a52), part(Dod(0.025), 0xd0803a, { x: 0.05, y: 0.04 }), part(Dod(0.02), 0xd0803a, { x: -0.04, y: -0.03, z: 0.05 })),
  crystal: () => part(new THREE.OctahedronGeometry(0.07, 0), 0x8fd6f0, { sy: 1.7 }),
  shell: () => part(Cone(0.05, 0.11, 7), 0xf0d8c0, { rx: Math.PI / 2 }),
  pearl: () => part(Sph(0.035, 10, 8), 0xf4f1ea),
  coral: () => merge(...[0, 1, 2].map(i => part(Cyl(0.012, 0.02, 0.15, 5), 0xf08a8a, { x: (i - 1) * 0.03, y: 0.07, rz: (i - 1) * 0.4 }))),
  herb: () => merge(...[0, 1, 2, 3].map(i => part(Box(0.05, 0.11, 0.005), 0x7cc251, { y: 0.05, ry: i * 0.8, rz: 0.25 }))),
  bait: () => merge(...[0, 1, 2].map(i => part(new THREE.TorusGeometry(0.03, 0.008, 4, 8, 4), 0xe0909a, { x: i * 0.02, ry: i }))),
  berries: () => merge(...[[0, 0, 0], [0.03, 0.01, 0.01], [-0.02, 0.02, 0.02], [0.01, 0.035, -0.01], [-0.01, 0, -0.03]].map(([x, y, z]) => part(Sph(0.024), 0x5a6fd0, { x, y, z }))),
  coconut: () => part(Sph(0.09, 8, 6), 0x8a6440),
  pineapple: () => merge(part(Sph(0.07), 0xe6b441, { sy: 1.4 }), part(Cone(0.05, 0.12, 5), 0x4f9a3a, { y: 0.14 })),
  banana: () => merge(...[-1, 0, 1].map(i => part(new THREE.TorusGeometry(0.12, 0.018, 5, 8, 1.2), 0xf0d060, { z: i * 0.025, rz: -0.6 }))),
  mango: () => part(Sph(0.065, 8, 6), 0xe8963a, { sx: 0.8, sy: 1.15 }),
  watermelon: () => part(Sph(0.13, 9, 7), 0x3f8a3a, { sz: 1.25 }),
  mushroom: () => merge(part(Cyl(0.018, 0.022, 0.08, 6), 0xeee6d2, { y: 0.04 }), part(Sph(0.055, 8, 4), 0xc0503a, { y: 0.09, sy: 0.6 })),
  egg_raw: () => part(Sph(0.04, 8, 6), 0xf0e6d0, { sy: 1.3 }),
  egg_cooked: () => merge(part(Cyl(0.09, 0.09, 0.01, 10), 0xf4f1ea), part(Sph(0.03, 8, 4), 0xf0c040, { y: 0.01, sy: 0.5 })),
  meat_raw: () => meatGeo(0xc0504a), meat_cooked: () => meatGeo(0x8a4a2a),
  crab_raw: () => part(Dod(0.06), 0xd0584a, { sy: 0.5 }), crab_cooked: () => part(Dod(0.06), 0xd9894a, { sy: 0.5 }),
  fish_stew: () => bowl(0xd9894a), meat_stew: () => bowl(0x8a4a2a), fruit_salad: () => bowl(0xf0a050), omelet: () => merge(part(Cyl(0.1, 0.1, 0.012, 10), 0xf4f1ea), part(Cyl(0.07, 0.07, 0.02, 9), 0xf0d060, { y: 0.015 })),
  coco_fish: () => merge(part(new THREE.SphereGeometry(0.09, 8, 4, 0, 6.283, Math.PI / 2, Math.PI / 2), 0x8a6440), part(Box(0.1, 0.03, 0.05), 0xd9894a, { y: 0.01 })),
  skewer: () => merge(part(Cyl(0.006, 0.006, 0.34, 4), 0xc9a26a, { y: 0.1 }), ...[0, 1, 2, 3].map(i => part(Dod(0.028), i % 2 ? 0xe6b441 : 0x8a4a2a, { y: 0.02 + i * 0.065 }))),
  juice: () => merge(part(Cyl(0.04, 0.034, 0.11, 8), 0xe8e2d4), part(Cyl(0.037, 0.037, 0.01, 8), 0xd0584a, { y: 0.045 })),
  medkit: () => merge(part(Box(0.13, 0.08, 0.05), 0xf4f1ea), part(Box(0.07, 0.02, 0.052), 0xd0584a), part(Box(0.02, 0.06, 0.052), 0xd0584a)),
};
const placeBundle = () => merge(...[0, 1, 2].map(i => part(Box(0.3, 0.03, 0.07), [0x8a6440, 0x9a7048, 0x7b5a3a][i], { y: i * 0.035, z: (i - 1) * 0.02 })), part(Box(0.02, 0.12, 0.09), 0xd6b47a, { y: 0.03 })); // peça de construção: amarrado de tábuas
const sackGeo = c => merge(part(Sph(0.06), c, { sy: 0.9 }), part(Cyl(0.018, 0.03, 0.04, 6), 0xa58a5a, { y: 0.06 }));          // o resto: saquinho na cor do ícone
const heldCache = {};
function heldObject(id) { // modelinho do item (cacheado por id); a tocha vem acesa
  if (id === 'torch') { const t = buildTorch(); t.scale.setScalar(0.55); t.rotation.x = -0.45; t.position.set(0, -0.12, -0.15); const g = new THREE.Group(); g.add(t); return g; }
  heldCache[id] ??= HELD_GEO[id]?.() ?? (['place', 'raft'].includes(ITEMS[id]?.kind) ? placeBundle() : sackGeo(new THREE.Color(ICONS[id]?.[1] ?? '#c9a26a').getHex()));
  const m = new THREE.Mesh(heldCache[id], mat); m.castShadow = true; return m;
}
const heldObj = new THREE.Group(); heldObj.position.set(-0.05, 0.08, -0.06); heldObj.rotation.set(0.2, 0.6, 0.1); heldObj.scale.setScalar(0.7); hand.add(heldObj);
let heldObjKey = '';
function updateHeldObj(slot) {
  const it = slot && ITEMS[slot.id], key = it && !it.tool && !heldFishKey ? slot.id : '';
  if (key === heldObjKey) return;
  heldObjKey = key; heldObj.clear();
  if (key) heldObj.add(heldObject(key));
}
function updateHeldFish(slot) {
  const m = slot && /^(\w+)_(raw|cooked)$/.exec(slot.id), key = m && FISH_MODEL[m[1]] ? slot.id : '';
  if (key === heldFishKey) return;
  heldFishKey = key; heldFish.clear();
  if (!key) return;
  const c = FISH_MODEL[m[1]].clone(true);
  if (m[2] === 'cooked') c.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.setRGB(0.62, 0.42, 0.26); } });
  heldFish.add(c);
}

// ============ caranguejos (fogem de você; chegue devagar) ============
const crabs = [];
let crabTpl = null;
const crabFallback = new THREE.Mesh(merge(part(new THREE.SphereGeometry(0.16, 8, 5), 0xc8452c, { y: 0.1, sy: 0.55 }), part(new THREE.SphereGeometry(0.06, 6, 4), 0xd85a3a, { x: 0.17, y: 0.12, z: 0.08 }), part(new THREE.SphereGeometry(0.06, 6, 4), 0xd85a3a, { x: 0.17, y: 0.12, z: -0.08 })), mat);
loadModel('assets/meshy/crab.glb', 0.38, m => { crabTpl = m; for (const c of crabs) { scene.remove(c.obj); c.obj = crabTpl.clone(); scene.add(c.obj); OVERWORLD.push(c.obj); } }, { anyAxis: true });
function placeCrab(c) {
  const nearSunset = crabs.indexOf(c) < 7;
  for (let k = 0; k < 60; k++) {
    const a = nearSunset ? 2.45 + (Math.random() - 0.5) * 0.35 : Math.random() * 6.283, cs = Math.cos(a), sn = Math.sin(a);
    let d = 40; while (d < 230 && heightAt(cs * d, sn * d) > SEA + 0.15) d += 0.5;
    const back = 1 + Math.random() * 7, x = cs * (d - back), z = sn * (d - back);
    if (heightAt(x, z) > SEA + 0.15 && heightAt(x, z) < SEA + 3 && !onDock(x, z)) { Object.assign(c, { x, z, dir: Math.random() * 6.283, t: 0, hidden: 0 }); return; }
  }
}
for (let i = 0; i < 14; i++) { const c = { obj: crabFallback.clone() }; crabs.push(c); placeCrab(c); scene.add(c.obj); OVERWORLD.push(c.obj); }
function updateCrabs(dt) {
  if (inCave) return;
  for (const c of crabs) {
    if (c.hidden > 0) { c.hidden -= dt; c.obj.visible = false; if (c.hidden <= 0) placeCrab(c); continue; }
    const dp = Math.hypot(P.x - c.x, P.z - c.z);
    if (dp > 90) continue;
    c.obj.visible = true;
    const sneaking = !down('sprint') && Math.hypot(P.vx || 0, P.vz || 0) < 0.1;
    const scared = dp < (down('sprint') ? 7 : 3.2);
    let speed = 0.5;
    if (scared) { c.dir = Math.atan2(c.x - P.x, c.z - P.z) + Math.sin(c.t * 3) * 0.6; speed = 2.6; }
    else if ((c.t -= dt) <= 0) { c.t = 1 + Math.random() * 2.5; c.dir += (Math.random() - 0.5) * 2.5; speed = Math.random() < 0.3 ? 0 : 0.5; }
    const nx = c.x + Math.sin(c.dir) * speed * dt, nz = c.z + Math.cos(c.dir) * speed * dt, h = heightAt(nx, nz);
    if (h > SEA + 0.05 && h < SEA + 3.2) { c.x = nx; c.z = nz; } else c.dir += Math.PI * 0.7;
    c.obj.position.set(c.x, heightAt(c.x, c.z) + Math.abs(Math.sin(performance.now() / 70)) * 0.02 * (speed > 0 ? 1 : 0), c.z);
    c.obj.rotation.y = c.dir + Math.PI / 2; // anda de lado
  }
}
function catchCrab(c) {
  if (inv.add('crab_raw', 1)) return bad('Inventário cheio');
  feedAdd('crab_raw', 1); flyObjToHand(c.obj.clone()); c.hidden = 60 + Math.random() * 60;
  flags.add('crab'); gainXp(8); gainSkill('gather', 4); SFX.pick(); invDirty = true;
}

// ============ caverna ============
function setCaveMode(on) {
  inCave = on;
  caveGroup.visible = on;
  CAVE_CHUNKS.forEach(im => { im.visible = on; });
  for (const o of [...OVERWORLD, ocean]) o.visible = !on;
  grass.visible = !on && settings.grass;
  sun.castShadow = !on && settings.shadows;
  renderer.toneMappingExposure = on ? 0.85 : 0.6;
  if (!on) hemi.groundColor.setHex(0x6b6440);
  cancelFishing(); harvest.node = null;
}
function fadeFlash() { const f = $('#fade'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 80); }
function enterCave() {
  Object.assign(outside, { x: P.x, z: P.z, yaw: P.yaw });
  setCaveMode(true); fadeFlash();
  Object.assign(P, { x: W.CAVE_ENTRY.x, z: W.CAVE_ENTRY.z, y: W.caveFloor(W.CAVE_ENTRY.x, W.CAVE_ENTRY.z), vy: 0, yaw: 0, pitch: -0.05 });
  flags.add('enter_cave'); noise(1.2, 120, 0.5, 0.15);
  toast('Caverna da Serra do Norte', 'good');
}
function exitCave() {
  setCaveMode(false); fadeFlash();
  // sai sempre na boca da caverna, de costas para a serra
  const m = W.CAVE.mouth, dx = m.x - W.RIDGE.x, dz = m.z - W.RIDGE.z, l = Math.hypot(dx, dz), x = m.x + dx / l * 6, z = m.z + dz / l * 6;
  Object.assign(P, { x, z, y: heightAt(x, z), vy: 0, yaw: Math.atan2(-dx, -dz) });
}

// ============ tempo / clima ============
const day = () => Math.floor(clock / 24) + 1;
const WX = createWeather(scene); // chuva/raios (o tipo do tempo vem de L.weatherAt)
const PAL = {
  hor: { day: new THREE.Color(0xbfdcea), dusk: new THREE.Color(0xf0a070), night: new THREE.Color(0x0c1626), cloud: new THREE.Color(0xa7b3ba) },
  zen: { day: new THREE.Color(0x2f6fbf), dusk: new THREE.Color(0x4a5f8f), night: new THREE.Color(0x040910), cloud: new THREE.Color(0x7d8c96) },
  cloud: { day: new THREE.Color(0xffffff), dusk: new THREE.Color(0xffb48a), night: new THREE.Color(0x26324a) },
};
const skyC = new THREE.Color(), zenC = new THREE.Color(), cloudC = new THREE.Color(), sunDir = new THREE.Vector3();
function updateSky() {
  const h = clock % 24, a = (h - 6) / 12 * Math.PI, sy = Math.sin(a), light = smooth(-0.12, 0.25, sy);
  const k = WX.state.dark, flash = WX.state.flash; // 0 limpo .. 0,85 tempestade
  const duskK = sy > -0.25 && sy < 0.35 ? (1 - Math.abs(sy - 0.04) / 0.32) * (0.85 - 0.5 * k) : 0;
  skyC.copy(PAL.hor.night).lerp(_c.copy(PAL.hor.day).lerp(PAL.hor.cloud, k).multiplyScalar(1 - 0.5 * smooth(0.5, 0.85, k)), light).lerp(PAL.hor.dusk, Math.max(0, duskK));
  zenC.copy(PAL.zen.night).lerp(_c.copy(PAL.zen.day).lerp(PAL.zen.cloud, k).multiplyScalar(1 - 0.55 * smooth(0.5, 0.85, k)), light).lerp(PAL.zen.dusk, Math.max(0, duskK) * 0.6);
  cloudC.copy(PAL.cloud.night).lerp(PAL.cloud.day, light).lerp(PAL.cloud.dusk, Math.max(0, duskK)).multiplyScalar(1 - 0.7 * k);
  if (flash > 0) { skyC.lerp(_c.setHex(0xdfe8ff), flash * 0.6); zenC.lerp(_c.setHex(0xb8c8ff), flash * 0.5); }
  scene.fog.color.copy(skyC);
  sunDir.set(Math.cos(a), sy, 0.35).normalize();
  const su = SKY.sky.material.uniforms;
  su.sunPosition.value.copy(sunDir); su.turbidity.value = 1.8 + 9 * k; su.rayleigh.value = 3.2 - 0.4 * k;
  SKY.sky.visible = (light > 0.02 || sy > -0.3) && k < 0.45; // tempo fechado: céu vira o cinza da neblina
  SKY.stars.material.opacity = (1 - light) * 0.95; SKY.stars.position.copy(camera.position);
  SKY.clouds.position.set(camera.position.x, 0, camera.position.z);
  for (const c of SKY.clouds.children) { c.material.color.copy(cloudC); c.material.opacity = 0.75 + 0.22 * k; }
  const lightDir = sy > 0 ? sunDir : _v.copy(sunDir).negate(); // à noite a luz direcional vira "lua"
  sun.position.set(P.x + lightDir.x * 150, P.y + Math.max(0.25, lightDir.y) * 150, P.z + lightDir.z * 150);
  sun.target.position.set(P.x, P.y, P.z);
  sun.intensity = sy > 0 ? 3.8 * light * (1 - 0.92 * k) : 0.5 * (1 - 0.6 * k); // à noite: luar azulado legível
  sun.color.setHex(sy > 0 ? (duskK > 0.3 ? 0xffc58a : 0xfff1dc) : 0x9bb4ff);
  hemi.intensity = 0.34 + 0.88 * light * (1 - 0.4 * k) + flash * 2.2;
  hemi.color.copy(zenC).lerp(skyC, 0.5);
  const wu = V.waterUniforms;
  wu.uSunDir.value.copy(sy > 0 ? sunDir : lightDir); wu.uSunColor.value.copy(sun.color);
  wu.uHorizon.value.copy(skyC); wu.uZenith.value.copy(zenC); wu.uFogColor.value.copy(skyC); wu.uDay.value = Math.max(light * (1 - 0.5 * k), 0.08); // mar escurece com o tempo fechado
  V.grassUniforms.uLight.value.copy(sun.color).multiplyScalar(sun.intensity * 0.36);
  V.grassUniforms.uAmb.value.copy(hemi.color).multiplyScalar(hemi.intensity * 0.4);
  seaMat.uniforms.uOffset.value.set(camera.position.x, camera.position.z);
  if (inCave) {
    scene.fog.color.setHex(0x06080b); scene.fog.near = 3; scene.fog.far = 36; scene.background = scene.fog.color;
    sun.intensity = 0; hemi.intensity = 0.55; hemi.color.setHex(0x5a6a88); hemi.groundColor.setHex(0x2a2018);
    wu.uHorizon.value.setHex(0x0a1014); wu.uZenith.value.setHex(0x05080a); wu.uFogColor.value.setHex(0x06080b); wu.uDay.value = 0.35;
    SKY.sky.visible = SKY.stars.visible = SKY.clouds.visible = false;
  } else { scene.fog.near = 200 - 140 * WX.state.rain; scene.fog.far = 1450 - 1050 * WX.state.rain; scene.background = k < 0.45 ? null : scene.fog.color; } // chuva fecha o horizonte
  // debaixo d'água: neblina azul-esverdeada curta (a máscara deixa ver mais longe)
  const wc = !inCave && waterAt(camera.position.x, camera.position.z), under = !!wc && camera.position.y < (swim.on ? swim.surf : wc.surface) - 0.03;
  wu.uUnder.value = under ? 1 : 0; wu.uFogNear.value = under ? 0.5 : scene.fog.near; wu.uFogFar.value = under ? (inv.count('mask') ? 55 : 24) : scene.fog.far;
  if (under) { scene.fog.color.setHex(inv.count('mask') ? 0x1f8c98 : 0x135f6e); scene.fog.near = 0.5; scene.fog.far = wu.uFogFar.value; scene.background = scene.fog.color; wu.uFogColor.value.copy(scene.fog.color); }
  $('#underwater').classList.toggle('on', under);
  updateFireLights(1 - light);
  return light;
}

// ============ câmera (1ª / 3ª pessoa) ============
function placeCamera() {
  const sx = (Math.random() - 0.5) * shake * 0.03, sy = (Math.random() - 0.5) * shake * 0.03;
  camera.rotation.set(P.pitch + sx, P.yaw + sy, 0);
  if (settings.view !== 'third') camera.position.copy(EYE);
  else { // atrás e um pouco à direita do ombro; encurta se bater no chão ou no teto
    const cp = Math.cos(P.pitch), fx = -Math.sin(P.yaw) * cp, fy = Math.sin(P.pitch), fz = -Math.cos(P.yaw) * cp, rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    let d = 3.4, x, y, z;
    for (; d > 0.5; d -= 0.15) {
      x = EYE.x - fx * d + rx * 0.45; y = EYE.y + 0.3 - fy * d; z = EYE.z - fz * d + rz * 0.45;
      if (y > (inCave ? W.caveFloor(x, z) : groundAt(x, z)) + 0.3 && (!inCave || y < W.caveCeil(x, z) - 0.3)) break;
    }
    if (swim.on && !swim.under) y = Math.max(y, swim.surf + 0.45); // boiando: câmera não fica na linha d'água
    camera.position.set(x, y, z);
  }
  camera.updateMatrixWorld();
}

// ============ personagem (3ª pessoa agora, jogadores remotos no multiplayer) ============
preloadCharacter();
const myLook = () => ({ ...DEFAULT_LOOK, ...settings.look }); // aparência escolhida no editor (Personagem)
function bakeFPArm() { // troca o braço de primitivas pelo braço do próprio personagem (mesma roupa e pele)
  const handle = UP.clone().applyEuler(new THREE.Euler(-0.2, 0, 0.35)).applyQuaternion(new THREE.Quaternion().setFromEuler(ARM_ROT).invert()); // cabo do machado no referencial do braço
  const b = firstPersonArm(handle, myLook()); // mão do KayKit é uma luva só: mesma malha em punho e aberta
  if (!b) return;
  for (const m of [armFist, armOpen]) { m.geometry.dispose(); m.geometry = b.geometry; m.material = b.material; }
  armLMesh.geometry = b.geometry; armLMesh.material = b.material;
  fpFromModel = true;
}
whenCharacterReady(bakeFPArm);
const player = createCharacter(myLook()); scene.add(player.root);
recolorArms({ skin: myLook().skin ?? '#ffcaa3', shirt: myLook().cloth ?? '#0b7a62' });
// jogadores remotos (modo online): personagem + nome flutuante; a posição chega 10x/s e é suavizada a cada quadro
const remotes = new Map(); // id -> { ch, msg, tool, tag, name }
function nameTag(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d'); g.font = '600 44px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(500, g.measureText(text).width + 48); g.fillStyle = 'rgba(15,18,14,.62)'; g.beginPath(); g.roundRect(256 - w / 2, 14, w, 68, 34); g.fill();
  g.fillStyle = '#f4f1ea'; g.fillText(text, 256, 49);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  sp.scale.set(1.6, 0.3, 1); sp.position.y = 2.15; sp.renderOrder = 10; return sp;
}
function remotePlayer(id, msg, name, look) {
  let r = remotes.get(id);
  if (!msg) { if (r) { scene.remove(r.ch.root); remotes.delete(id); } return; }
  if (!r) { const ch = createCharacter({ ...DEFAULT_LOOK, ...look }); scene.add(ch.root); r = { ch, tool: null, look: JSON.stringify(look ?? null) }; remotes.set(id, r); ch.applyState(msg); }
  else if (look && JSON.stringify(look) !== r.look) { r.look = JSON.stringify(look); r.ch.setLook({ ...DEFAULT_LOOK, ...look }); r.tool = undefined; } // trocou a aparência no editor
  const pos = r.ch.root.position.clone(), yaw = r.ch.root.rotation.y;
  r.ch.applyState(msg); r.ch.root.position.copy(pos); r.ch.root.rotation.y = yaw; r.msg = msg; // posição: suavizada no updateRemotes
  if ((msg.t ?? null) !== r.tool) { r.tool = msg.t ?? null; r.ch.setTool(r.tool ? (TOOL_MODEL[r.tool]?.clone() ?? new THREE.Mesh(VM[r.tool], mat)) : null, TOOL_FIT[r.tool]?.len ?? 0.75); }
  if (name && name !== r.name) renameRemote(id, name);
}
function renameRemote(id, name) {
  const r = remotes.get(id); if (!r) return;
  if (r.tag) { r.ch.root.remove(r.tag); r.tag.material.map.dispose(); }
  r.name = name; r.tag = nameTag(name); r.ch.root.add(r.tag);
}
function updateRemotes(dt) {
  const k = 1 - Math.exp(-dt * 12);
  for (const r of remotes.values()) {
    const p = r.msg.p; r.ch.root.position.lerp(_v.set(p[0], p[1], p[2]), k);
    let dy = p[3] - r.ch.root.rotation.y; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI; r.ch.root.rotation.y += dy * k;
    r.ch.update(dt);
  }
}
let lastPX = P.x, lastPZ = P.z, pSpeed = 0, charTool, bodyYaw = P.yaw;
function updatePlayerModel(dt, it) {
  const third = settings.view === 'third';
  player.root.visible = third; hand.visible = !third && !rest.on;
  const sp = Math.hypot(P.x - lastPX, P.z - lastPZ) / Math.max(dt, 1e-3); lastPX = P.x; lastPZ = P.z;
  pSpeed += (Math.min(sp, 12) - pSpeed) * Math.min(1, dt * 10);
  const tool = swim.on ? null : it?.tool ?? null; // nadando, a ferramenta vai para as costas (some)
  const held = swim.on ? null : tool ?? (it ? heldSlot().id : null); // 3ª pessoa: ferramenta ou o modelinho do item
  if (held !== charTool) { charTool = held; player.setTool(!held ? null : tool ? (TOOL_MODEL[tool]?.clone() ?? new THREE.Mesh(VM[tool], mat)) : heldObject(held), tool ? TOOL_FIT[tool]?.len ?? 0.75 : 0.25); }
  Object.assign(player.state, { speed: pSpeed, ground: P.ground, swim: swim.on, under: swim.under, swing: swingT, pick: anim.reach, tool, charge: fishing.state === 'charging' ? fishing.power : 0,
    action: rest.on ? 'rest' : anim.eat < 1 ? 'eat' : tool === 'rod' && fishing.active ? 'fish' : 'idle' });
  if (rest.on) player.root.position.set(rest.s.x, heightAt(rest.s.x, rest.s.z) + 0.62, rest.s.z);
  else player.root.position.set(P.x, swim.on ? P.y - 0.5 : P.y, P.z);
  // 3ª pessoa: o corpo vira para onde anda (sem "moonwalk" de lado/de costas); golpeando, pescando ou parado, olha para a mira
  const ix = (down('right') ? 1 : 0) - (down('left') ? 1 : 0), iz = (down('forward') ? 1 : 0) - (down('back') ? 1 : 0);
  const free = third && (ix || iz) && !rest.on && swingT >= 1 && !fishing.active && !(swim.on && swim.under);
  const want = free ? P.yaw - Math.atan2(ix, iz) : P.yaw;
  let dy = want - bodyYaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
  bodyYaw += dy * Math.min(1, dt * (free ? 10 : 16));
  player.root.rotation.y = third ? bodyYaw : P.yaw;
  player.update(dt);
  updateRemotes(dt);
}

// ============ resgate: navio responde ao farol ============
const rescue = { on: false, t: 0, ship: null, fx: 1, fz: 0 };
function startRescue(silent = false) {
  if (!silent) { flags.add('rescue'); gainXp(150); SFX.catch(); toast('O Farol está aceso! 🗼 Uma luz responde no horizonte…', 'gain'); }
  if (rescue.ship) return;
  const ship = new THREE.Mesh(merge(
    part(Box(11, 2.6, 3.6), 0x5a3d26, { y: 0.7 }), part(Cone(1.8, 3.2, 4), 0x5a3d26, { x: 7.1, y: 0.7, rz: -Math.PI / 2, ry: Math.PI / 4 }), part(Box(10.6, 0.25, 3.3), 0x8a6a45, { y: 2.05 }),
    part(Cyl(0.18, 0.24, 12, 6), 0x6b4a2f, { x: 1, y: 8 }), part(Box(0.12, 6.5, 5.2), 0xf1ece0, { x: 1.3, y: 8.5, ry: Math.PI / 2 }),
    part(Cyl(0.15, 0.2, 9, 6), 0x6b4a2f, { x: -3.2, y: 6.3 }), part(Box(0.12, 4.8, 4), 0xf1ece0, { x: -2.9, y: 7, ry: Math.PI / 2 }), part(Box(1.6, 1, 0.05), 0xc8402f, { x: -3.2, y: 11.2 })), mat);
  ship.castShadow = true;
  const l = Math.hypot(W.LIGHTHOUSE.x, W.LIGHTHOUSE.z);
  Object.assign(rescue, { on: !silent, t: silent ? 40 : 0, ship, fx: W.LIGHTHOUSE.x / l, fz: W.LIGHTHOUSE.z / l });
  scene.add(ship); OVERWORLD.push(ship);
}
function updateRescue(dt) {
  if (!rescue.ship) return;
  rescue.t += dt;
  const k = Math.min(1, rescue.t / 35), d = 700 - 450 * (1 - (1 - k) ** 2), x = rescue.fx * d, z = rescue.fz * d, now = V.shared.uTime.value;
  rescue.ship.position.set(x, SEA - 0.5 + V.waveHeight(x, z, now) * 0.5, z);
  rescue.ship.rotation.set(Math.sin(now * 0.8) * 0.03, Math.atan2(rescue.fz, -rescue.fx), Math.sin(now * 0.6) * 0.04);
  if (k >= 1 && rescue.on) { rescue.on = false; showEnding(); }
}
function showEnding() {
  const lv = Object.values(skills).reduce((a, s) => a + s.lv, 0);
  $('#endStats').innerHTML = [[day(), 'Dias na ilha'], [prog.level, 'Nível'], [lv, 'Níveis de habilidade'], [`${discovered.size}/${LANDMARKS.length}`, 'Lugares']]
    .map(([v, k]) => `<div><b>${v}</b><small>${k}</small></div>`).join('');
  $('#ending').hidden = false; openPanel = 'ending'; document.body.classList.add('ui');
  if (locked) document.exitPointerLock();
}
$('#bEndContinue').onclick = () => { $('#ending').hidden = true; openPanel = null; document.body.classList.remove('ui'); if (!DEBUG) lock(); };

// ============ habilidades: XP + HUD ============
const skillHud = new Map();
function gainSkill(id, amount) {
  const ups = L.addSkillXp(skills, id, amount), d = L.SKILLS[id];
  let e = skillHud.get(id);
  if (!e) {
    const el = document.createElement('div'); el.className = 'sk'; el.style.setProperty('--c', d.color);
    el.innerHTML = `<span class="si">${d.icon}</span><div class="sb"><div class="st"><b>${d.name}</b><span class="sl"></span><span class="sg"></span></div><div class="sbar"><i></i></div></div>`;
    $('#skillHud').prepend(el); e = { el, t: 0, gain: 0 }; skillHud.set(id, e);
  }
  e.gain = (e.t > 0 ? e.gain : 0) + amount; e.t = 3.5; e.el.classList.remove('out');
  const sk = skills[id], max = sk.lv >= L.SKILL_MAX;
  e.el.querySelector('.sl').textContent = `Nv ${sk.lv}`; e.el.querySelector('.sg').textContent = `+${e.gain}`;
  e.el.querySelector('.sbar i').style.width = max ? '100%' : `${(sk.xp / L.skillXpToNext(sk.lv) * 100).toFixed(0)}%`;
  if (ups) {
    e.el.classList.remove('up'); void e.el.offsetWidth; e.el.classList.add('up'); e.t = 5;
    SFX.catch(); toast(`${d.icon} ${d.name} nível ${sk.lv}! ${d.perk(sk.lv)}`, 'gain');
  }
  if (openPanel === 'inv') renderInventory();
}
function updateSkillHud(dt) { for (const [k, e] of skillHud) { e.t -= dt; if (e.t < 0.4) e.el.classList.add('out'); if (e.t < 0) { e.el.remove(); skillHud.delete(k); } } }

// ============ loop principal ============
let lastT = performance.now(), slowT = 0, saveObjT = 0;
function update(dt) {
  clock += dt * 24 / DAY_SECONDS;

  if (rest.on) { updateRest(dt); updatePlayerModel(dt, null); updateParticles(dt); updateFlyers(dt); updateCrabs(dt); const light = updateSky(); ambient(dt, light > 0.4); if ((saveObjT -= dt) <= 0) { saveObjT = 0.25; checkObjectives(); } updateHUD('', false, 0); return; }

  // --- jangada: física e carregar quem está em cima ---
  if (raft && !inCave) {
    const standing = onRaftAt(P.x, P.z) && P.y <= SEAF.deckY + 0.7, px = raft.x, pz = raft.z, pyaw = raft.yaw;
    const res = RF.step(raft, dt, { paddle: raftPaddle, wind: RF.windAt(clock), current: CURRENT, isLand: (x, z) => heightAt(x, z) > SEA - 0.2 || Math.hypot(x, z) > 1400 }); // mar aberto até ~1,4 km (a estação fica a 1,1 km)
    raftPaddle = null;
    if (res.grounded && Math.hypot(raft.vx, raft.vz) === 0 && raft.sail.open) hudHint = 'Encalhou — reme para trás ou recolha a vela';
    if (raft.sail.open && res.moved) { raftSailDist += res.moved; if (raftSailDist > 100) flags.add('sail_100'); }
    if (standing) { // gira e move o jogador junto: sem escorregar nem tremer
      const dyaw = raft.yaw - pyaw, rx = P.x - px, rz = P.z - pz, c = Math.cos(dyaw), sn = Math.sin(dyaw);
      P.x = raft.x + c * rx + sn * rz; P.z = raft.z - sn * rx + c * rz; P.yaw += dyaw;
    }
  }
  SEAF.updateRaft(inCave ? null : raft, V.shared.uTime.value, dt);

  // --- movimento (a pé ou nadando) ---
  let ix = (down('right') ? 1 : 0) - (down('left') ? 1 : 0), iz = (down('forward') ? 1 : 0) - (down('back') ? 1 : 0);
  const moving = ix || iz;
  const wNow = inCave ? null : waterAt(P.x, P.z);
  const swimming = !!wNow && !onDock(P.x, P.z) && !onRaftAt(P.x, P.z) && wNow.surface - groundAt(P.x, P.z) > 1.25;
  if (swimming && !swim.on) { SFX.splash(); ripple(P.x, wNow.surface, P.z); }
  swim.on = swimming;
  const sprinting = moving && down('sprint') && iz > 0 && stats.stamina > 1;
  const gh = groundAt(P.x, P.z), inWater = inCave ? !!W.caveWater(P.x, P.z) : gh < SEA - 0.3;
  let speed = (swimming ? (sprinting ? 3.6 : 2.5) * L.PERK.swimSpeed(skills.swimming.lv) : (sprinting ? 7.5 : 4.6) * (inWater ? 0.55 : 1)) * (buffs.swift ? 1.15 : 1);
  if (moving) {
    const l = Math.hypot(ix, iz); ix /= l; iz /= l;
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
    let mx = (-sy * iz + cy * ix) * speed * dt, mz = (-cy * iz - sy * ix) * speed * dt;
    // fora da caverna dá para nadar em volta da ilha; longe demais a correnteza segura
    const ok = inCave ? (x, z) => W.caveWalkable(x, z) && !(W.caveWater(x, z)?.depth > 1.3) : (x, z) => (onDock(x, z) || onRaftAt(x, z) || Math.hypot(x, z) < 285 || W.nearIsle(x, z)) && !W.fallsSolid(x, z, P.y);
    if (!swimming && !inCave) { const g = (heightAt(P.x + mx, P.z + mz) - gh) / (Math.hypot(mx, mz) || 1); if (g > 0.75) { const k = stats.stamina > 1 ? Math.max(0.35, 1 - (g - 0.75) * 0.9) : 0.12; mx *= k; mz *= k; stats.stamina = Math.max(0, stats.stamina - (5 + 10 * (g - 0.75)) * dt); stats.rest = 0; } } // paredão: escalar cansa e, sem fôlego, quase não sobe (a trilha é o caminho fácil); descer nunca trava
    if (ok(P.x + mx, P.z + mz)) { P.x += mx; P.z += mz; } else if (ok(P.x + mx, P.z)) P.x += mx; else if (ok(P.x, P.z + mz)) P.z += mz;
    if (swimming && (swim.dist += speed * dt) > 12) { swim.dist -= 12; gainSkill('swimming', L.SKILL_XP.swim); }
  }
  if (!inCave && !onRaftAt(P.x, P.z) && !W.nearIsle(P.x, P.z) && Math.hypot(P.x, P.z) > 272) bad('Correnteza forte — volte para a ilha'); // na jangada o limite é da própria jangada
  for (const n of nodes) {
    const r0 = COLLIDE[n.type];
    if (!r0 || n.dep != null || n.gone) continue;
    const dx = P.x - n.x, dz = P.z - n.z, r = r0 * n.s + 0.3, d2 = dx * dx + dz * dz;
    if (d2 < r * r && d2 > 1e-6) { const d = Math.sqrt(d2); P.x = n.x + dx / d * r; P.z = n.z + dz / d * r; }
  }
  if (!inCave) for (const [cx, cz, cr] of STATIC_COLLIDE) {
    const dx = P.x - cx, dz = P.z - cz, r = cr + 0.3, d2 = dx * dx + dz * dz;
    if (d2 < r * r && d2 > 1e-6) { const d = Math.sqrt(d2); P.x = cx + dx / d * r; P.z = cz + dz / d * r; }
  }
  if (!inCave) for (const s of structs) { // paredes, estacas e porta (aberta: só os batentes)
    if (!L.PIECES[s.type]?.edge || Math.abs(s.x - P.x) > 2.5 || Math.abs(s.z - P.z) > 2.5 || P.y > (s.y ?? 0) + 2.3) continue;
    const [x1, z1, x2, z2] = L.pieceSeg(s);
    const pts = s.type === 'doorway' && s.open ? [[x1, z1, x1, z1], [x2, z2, x2, z2]] : [[x1, z1, x2, z2]];
    for (const [a1, b1, a2, b2] of pts) {
      const dx = a2 - a1, dz = b2 - b1, t = dx || dz ? clamp(((P.x - a1) * dx + (P.z - b1) * dz) / (dx * dx + dz * dz), 0, 1) : 0;
      const cx = a1 + dx * t, cz = b1 + dz * t, ex = P.x - cx, ez = P.z - cz, d = Math.hypot(ex, ez), r = s.type === 'doorway' && s.open ? 0.5 : 0.42;
      if (d < r && d > 1e-6) { P.x = cx + ex / d * r; P.z = cz + ez / d * r; }
    }
  }
  const g = groundAt(P.x, P.z);
  if (swimming) {
    // boia na superfície (acompanha a onda); C mergulha, Espaço sobe, solto o corpo volta à tona
    swim.surf = wNow.kind === 'fresh' ? wNow.surface : wNow.surface + V.waveHeight(P.x, P.z, V.shared.uTime.value, wNow.depth);
    const top = swim.surf - 0.12;
    if (down('dive')) P.vy = -2.4; else if (down('jump')) P.vy = 2.6; else P.vy += ((top - P.y) * 7 - P.vy * 3) * dt;
    P.y = Math.min(Math.max(P.y + P.vy * dt, g + 0.3), top + 0.03);
    P.ground = false;
    swim.under = P.y + 0.25 < swim.surf - 0.04;
    swim.max = L.PERK.breath(skills.swimming.lv) * (inv.count('mask') ? 1.6 : 1) * (buffs.diver ? 1.5 : 1);
    if (swim.under) {
      swim.o2 = Math.max(0, swim.o2 - dt);
      if (swim.o2 <= 0) { stats.hp = Math.max(0, stats.hp - 9 * dt); bad('Sem ar — suba!'); }
    } else swim.o2 = Math.min(swim.max, swim.o2 + dt * 6);
    if (Math.hypot(P.x - W.REEF.x, P.z - W.REEF.z) < W.REEF.r * 1.6) flags.add('swim_reef');
  } else {
    swim.under = false; swim.o2 = Math.min(swim.max, swim.o2 + dt * 6);
    P.vy -= 22 * dt; P.y += P.vy * dt;
    if (P.y <= g) { P.y = g; P.vy = 0; P.ground = true; }
    if (down('jump') && P.ground && stats.stamina > 5) { P.vy = 7; P.ground = false; stats.stamina -= 5; }
    if (P.y > g + 0.3) P.ground = false;
    if (inCave) { const top = W.caveCeil(P.x, P.z) - 1.9; if (P.y > top) { P.y = Math.max(g, top); P.vy = Math.min(P.vy, 0); } }
  }

  // câmera + tremor
  shake = Math.max(0, shake - dt * 3);
  const bob = moving && P.ground ? Math.sin(performance.now() / (sprinting ? 90 : 130)) * 0.035 : 0;
  EYE.set(P.x, P.y + (swimming ? (swim.under ? 0.25 : 0.5) : 1.65) + bob, P.z); // boiando: olhos acima das ondas
  placeCamera();

  // --- sobrevivência ---
  L.tickStats(stats, dt, { sprinting, exerted: !!harvest.node || (swimming && moving), buffs }); L.tickBuffs(buffs, dt); discoverItems(); renderBuffs();
  if (stats.hp <= 0) respawn();

  // --- alvo e coleta ---
  target = findTarget();
  const it = heldItem();
  let ring = 0, prompt = '', promptBad = false; hudHint = '';
  atkCD = Math.max(0, atkCD - dt);
  tillSpot = !target && it?.tool === 'hoe' && !inCave && !swimming ? findTill() : null;
  if (tillSpot) { prompt = tillSpot.ok ? 'LMB — Arar a terra' : 'Não dá para arar aqui'; promptBad = !tillSpot.ok; }
  if (target?.kind === 'animal') {
    const a = target.a; prompt = `${a.def.name} · ♥ ${Math.ceil(a.hp)}/${a.def.hp}${ARMED(it) ? ' — LMB atacar' : ' — guarde isto da mão para atacar'}`;
    if (lmb && ARMED(it)) attack(a);
  } else if (target?.kind === 'node') {
    const n = target.node, def = NODES[n.type];
    if (def.tool) {
      if (L.canHarvest(def, heldSlot())) {
        prompt = `Segure LMB — ${def.verb} ${def.name}`;
        if (lmb) {
          if (harvest.node !== n) { harvest.node = n; harvest.t = 0; }
          harvest.t += dt; ring = harvest.t / SWING;
          if (harvest.t >= SWING) { harvest.t = 0; doHit(n); }
        } else harvest.node = null;
      } else { prompt = `${def.name} — precisa de ${ITEMS[def.tool].name}`; promptBad = true; harvest.node = null; }
    } else { prompt = `E — ${def.verb} ${def.name}`; harvest.node = null; }
  } else {
    harvest.node = null;
    if (target?.kind === 'water') { prompt = target.w.kind === 'fresh' ? 'E — Beber água doce' : 'Água salgada — não beba'; promptBad = target.w.kind !== 'fresh'; }
    if (target?.kind === 'struct') {
      if (target.s.type === 'campfire') [prompt, ring] = cookAt(dt);
      else if (target.s.type === 'fish_trap') prompt = target.s.catch?.length ? `E — Recolher armadilha (${target.s.catch.length}/${L.TRAP_CAP})` : 'Armadilha vazia — enche com o tempo';
      else if (target.s.type === 'plot') {
        const s = target.s, g = L.growth(s, clock);
        if (!s.crop) prompt = it?.kind === 'seed' ? `LMB — Plantar ${L.CROPS[ITEMS[heldSlot().id].crop].name}` : `${s.soil ? 'Terra arada' : 'Canteiro vazio'} — equipe uma semente na hotbar`;
        else prompt = g >= 1 ? `E — Colher ${L.CROPS[s.crop].name}` : `${L.CROPS[s.crop].name} crescendo · ${Math.floor(g * 100)}%`;
      } else if (target.s.type === 'lighthouse') {
        const s = target.s, b = L.BEACON[s.stage ?? 0];
        if (b) {
          prompt = `E — Reparar o Farol: ${b.name}`;
          const miss = L.skillMissing(b.skill, skills);
          hudHint = Object.entries(b.needs).map(([id, q]) => `${ITEMS[id].icon} ${Math.min(inv.count(id), q)}/${q}`).join('   ') + (miss ? `   ·   ${miss}` : '');
        } else prompt = s.lit ? 'O Farol está aceso' : L.isNight(clock) ? 'E — Acender o Farol' : 'Farol pronto — acenda-o à noite';
      } else if (target.s.type === 'hammock') prompt = 'E — Deitar na rede';
      else if (target.s.type === 'torch') prompt = 'Tocha de parede — X desmontar';
      else if (L.PIECES[target.s.type]) { // peça da base: vida, porta, conserto, desmontar
        const s = target.s, P0 = L.PIECES[s.type], hurt = P0.hp && s.hp < P0.hp;
        prompt = `${ITEMS[s.type].name}${P0.hp ? ` · ${Math.ceil(s.hp)}/${P0.hp}` : ''} — ${s.type === 'doorway' ? `E ${s.open ? 'fechar' : 'abrir'}${hurt ? ' · R consertar' : ''}` : hurt ? `E consertar (1 ${ITEMS[P0.repair].name})` : 'X desmontar'}`;
        if (hurt) hudHint = `${ITEMS[P0.repair].name}: ${inv.count(P0.repair)} · X desmonta e devolve a peça`;
      }
      else prompt = L.isNight(clock) ? 'E — Dormir até o amanhecer' : 'Abrigo — de noite, durma aqui (E)';
    }
    if (target?.kind === 'raft') {
      const p = target.part;
      if (p.type === 'campfire') [prompt, ring] = cookAt(dt);
      else prompt = { sail: raft.sail.open ? 'E — Recolher a vela' : 'E — Abrir a vela', anchor: raft.anchored ? 'E — Recolher a âncora' : 'E — Lançar a âncora', raft_chest: 'E — Abrir o baú', net: 'Rede de coleta — pega sozinha o que flutua perto', purifier: p.cups ? `E — Beber água destilada (${p.cups}/3)` : 'Purificador destilando…' }[p.type];
      if (p.type === 'sail') hudHint = 'R — apontar a vela para onde você olha · X — desmontar';
    }
    if (target?.kind === 'portal') prompt = `E — ${inCave ? 'Sair da caverna' : 'Entrar na caverna'}`;
    if (target?.kind === 'crab') prompt = 'E — Pegar Caranguejo';
    if (target?.kind === 'drop') prompt = `E — Pegar ${target.d.item === 'wood' ? 'Tora' : ITEMS[target.d.item].name} (${target.d.qty})`;
  }
  if (target?.kind !== 'struct' && !(target?.kind === 'raft' && target.part.type === 'campfire')) cook.t = 0;

  // --- construção da jangada (fantasma na grade) ---
  updateRaftGhost(it);
  // --- construção (fantasma) ---
  for (const s of structs) if (s.type === 'fish_trap') { const b = s.obj.userData.buoy; b.position.y = SEA - s.obj.position.y + Math.sin(V.shared.uTime.value * 1.7 + s.x) * 0.05; }
  ghost.visible = it?.kind === 'place' && !fishing.active && !inCave && !swimming && !(heldSlot()?.id === 'campfire' && raftAim?.tile);
  if (!ghost.visible && tillSpot) { // enxada: mostra o quadrado que vai ser arado
    ghost.visible = true; ghost.userData.ok = false; ghost.scale.set(0.7, 1, 0.7); ghost.rotation.y = 0;
    ghost.position.set(tillSpot.x, heightAt(tillSpot.x, tillSpot.z) + 0.15, tillSpot.z); ghost.material.color.setHex(tillSpot.ok ? 0x8fd14f : 0xef6b5b);
  }
  pieceGhostFor(ghost.visible && (id => L.PIECES[id] || id === 'torch')(heldSlot()?.id) ? heldSlot().id : null);
  if (pieceGhost.obj) { // peça da base: fantasma do próprio modelo, encaixado na grade (tocha: na parede mirada)
    ghost.visible = false; pieceAim = heldSlot().id === 'torch' ? aimTorch() : aimPiece(heldSlot().id);
    if (heldSlot().id === 'torch') prompt = '';
    pieceGhost.obj.position.set(pieceAim.x, pieceAim.y, pieceAim.z); pieceGhost.obj.rotation.y = pieceAim.rot;
    pieceGhost.mat.color.setHex(pieceAim.ok ? 0x8fd14f : 0xef6b5b); ghost.userData.ok = pieceAim.ok;
    if (!prompt) { prompt = pieceAim.ok ? `LMB — Construir ${ITEMS[heldSlot().id].name}` : pieceAim.why; promptBad = !pieceAim.ok; }
  } else if (ghost.visible) {
    const x = P.x - Math.sin(P.yaw) * 3.5, z = P.z - Math.cos(P.yaw) * 3.5;
    const trap = heldSlot().id === 'fish_trap', wt = waterAt(x, z);
    const okSpot = (trap ? wt && wt.depth > 0.4 && wt.depth < 4 : !wt && W.slopeAt(x, z) < 0.35) && !nodes.some(n => n.dep == null && COLLIDE[n.type] && Math.hypot(n.x - x, n.z - z) < 2) && !structs.some(s => s.type !== 'floor' && Math.hypot(s.x - x, s.z - z) < 2.5);
    const big = heldSlot().id === 'shelter', mid = heldSlot().id === 'plot';
    ghost.scale.set(big ? 1.7 : mid ? 1.15 : 0.8, big ? 6 : 1, big ? 1.7 : mid ? 1.15 : 0.8);
    ghost.position.set(x, trap ? SEA + 0.05 : groundAt(x, z) + (big ? 0.9 : 0.15), z); ghost.rotation.y = ghostRot;
    ghost.material.color.setHex(okSpot ? 0x8fd14f : 0xef6b5b); ghost.userData.ok = okSpot;
  }

  // --- pesca ---
  updateFishing(dt, it);
  // --- mar: destroços e gancho ---
  if (!inCave) {
    const wv = RF.windAt(clock), wf = RF.forward(wv.angle);
    SEAF.updateFloat(dt, V.shared.uTime.value, P, { x: CURRENT.x + wf.x * 0.18 * wv.strength, z: CURRENT.z + wf.z * 0.18 * wv.strength });
    if (it?.tool !== 'hook' && SEAF.hook.state !== 'idle') SEAF.hook.cancel();
    camera.localToWorld(_hookHand.set(0.25, -0.25, -0.6));
    const hev = SEAF.updateHook(dt, V.shared.uTime.value, lmb && it?.tool === 'hook', _hookHand);
    if (hev === 'landed' || hev === 'attached') { SFX.splash(); ripple(SEAF.hook.state === 'hooked' ? SEAF.hook.item.x : _hookHand.x, SEA, SEAF.hook.state === 'hooked' ? SEAF.hook.item.z : _hookHand.z); }
    if (hev === 'attached') toast('Fisgou! Segure LMB para puxar 🪝', 'good');
    if (hev === 'caught') {
      const got = SEAF.hook.finish(); let lost = false;
      for (const [id, q] of Object.entries(got.items)) { const left = inv.add(id, q); if (q - left) feedAdd(id, q - left); if (left) lost = true; }
      if (lost) bad('Inventário cheio — parte afundou');
      SFX.pick(); invDirty = true; flags.add('hook_catch'); gainXp(L.XP.gather + (got.kind === 'crate' ? 15 : got.kind === 'barrel' ? 6 : 0)); gainSkill('gather', got.kind === 'barrel' || got.kind === 'crate' ? 8 : L.SKILL_XP.gather);
      const slot = heldSlot(); if (slot?.dur != null && --slot.dur <= 0) { inv.slots[sel] = null; toast('Gancho quebrou!', 'bad'); }
    }
    if (hev === 'back') SEAF.hook.finish();
    if (raft) for (const net of raft.parts.filter(q => q.type === 'net')) {
      const w = RF.toWorld(raft, net.i * RF.TILE, net.j * RF.TILE);
      for (const fl of SEAF.items.filter(f => !f.hooked && Math.hypot(f.x - w.x, f.z - w.z) < 2.6)) {
        const chest = raft.parts.find(q => q.type === 'raft_chest'), box = chest && Object.assign(new L.Inventory(12), { slots: chest.items });
        if (box) box.order = () => [...Array(12).keys()];
        let lost = false;
        for (const [id, q] of Object.entries(fl.items)) { const left = box ? box.add(id, q) : inv.add(id, q); if (left) lost = true; else feedAdd(id, q); }
        if (lost) bad('Rede cheia — esvazie o baú');
        SEAF.collect(fl); SFX.pick(); invDirty = true; gainSkill('gather', 2);
      }
    }
  }

  // --- visuais ---
  for (let i = wobbles.length - 1; i >= 0; i--) {
    const w = wobbles[i]; w.t += dt;
    if (w.t > 0.35 || w.n.dep != null) { placeNode(w.n); wobbles.splice(i, 1); } else placeNode(w.n, Math.sin(w.t * 40) * (NODES[w.n.type].tool === 'axe' ? 0.08 : 0.04) * (1 - w.t / 0.35));
  }
  updateParticles(dt); updateRings(dt); updateFallers(dt); updateJumpers(dt);
  updateFlyers(dt); updateHand(dt, it, bob); updateCrabs(dt); updatePlayerModel(dt, it);
  if (!inCave) SEA_LIFE.update(dt, camera.position, (x, y, z) => { ripple(x, y, z); burst(x, y + 0.2, z, 0xdff4ff, 10); }, P, lastLight);
  updateRescue(dt);
  for (const s of structs) if (s.obj?.userData.beam) { const b = s.obj.userData.beam; b.visible = L.isNight(clock) || clock % 24 < 6.5 || clock % 24 > 18; b.rotation.y += dt * 0.7; }
  for (const k in vmMesh) vmMesh[k].visible = it?.tool === k;
  updateHeldFish(heldSlot()); updateHeldObj(heldSlot());

  WX.update(dt, clock, camera.position, inCave || swim.under, (delay, power) => AMB?.thunder(delay, power));
  const light = updateSky();
  ambient(dt, light > 0.4);
  if (!inCave) { FAUNA.update(dt, camera.position, P, light, WX.state.rain); updateScenery(dt); }
  CRE.update(dt, { p: P, night: L.isNight(clock), inCave, base: baseCenter(), hurt: hurtBy, aggro: onAggro, bite: bitePiece });
  updateRaids();
  if (Math.hypot(P.x - grassAt.x, P.z - grassAt.z) > 10) refreshGrassClear(); // andou: recalcula as clareiras mais perto
  lastLight = light;

  // --- tarefas lentas ---
  if ((slowT -= dt) <= 0) {
    slowT = 0.5;
    const cx = Math.floor((P.x + 220) / 440 * EXP_N), cz = Math.floor((P.z + 220) / 440 * EXP_N);
    for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) if (a * a + b * b <= 30) { const i = cx + a, j = cz + b; if (i >= 0 && j >= 0 && i < EXP_N && j < EXP_N) explored[j * EXP_N + i] = 1; }
    for (const lm of LANDMARKS) if (!discovered.has(lm.id) && Math.hypot(P.x - lm.x, P.z - lm.z) < lm.r) { discovered.add(lm.id); flags.add('discover_' + lm.id); toast(`Descoberto: ${lm.name} ${lm.icon}`, 'good'); gainXp(L.XP.discover);
      if (lm.id === 'summit') { explored.fill(1); flags.add('saw_islands'); toast('Do alto dá para ver a ilha inteira — e outras ilhas no horizonte 🏝️', 'gain'); } }
    for (const n of nodes) if (n.dep != null && L.refreshNode(n, clock)) placeNode(n);
    for (const s of structs) if (s.type === 'plot') updateCrop(s);
    for (const s of structs) if (s.type === 'fish_trap') L.trapTick(s, clock, waterAt(s.x, s.z)?.kind ?? 'ocean');
    if (raft) for (const q of raft.parts) if (q.type === 'purifier') { q.t ??= clock; while (clock - q.t >= 1.5) { q.t += 1.5; q.cups = Math.min(3, (q.cups ?? 0) + 1); } }
    if (!inCave) { updateHM2(); for (const d of ISLE_DECOR) { const v = Math.hypot(P.x - d.I.x, P.z - d.I.z) < 1000; for (const o of d.objs) o.visible = v; } }
  }
  if ((saveObjT -= dt) <= 0) { saveObjT = 0.25; checkObjectives(); }

  updateHUD(prompt, promptBad, ring);
}

function updateFishing(dt, it) {
  fishing.tensionMul = L.PERK.fishTension(skills.fishing.lv) * (it?.tier === 2 ? 0.75 : 1); fishing.skill = skills.fishing.lv;
  if (swim.on && fishing.active) cancelFishing('Linha recolhida');
  if (fishing.active && it?.tool !== 'rod') cancelFishing('Linha recolhida');
  const sp = fishing.spot, usedBait = fishing.bait; // lido antes do update: eventos finais resetam o estado
  const ev = fishing.update(dt, lmb, clock);
  if (fishing.active && sp && fishing.state !== 'charging' && Math.hypot(P.x - sp.x, P.z - sp.z) > 28) cancelFishing('Linha recolhida (longe demais)');
  if (ev) {
    const slot = heldSlot();
    switch (ev.event) {
      case 'landed': ripple(sp.x, sp.surface, sp.z); SFX.splash(); break;
      case 'bite': ripple(sp.x, sp.surface, sp.z); SFX.bite(); addShake(0.15); break;
      case 'missed': toast('O peixe levou a isca e fugiu', 'bad'); break;
      case 'escaped': toast(`${ev.fish.name} escapou — a linha afrouxou`, 'bad'); break;
      case 'snap':
        SFX.snap(); addShake(0.5); toast('A linha arrebentou! Solte o botão quando a tensão subir', 'bad');
        if (slot) { slot.dur -= 3; if (slot.dur <= 0) { inv.slots[sel] = null; toast('Vara de pesca quebrou!', 'bad'); } invDirty = true; }
        break;
      case 'caught': {
        const id = ev.fish.id + '_raw';
        if (inv.add(id, 1)) { bad('Inventário cheio — você soltou o peixe'); break; }
        SFX.catch(); flags.add('catch'); feedAdd(id, 1);
        const kg = L.rollKg(ev.fish.id), rec = logFish(ev.fish.id, kg);
        toast(`Pegou: ${ITEMS[id].name} · ${kg} kg ${ev.fish.rare ? '★ rara' : ''}${rec.first ? ' · nova espécie no diário!' : rec.record ? ' · recorde!' : ''}`.trim(), 'gain');
        if (usedBait) flags.add('bait_catch');
        if (sp.depth >= L.DEEP) flags.add('deep_catch');
        gainXp(ev.fish.rare ? L.XP.rare : L.XP.catch); gainSkill('fishing', ev.fish.rare ? L.SKILL_XP.rare : L.SKILL_XP.catch);
        fishJump(ev.fish.id, bobber.position);
        ripple(bobber.position.x, sp.surface, bobber.position.z);
        catches.push({ x: sp.x, z: sp.z, kind: sp.kind }); if (catches.length > 40) catches.shift();
        if (slot) { slot.dur -= 1; if (slot.dur <= 0) { inv.slots[sel] = null; toast('Vara de pesca quebrou!', 'bad'); } }
        invDirty = true;
        break;
      }
    }
  }
  // visuais da pesca
  const st = fishing.state;
  castMarker.visible = st === 'charging';
  if (castMarker.visible) {
    const p = castTarget(), w = waterHere(p.x, p.z), ok = w && w.depth >= L.FISH_CFG.minDepth;
    castMarker.position.set(p.x, (w ? w.surface : groundAt(p.x, p.z)) + 0.05, p.z);
    castMarker.material.color.setHex(ok ? 0x8fd14f : 0xef6b5b);
  }
  const show = fishing.spot && ['flying', 'waiting', 'bite', 'reeling'].includes(st);
  bobber.visible = line.visible = !!show;
  if (!show) return;
  const now = performance.now() / 1000;
  if (st === 'flying') {
    const k = Math.min(1, fishing.t / L.FISH_CFG.flight);
    bobber.position.set(castFrom.x + (sp.x - castFrom.x) * k, castFrom.y + (sp.surface - castFrom.y) * k + Math.sin(k * Math.PI) * 3, castFrom.z + (sp.z - castFrom.z) * k);
  } else if (st === 'waiting') bobber.position.set(sp.x, sp.surface + 0.02 + Math.sin(now * 2) * 0.03, sp.z);
  else if (st === 'bite') bobber.position.set(sp.x, sp.surface - 0.12 - Math.abs(Math.sin(now * 22)) * 0.1, sp.z);
  else {
    const k = (fishing.progress - 0.25) / 0.75 * 0.7;
    bobber.position.set(sp.x + (P.x - sp.x) * k + Math.sin(now * 9) * 0.25 * fishing.tension, sp.surface - 0.05, sp.z + (P.z - sp.z) * k + Math.cos(now * 7) * 0.25 * fishing.tension);
  }
  // a boia acompanha as ondas do mar
  if (st !== 'flying' && sp.kind !== 'fresh') bobber.position.y += V.waveHeight(bobber.position.x, bobber.position.z, V.shared.uTime.value, sp.depth);
  rodTip.getWorldPosition(tipPos);
  const a = lineGeo.attributes.position, b = bobber.position;
  const sag = st === 'reeling' ? (1 - fishing.tension) * 0.8 : 1.2;
  for (let i = 0; i < LINE_N; i++) {
    const t = i / (LINE_N - 1);
    a.setXYZ(i, tipPos.x + (b.x - tipPos.x) * t, tipPos.y + (b.y - tipPos.y) * t - Math.sin(t * Math.PI) * sag, tipPos.z + (b.z - tipPos.z) * t);
  }
  a.needsUpdate = true;
}

function respawn() {
  if (inCave) setCaveMode(false);
  const shelter = structs.find(s => s.type === 'shelter');
  const p = shelter ?? W.SPAWN;
  Object.assign(P, { x: p.x + 1.5, z: p.z + 1.5, y: heightAt(p.x + 1.5, p.z + 1.5), vy: 0 });
  stats = { ...stats, hp: 60, food: Math.max(stats.food, 40), water: Math.max(stats.water, 40), stamina: 100 };
  clock += 6; cancelFishing(); CRE.calmAll();
  toast('Você desmaiou… e acordou ' + (shelter ? 'no abrigo' : 'na praia'), 'bad');
}

// ============ objetivos ============
function checkObjectives() {
  let changed = false;
  const ch0 = L.chapterOf(objIndex);
  while (objIndex < OBJECTIVES.length && L.objectiveDone(OBJECTIVES[objIndex], flags, inv)) {
    toast(`✔ ${OBJECTIVES[objIndex].text}`, 'good'); objIndex++; changed = true;
  }
  if (changed && objIndex < OBJECTIVES.length && L.chapterOf(objIndex) !== ch0) { const c = L.CHAPTERS[L.chapterOf(objIndex)]; toast(`📖 Capítulo ${L.chapterOf(objIndex) + 1}: ${c.name} — ${c.desc}`, 'gain'); }
  if (changed) { const el = $('#objective'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); SFX.craft(); }
}

// ============ HUD (só escreve no DOM quando muda) ============
const cache = new Map();
function setText(el, v) { if (cache.get(el) !== v) { cache.set(el, v); el.textContent = v; } }
function setStyle(el, k, v) { const key = el.id + k + (el.dataset.k ||= Math.random()); if (cache.get(key) !== v) { cache.set(key, v); el.style[k] = v; } }
// ---- vitais (anéis) + energia (barra que só aparece quando gasta) ----
const vitEls = ['hp', 'food', 'water'].map(k => { const r = $('#vitals .' + k); return { k, r, fg: r.querySelector('.fg'), b: r.querySelector('b'), last: -1, showT: 0 }; });
const stamEl = $('#stamina'), stamI = stamEl.querySelector('i');
const RING = 138.2;
// ---- bússola: faixa de graus desenhada uma vez, só translada ----
const PX_DEG = 3;
{
  const strip = $('#compassStrip'), names = { 0: 'N', 45: 'NE', 90: 'L', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
  let html = '';
  for (let d = -360; d <= 720; d += 15) {
    const x = (d + 360) * PX_DEG, n = ((d % 360) + 360) % 360;
    html += names[n] != null ? `<span class="c ${n === 0 ? 'n' : ''}" style="left:${x}px">${names[n]}</span><i class="big" style="left:${x}px"></i>` : `<i style="left:${x}px"></i>`;
  }
  strip.innerHTML = html;
}
let compassW = 0;
const measureCompass = () => { compassW = $('#compass').clientWidth; };
addEventListener('resize', measureCompass); measureCompass();
const markEls = new Map();
function updateCompass() {
  setStyle($('#compassMarks'), 'display', inCave ? 'none' : '');
  const heading = (((-P.yaw * 180 / Math.PI) % 360) + 360) % 360;
  setStyle($('#compassStrip'), 'transform', `translateX(${(compassW / 2 - (heading + 360) * PX_DEG).toFixed(1)}px)`);
  const marks = [];
  for (const lm of LANDMARKS) if (discovered.has(lm.id)) marks.push([lm.id, lm.x, lm.z, lm.icon]);
  if (!discovered.has('palms') && (flags.has('saw_islands') || flags.has('page:2'))) marks.push(['palms?', W.PALMS.x, W.PALMS.z, '❔']); // ilha avistada
  if (Math.hypot(P.x, P.z) > 240) marks.push(['home', 0, 60, '🏠']);                                                                  // caminho de casa
  if (raft && !onRaftAt(P.x, P.z)) marks.push(['raft', raft.x, raft.z, '🛶']);
  for (const s of structs) if (!L.PIECES[s.type] && s.type !== 'torch') marks.push([s.type + s.x.toFixed(1), s.x, s.z, STRUCT_ICON[s.type] ?? ITEMS[s.type]?.icon ?? '•']);
  const box = $('#compassMarks'), seen = new Set();
  for (const [key, x, z, icon] of marks) {
    seen.add(key);
    let el = markEls.get(key);
    if (!el) { el = document.createElement('div'); el.innerHTML = `${icon}<small></small>`; box.append(el); markEls.set(key, el); }
    const dx = x - P.x, dz = z - P.z, dist = Math.hypot(dx, dz);
    const rel = ((Math.atan2(dx, -dz) * 180 / Math.PI - heading + 540) % 360) - 180;
    const on = Math.abs(rel) < 92 && dist > 6;
    setStyle(el, 'display', on ? '' : 'none');
    if (on) { setStyle(el, 'transform', `translateX(${(compassW / 2 + rel * PX_DEG).toFixed(0)}px) translateX(-50%)`); setText(el.lastChild, Math.abs(rel) < 12 ? (dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(1)} km`) : ''); } // distância só do marcador mirado
  }
  for (const [k, el] of markEls) if (!seen.has(k)) { el.remove(); markEls.delete(k); }
}
// ---- feed de coleta (lado direito, agrupa o mesmo item) ----
const feed = new Map();
function feedAdd(id, q) {
  let e = feed.get(id);
  if (!e) {
    const el = document.createElement('div'); el.className = 'fe';
    el.innerHTML = `<span class="fi">${itemIcon(id, ITEMS[id].icon)}</span><span><span class="fq"></span> ${ITEMS[id].name}</span><span class="ft"></span>`;
    $('#feed').prepend(el);
    e = { el, qty: 0, t: 0 }; feed.set(id, e);
    if (feed.size > 6) { const [k, old] = feed.entries().next().value; old.el.remove(); feed.delete(k); }
  }
  e.qty += q; e.t = 3.2; e.el.classList.remove('out');
  e.el.querySelector('.fq').textContent = `+${e.qty}`;
  e.el.querySelector('.ft').textContent = `${inv.count(id)} no total`;
}
function updateFeed(dt) {
  for (const [k, e] of feed) { e.t -= dt; if (e.t < 0.4) e.el.classList.add('out'); if (e.t < 0) { e.el.remove(); feed.delete(k); } }
}
// ---- nome do item ao trocar de slot ----
let nameKey = '', nameTimer = 0;
function showItemName() {
  const s = inv.slots[sel], key = sel + ':' + (s?.id ?? '');
  if (key === nameKey) return;
  nameKey = key;
  const el = $('#itemName');
  el.textContent = s ? ITEMS[s.id].name + (ITEMS[s.id].dur ? `  ·  ${s.dur}/${ITEMS[s.id].dur}` : '') : '';
  el.classList.add('on'); clearTimeout(nameTimer); nameTimer = setTimeout(() => el.classList.remove('on'), 1600);
}

const hotEls = [];
for (let i = 0; i < HOTBAR; i++) { const d = document.createElement('div'); d.className = 'slot'; $('#hotbar').append(d); hotEls.push(d); }
function slotHTML(s, n) {
  if (!s) return n != null ? `<span class="n">${n}</span>` : '';
  const def = ITEMS[s.id];
  const dur = def.dur ? `<span class="d"><i style="width:${Math.round(s.dur / def.dur * 100)}%;background:${s.dur / def.dur < 0.25 ? 'var(--bad)' : 'var(--ok)'}"></i></span>` : '';
  return `${n != null ? `<span class="n">${n}</span>` : ''}${itemIcon(s.id, def.icon)}${s.qty > 1 ? `<span class="q">${s.qty}</span>` : ''}${dur}`;
}
const slotTitle = s => s ? `${ITEMS[s.id].name}${ITEMS[s.id].dur ? ` (${s.dur}/${ITEMS[s.id].dur})` : ''}` : 'Vazio';
function renderHotbar() {
  invDirty = false;
  hotEls.forEach((el, i) => { const s = inv.slots[i]; el.innerHTML = slotHTML(s, i + 1); el.className = 'slot' + (i === sel ? ' sel' : '') + (s ? ' ' + ITEMS[s.id].kind : ''); el.title = slotTitle(s); });
  showItemName();
  if (openPanel === 'inv') renderInventory();
}

const pEl = $('#prompt'), pK = pEl.querySelector('.kk'), pA = pEl.querySelector('.act'), pC = pEl.querySelector('circle');
let hudT = performance.now();
function updateHUD(prompt, promptBad, ring) {
  setText($('#lvl'), String(prog.level));
  setStyle($('#xp i'), 'width', (prog.xp / L.xpToNext(prog.level) * 100).toFixed(1) + '%');
  setText($('#xpTxt'), `${prog.xp} / ${L.xpToNext(prog.level)} XP`);
  const now = performance.now(), dt = Math.min(0.1, (now - hudT) / 1000); hudT = now;
  for (const s of vitEls) {
    const v = Math.round(stats[s.k]);
    if (v !== s.last) {
      if (s.last >= 0 && Math.abs(v - s.last) >= 3) s.showT = 2.5;
      if (s.k === 'hp' && s.last >= 0 && s.last - v >= 3) { const vg = $('#vignette'); vg.classList.remove('flash'); void vg.offsetWidth; vg.classList.add('flash'); }
      s.last = v; s.fg.style.strokeDashoffset = (RING * (1 - v / 100)).toFixed(1); s.b.textContent = v;
    }
    s.showT -= dt;
    s.r.classList.toggle('low', v < 25); s.r.classList.toggle('show', s.showT > 0); s.r.classList.toggle('full', v >= 95);
  }
  const st = stats.stamina;
  setStyle(stamI, 'width', st.toFixed(0) + '%');
  stamEl.classList.toggle('on', st < 99); stamEl.classList.toggle('low', st < 20);
  setStyle($('#vignette'), 'opacity', (clamp((35 - stats.hp) / 35, 0, 1) * 0.85).toFixed(2));
  const flagsTxt = [stats.hp < 30 && 'Ferido', stats.food < 20 && 'Faminto', stats.water < 20 && 'Desidratado', st < 10 && 'Exausto'].filter(Boolean);
  const statusHTML = flagsTxt.map(t => `<span>${t}</span>`).join('') + (L.isNight(clock) ? '<span class="info">Noite</span>' : '');
  if (cache.get('status') !== statusHTML) { cache.set('status', statusHTML); $('#status').innerHTML = statusHTML; }

  if (invDirty) renderHotbar();
  updateCompass(); updateFeed(dt); updateSkillHud(dt);
  const h = clock % 24, night = L.isNight(clock), wk = L.WEATHER[L.weatherAt(clock)];
  setText($('#dayTime'), `Dia ${day()} · ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 6) * 10).padStart(2, '0')}`);
  setText($('#weather'), inCave ? '🕳️ Caverna' : wk.rain ? `${wk.icon} ${wk.name}` : night ? '🌙 Noite' : `${wk.icon} ${wk.name}`);
  const o = OBJECTIVES[objIndex], ch = L.CHAPTERS[L.chapterOf(objIndex)];
  setText($('#objective .lbl span'), o ? `Cap. ${L.chapterOf(objIndex) + 1} · ${ch.name}` : 'Ilha completa');
  setText($('#objText'), o ? o.text : 'Ilha explorada! Continue sobrevivendo.');
  setText($('#objProg'), o?.have ? Object.entries(o.have).map(([id, q]) => `${ITEMS[id].name} ${Math.min(inv.count(id), q)}/${q}`).join(' · ') : '');

  // prompt: "Segure LMB — Cortar Árvore" vira [tecla] + ação; avisos sem tecla vão para a linha de aviso
  const m = !fishing.active && !promptBad ? /^(Segure )?(LMB|E) — (.+)$/.exec(prompt) : null;
  pEl.hidden = !m;
  if (m) { setText(pK, m[2] === 'LMB' ? 'LMB' : keyName(BIND.interact)); setText(pA, m[3]); pEl.classList.toggle('holdk', !!m[1]); setStyle(pC, 'strokeDashoffset', (119.4 * (1 - clamp(ring, 0, 1))).toFixed(1)); }
  setText($('#warnline'), !m && !fishing.active ? prompt : '');
  $('#cross').classList.toggle('hot', !!m);

  // ajuda contextual do item na mão
  const it = heldItem();
  let help = '';
  if (it?.tool === 'hook') help = { idle: 'Segure LMB para mirar · solte para lançar', charging: `Força ${Math.round(SEAF.hook.power * 100)}% — solte para lançar`, flying: 'RMB: recolher', water: 'Segure LMB para puxar o gancho de volta', hooked: 'Segure LMB para puxar o que fisgou' }[SEAF.hook.state];
  else if (it?.tool === 'paddle') help = raft && onRaftAt(P.x, P.z) ? 'LMB: remar para onde você olha' : 'Suba na jangada para remar';
  else if (it?.tool === 'rod') help = { idle: 'Segure LMB: carregar lançamento · solte para lançar', charging: 'Solte LMB para lançar', flying: 'RMB: recolher', waiting: 'Aguarde a mordida… · LMB/RMB: recolher', bite: 'LMB: FISGAR!', reeling: 'Segure LMB: puxar · solte para aliviar a tensão · RMB: cancelar' }[fishing.state];
  else if (it?.kind === 'food') help = ITEMS[heldSlot().id].raw ? `${ITEMS[heldSlot().id].name}: asse na fogueira (E)` : 'LMB: comer';
  else if (it?.kind === 'place') help = heldSlot().id === 'torch' ? 'LMB: pendurar na parede mirada' : L.PIECES[heldSlot().id] ? 'LMB: construir · encaixa na grade onde você mira' : 'LMB: posicionar · R: girar';
  else if (it?.kind === 'seed') help = `LMB num canteiro: plantar · ${L.CROPS[it.crop].name} requer nível ${L.CROPS[it.crop].level}`;
  if (swim.on && !help) help = swim.under ? 'Espaço: subir · C: descer · E: abrir ostras' : 'C: mergulhar · Shift: nadar rápido';
  if (!hudHint && !help && raft && onRaftAt(P.x, P.z)) { // painel da jangada
    const w = RF.windAt(clock), dirs = ['N', 'NO', 'O', 'SO', 'S', 'SE', 'L', 'NE'], d = dirs[((Math.round(w.angle / (Math.PI / 4)) % 8) + 8) % 8];
    help = `Jangada ${raft.tiles.length} fundações · vento para ${d} ${w.strength > 1.1 ? 'forte' : 'fraco'} · ${Math.hypot(raft.vx, raft.vz).toFixed(1)} m/s${raft.anchored ? ' · ancorada' : raft.sail.open ? ' · vela aberta' : ''}`;
  }
  setText($('#help'), hudHint || help);
  const br = $('#breath'), showBr = swim.on && (swim.under || swim.o2 < swim.max - 0.2);
  br.hidden = !showBr;
  if (showBr) { setStyle($('#breath i'), 'width', (swim.o2 / swim.max * 100).toFixed(0) + '%'); br.classList.toggle('low', swim.o2 < 4); }
  // painel de pesca
  const fp = $('#fishing'), fs = fishing.state;
  const showFish = ['waiting', 'bite', 'reeling'].includes(fs);
  fp.hidden = !showFish;
  if (showFish) {
    fp.classList.toggle('bite', fs === 'bite');
    setText($('#fishState'), fs === 'bite' ? 'Mordeu! Clique para fisgar' : fs === 'reeling' ? 'Puxando…' : 'Esperando mordida…');
    setStyle($('#tension i'), 'width', (fishing.tension * 100).toFixed(0) + '%');
    $('#tension').classList.toggle('hot', fishing.tension > 0.78);
    setStyle($('#reel i'), 'width', (fs === 'reeling' ? fishing.progress * 100 : 0).toFixed(0) + '%');
  }
}

// ============ inventário / fabricação ============
let picked = null, invTab = 'craft', craftCat = 'all', craftSel = 'axe', dragFrom = null;
const CATS = [['all', 'Tudo'], ['fire', 'Cozinha'], ['tool', 'Ferramentas'], ['place', 'Construção'], ['raft', 'Jangada'], ['gear', 'Equipamento'], ['resource', 'Materiais']];
const KIND_NAME = { tool: 'Ferramenta', food: 'Comida', resource: 'Recurso', place: 'Construção', seed: 'Semente', gear: 'Equipamento', raft: 'Jangada' };
const recipeState = r => {
  if (prog.level < r.level) return ['lock', `Nível ${r.level}`];
  const m = L.skillMissing(r.skill, skills);
  if (m) return ['lock', m.replace('Requer ', '')];
  if (r.station === 'fire' && !nearFire()) return inv.has(r.needs) ? ['lock', 'Perto de uma fogueira'] : ['miss', 'Faltam itens · na fogueira'];
  return inv.has(r.needs) ? ['ready', 'Pronto'] : ['miss', 'Faltam itens'];
};
const nearFire = () => structs.some(s => s.type === 'campfire' && Math.hypot(s.x - P.x, s.z - P.z) < 5) || !!raft?.parts.some(p => p.type === 'campfire' && (w => Math.hypot(w.x - P.x, w.z - P.z) < 5)(SEAF.partWorld(raft, p)));
function renderInventory() {
  document.querySelectorAll('.itabs [data-itab]').forEach(b => b.classList.toggle('on', b.dataset.itab === invTab));
  document.querySelectorAll('[data-ipage]').forEach(p => { p.hidden = p.dataset.ipage !== invTab; });
  if (invTab === 'skills') return renderSkills();
  if (invTab === 'beacon') return renderBeacon();
  if (invTab === 'chest') return renderChest();
  if (invTab === 'fish') return renderFishLog();
  $('#cats').innerHTML = CATS.map(([k, n]) => `<button data-cat="${k}" class="${k === craftCat ? 'on' : ''}">${n}</button>`).join('');
  // o que dá para fazer agora vem primeiro; receitas de 2+ níveis acima ficam escondidas (só o próximo nível aparece, como meta)
  const inCat = RECIPES.filter(r => craftCat === 'all' || (craftCat === 'fire' ? r.station === 'fire' : !r.station && ITEMS[r.id].kind === craftCat)), rank = r => ({ ready: 0, miss: 1, lock: 2 })[recipeState(r)[0]];
  const list = inCat.filter(r => r.level <= prog.level + 1 && L.recipeKnown(r, known)).sort((a, b) => rank(a) - rank(b)), hidden = inCat.length - list.length;
  if (!list.some(r => r.id === craftSel)) craftSel = list[0]?.id;
  $('#recipes').innerHTML = list.map(r => {
    const [st, lbl] = recipeState(r);
    return `<button class="rt ${st} ${r.id === craftSel ? 'sel' : ''}" data-rsel="${r.id}"><span class="ri">${itemIcon(r.id, ITEMS[r.id].icon)}</span><span class="rn">${ITEMS[r.id].name}</span><span class="rs">${st === 'lock' ? '🔒 ' : ''}${lbl}</span></button>`;
  }).join('') + (hidden ? `<div class="rt lock" style="pointer-events:none"><span class="ri">❔</span><span class="rn">+${hidden} receitas</span><span class="rs">colete itens novos e suba de nível</span></div>` : '');
  const r = list.find(x => x.id === craftSel);
  if (!r) $('#rdetail').innerHTML = '<p class="tip">Nenhuma receita aqui ainda. Cada item novo que você pega revela as receitas que o usam.</p>';
  if (r) {
    const it = ITEMS[r.id], [st, lbl] = recipeState(r);
    const reqs = [`<span class="req ${prog.level >= r.level ? 'ok' : 'no'}">Nível ${r.level}</span>`,
      ...Object.entries(r.skill ?? {}).map(([k, lv]) => `<span class="req ${(skills[k]?.lv ?? 1) >= lv ? 'ok' : 'no'}">${L.SKILLS[k].icon} ${L.SKILLS[k].name} ${lv}</span>`)].join('');
    $('#rdetail').innerHTML = `<div class="rtop"><div class="rbig">${itemIcon(r.id, it.icon)}</div><div class="rinfo"><h3>${it.name}</h3><small>${KIND_NAME[it.kind]}${it.dur ? ` · durabilidade ${it.dur}` : ''}</small><p>${L.DESC[r.id] ?? ''}</p><div class="reqs">${reqs}</div></div></div>
      <div class="needs">${Object.entries(r.needs).map(([id, q]) => { const have = inv.count(id), k = known.has(id); return `<div class="nd ${have >= q ? 'ok' : ''}"><span>${k ? itemIcon(id, ITEMS[id].icon) : '❔'}</span><b>${k ? ITEMS[id].name : '??? (ainda não encontrado)'}</b><em>${Math.min(have, q)}/${q}</em><i style="width:${Math.min(100, have / q * 100)}%"></i></div>`; }).join('')}</div>
      <button class="craftbtn" data-craft="${r.id}" ${st === 'ready' ? '' : 'disabled'}>${st === 'ready' ? (r.station ? 'Cozinhar' : 'Fabricar') : lbl}<small>+${r.station ? L.SKILL_XP.cook : L.SKILL_XP.craft} XP de ${L.SKILLS[r.station ? 'cooking' : 'building'].name}</small></button>`;
  }
  const cell = i => { const sl = inv.slots[i]; return `<div class="slot ${sl ? ITEMS[sl.id].kind : ''} ${picked === i ? 'picked' : ''} ${i === sel ? 'cur' : ''}" data-slot="${i}" draggable="${!!sl}">${slotHTML(sl, i < HOTBAR ? i + 1 : null)}</div>`; };
  $('#invHot').innerHTML = inv.slots.slice(0, HOTBAR).map((_, i) => cell(i)).join('');
  $('#invBag').innerHTML = inv.slots.slice(HOTBAR).map((_, i) => cell(i + HOTBAR)).join('');
  $('#bagCount').textContent = `${inv.slots.slice(HOTBAR).filter(Boolean).length}/${inv.slots.length - HOTBAR} espaços`;
}
function renderSkills() {
  $('#skillList').innerHTML = Object.entries(L.SKILLS).map(([k, d]) => {
    const sk = skills[k], max = sk.lv >= L.SKILL_MAX, need = L.skillXpToNext(sk.lv);
    return `<div class="skc" style="--c:${d.color}"><div class="skicon">${d.icon}</div><div class="skb"><div class="skt"><b>${d.name}</b><span>Nível ${sk.lv}${max ? ' · máx.' : ''}</span></div>
      <div class="skbar"><i style="width:${max ? 100 : sk.xp / need * 100}%"></i></div><small>${max ? 'Nível máximo' : `${sk.xp} / ${need} XP para o nível ${sk.lv + 1}`}</small><p>${d.perk(sk.lv)}${max ? "" : `<br><em>Nível ${sk.lv + 1}: ${d.perk(sk.lv + 1)}</em>`}</p>
      <div class="pips">${Array.from({ length: L.SKILL_MAX }, (_, i) => `<i class="${i < sk.lv ? 'on' : ''}"></i>`).join('')}</div></div></div>`;
  }).join('') + '<p class="tip">Cortar e coletar treina Coleta · pescar, Pesca · fabricar e construir, Construção · plantar e colher, Plantio · assar, Culinária · nadar e abrir ostras, Natação.</p>';
}
function renderChest() {
  if (!chestOpen) { invTab = 'craft'; return renderInventory(); }
  const cell = (s, attr, i) => `<div class="slot ${s ? ITEMS[s.id].kind : ''}" ${attr}="${i}">${slotHTML(s, null)}</div>`;
  $('#chestInfo').innerHTML = `<div class="bhead"><h3>Baú da jangada</h3><small>clique para levar à mochila</small></div><div class="grid">${chestOpen.items.map((s, i) => cell(s, 'data-cslot', i)).join('')}</div>
    <div class="bhead"><h3>Sua mochila</h3><small>clique para guardar no baú</small></div><div class="grid">${inv.slots.map((s, i) => cell(s, 'data-pslot', i)).join('')}</div>`;
}
function renderFishLog() {
  const seen = Object.keys(fishLog).length, where = { ocean: 'mar', reef: 'recife', fresh: 'água doce' };
  $('#fishInfo').innerHTML = `<div class="bhead"><h3>Diário de peixes</h3><small>${seen}/${L.FISH.length} espécies</small></div><div class="fishgrid">${L.FISH.map(f => {
    const e = fishLog[f.id];
    if (!e) return `<div class="fishcard unseen"><b>?</b><small>${f.trap ? 'Só na armadilha' : f.deep ? 'Mar fundo' + (f.bait ? ', com isca' : '') : f.night ? 'À noite' : where[f.where[0]]}</small></div>`;
    return `<div class="fishcard ${f.rare ? 'rare' : ''}"><b>${itemIcon(f.id + '_raw', ITEMS[f.id + '_raw'].icon)} ${f.name}</b><small>${f.where.map(k => where[k]).join(', ')}${f.night ? ' · noite' : ''}${f.deep ? ' · fundo' : ''}</small><span>${e.n}× · recorde ${e.best} kg</span></div>`;
  }).join('')}</div>`;
}
function renderBeacon() {
  const lh = structs.find(s => s.type === 'lighthouse'), stage = lh?.stage ?? 0;
  $('#beaconInfo').innerHTML = `<div class="bc-head"><div class="bc-ico">🗼</div><div><h3>Farol em ruínas</h3><p>${discovered.has('lighthouse') ? 'No cabo nordeste. Reconstrua o farol em 4 etapas e acenda-o à noite para chamar um navio.' : 'Dizem que há um farol abandonado em algum lugar a nordeste da ilha…'}</p></div></div>
    <ol class="bc-steps">${L.BEACON.map((b, i) => `<li class="${i < stage ? 'done' : i === stage ? 'cur' : ''}"><b>${b.name}</b><div class="bc-needs">${Object.entries(b.needs).map(([id, q]) => `<span class="${i < stage || inv.count(id) >= q ? 'ok' : ''}">${itemIcon(id, ITEMS[id].icon)} ${i < stage ? q : Math.min(inv.count(id), q)}/${q}</span>`).join('')}${Object.entries(b.skill).map(([k, lv]) => `<span class="${i < stage || skills[k].lv >= lv ? 'ok' : ''}">${L.SKILLS[k].icon} ${L.SKILLS[k].name} ${lv}</span>`).join('')}</div></li>`).join('')}
    <li class="${lh?.lit ? 'done' : stage >= L.BEACON.length ? 'cur' : ''}"><b>Acender o farol à noite</b><div class="bc-needs"><span>🌙 Depois das 19:00</span></div></li></ol>`;
}
// clique: abas, categorias, receita, fabricar; clique-clique ainda troca itens de lugar
$('#inv').addEventListener('click', e => {
  const tab = e.target.closest('[data-itab]'); if (tab) { invTab = tab.dataset.itab; return renderInventory(); }
  const cat = e.target.closest('[data-cat]'); if (cat) { craftCat = cat.dataset.cat; return renderInventory(); }
  const rs = e.target.closest('[data-rsel]'); if (rs) { craftSel = rs.dataset.rsel; return renderInventory(); }
  const c = e.target.closest('[data-craft]');
  if (c) {
    const rc = RECIPES.find(x => x.id === c.dataset.craft);
    if (rc.station === 'fire' && !nearFire()) return bad('Cozinhe perto de uma fogueira');
    const r = L.craft(inv, rc, prog.level, skills);
    if (!r.ok) return bad(r.msg);
    flags.add('craft_' + c.dataset.craft); SFX.craft(); gainXp(rc.station ? L.XP.cook * 2 : L.XP.craft); gainSkill(rc.station ? 'cooking' : 'building', rc.station ? L.SKILL_XP.cook : L.SKILL_XP.craft);
    toast(`${rc.station ? 'Cozinhou' : 'Fabricou'}: ${ITEMS[c.dataset.craft].name}`, 'good'); renderHotbar();
    return;
  }
  // baú: clique move a pilha inteira entre baú e mochila
  const cs = e.target.closest('[data-cslot]'), ps = e.target.closest('[data-pslot]');
  if ((cs || ps) && chestOpen) {
    const box = new L.Inventory(12); box.slots = chestOpen.items; box.order = () => [...Array(12).keys()]; // baú enche do 1º espaço
    const [from, to, i] = cs ? [box, inv, +cs.dataset.cslot] : [inv, box, +ps.dataset.pslot], st = from.slots[i];
    if (!st) return;
    const left = to.add(st.id, st.qty);
    if (left === st.qty) return bad('Sem espaço');
    if (left) st.qty = left; else from.slots[i] = null;
    if (st.dur != null && !left) { const j = to.slots.findIndex(x => x && x.id === st.id && x.dur === ITEMS[st.id].dur); if (j >= 0) to.slots[j].dur = st.dur; }
    SFX.pick(); return renderHotbar();
  }
  const sl = e.target.closest('[data-slot]'); if (!sl) return;
  const i = +sl.dataset.slot;
  if (picked == null) { if (inv.slots[i]) picked = i; } else { if (picked !== i) inv.swap(picked, i); picked = null; }
  renderHotbar();
});
// arrastar e soltar entre espaços (nativo do navegador)
$('#inv').addEventListener('dragstart', e => { const sl = e.target.closest('[data-slot]'); if (!sl) return; dragFrom = +sl.dataset.slot; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', sl.dataset.slot); $('#tip').hidden = true; });
$('#inv').addEventListener('dragover', e => { const sl = e.target.closest('[data-slot]'); if (!sl || dragFrom == null) return; e.preventDefault(); document.querySelectorAll('.slot.over').forEach(x => x !== sl && x.classList.remove('over')); sl.classList.add('over'); });
$('#inv').addEventListener('drop', e => { const sl = e.target.closest('[data-slot]'); if (!sl || dragFrom == null) return; e.preventDefault(); const to = +sl.dataset.slot; if (to !== dragFrom) { inv.swap(dragFrom, to); SFX.pick(); } dragFrom = null; picked = null; renderHotbar(); });
$('#inv').addEventListener('dragend', () => { dragFrom = null; document.querySelectorAll('.slot.over').forEach(x => x.classList.remove('over')); });
// dica do item ao passar o mouse
$('#inv').addEventListener('mousemove', e => {
  const el = e.target.closest('[data-slot]'), tip = $('#tip'), sl = el && inv.slots[+el.dataset.slot];
  if (!sl || dragFrom != null) { tip.hidden = true; return; }
  const d = ITEMS[sl.id], info = [d.food ? `🍖 +${d.food} fome` : '', d.water ? `💧 +${d.water} sede` : '', d.raw ? '🔥 asse na fogueira antes' : '', d.power ? `⚡ golpe vale ${d.power}` : ''].filter(Boolean);
  tip.innerHTML = `<b>${itemIcon(sl.id, d.icon)} ${d.name}</b><small class="kind ${d.kind}">${KIND_NAME[d.kind]}${d.stack > 1 ? ` · ${sl.qty}/${d.stack}` : ''}</small>${info.length ? `<div class="tinfo">${info.join('<br>')}</div>` : ''}${d.dur ? `<div class="tdur"><i style="width:${sl.dur / d.dur * 100}%"></i></div><small>Durabilidade ${sl.dur}/${d.dur}</small>` : ''}${L.DESC[sl.id] ? `<p>${L.DESC[sl.id]}</p>` : ''}`;
  tip.hidden = false;
  tip.style.left = Math.min(innerWidth - 260, e.clientX + 18) + 'px'; tip.style.top = Math.min(innerHeight - tip.offsetHeight - 10, e.clientY + 14) + 'px';
});
$('#inv').addEventListener('mouseleave', () => { $('#tip').hidden = true; });

function renderJournal() {
  const found = [...flags].filter(f => f.startsWith('bottle:')).length;
  const pages = L.JOURNAL.filter((_, i) => flags.has('page:' + i));
  $('#jMsgs').innerHTML = (pages.length ? `<h3>Diário do faroleiro (${pages.length}/${L.JOURNAL.length})</h3>` + pages.map(p => `<blockquote><b>${p.title}</b><br>${p.text}</blockquote>`).join('') : '') + `<h3>Mensagens em garrafas (${found}/${L.MESSAGES.length})</h3>` + (found ? L.MESSAGES.slice(0, found).map(m => `<blockquote>${m}</blockquote>`).join('') : '<p class="tip">Procure garrafas na beira das praias.</p>');
  $('#jList').innerHTML = OBJECTIVES.map((o, i) => { const c = L.CHAPTERS.find(x => x.from === i);
    return (c ? `<li class="chap">Capítulo ${L.CHAPTERS.indexOf(c) + 1} · ${c.name}${i <= objIndex ? `<small>${c.desc}</small>` : ''}</li>` : '') + `<li value="${i + 1}" class="${i < objIndex ? 'done' : i === objIndex ? 'cur' : 'todo'}">${i <= objIndex + 1 ? o.text : '???'}</li>`; }).join('');
}

// ============ mapa (gerado do terreno real) ============
const MAP_RES = 320, MAP_EXT = 220;
let mapBase = null, fogCanvas = null;
const view = { zoom: 1, cx: 320, cy: 320 };
function buildMapBase() {
  mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = MAP_RES;
  const ctx = mapBase.getContext('2d'), img = ctx.createImageData(MAP_RES, MAP_RES), c = new THREE.Color(), step = MAP_EXT * 2 / MAP_RES;
  for (let j = 0; j < MAP_RES; j++) for (let i = 0; i < MAP_RES; i++) {
    const x = -MAP_EXT + (i + 0.5) * step, z = -MAP_EXT + (j + 0.5) * step, h = heightAt(x, z), w = waterAt(x, z);
    if (w) { const d = clamp(w.depth / 12, 0, 1); c.setRGB(0.35 - d * 0.22, 0.68 - d * 0.32, 0.78 - d * 0.25); if (w.kind === 'fresh') c.setRGB(0.3, 0.66, 0.72); }
    else {
      const ny = 1 / Math.sqrt(1 + W.slopeAt(x, z) ** 2);
      terrainColor(x, h, z, ny, c);
      c.multiplyScalar(clamp(1 + (heightAt(x - 1.5, z - 1.5) - heightAt(x + 1.5, z + 1.5)) * 0.09, 0.6, 1.3));
    }
    const k = (j * MAP_RES + i) * 4;
    img.data[k] = c.r * 255; img.data[k + 1] = c.g * 255; img.data[k + 2] = c.b * 255; img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  fogCanvas = document.createElement('canvas'); fogCanvas.width = fogCanvas.height = EXP_N;
  $('#mapLegend').innerHTML = [['▲', 'Você'], ['🏕️', 'Acampamento / construções'], ['🎣', 'Ponto de pesca'], ['🐟', 'Peixe capturado'], ['💧', 'Água doce'], ['⛰️', 'Serra'], ['🕳️', 'Caverna'], ['⚓', 'Naufrágio']]
    .map(([i, t]) => `<div><b style="display:inline-block;width:22px">${i}</b>${t}</div>`).join('') +
    '<div class="tip">Roda: zoom · arrastar: mover<br>Áreas escuras ainda não foram exploradas.</div>';
}
const toMap = (x, z) => [(x + MAP_EXT) / (MAP_EXT * 2) * 640, (z + MAP_EXT) / (MAP_EXT * 2) * 640];
function drawMap() {
  if (!mapBase) buildMapBase();
  const cv = $('#mapc'), ctx = cv.getContext('2d'), S = 640;
  const toScreen = (mx, my) => [(mx - view.cx) * view.zoom + S / 2, (my - view.cy) * view.zoom + S / 2];
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0f2430'; ctx.fillRect(0, 0, S, S);
  ctx.setTransform(view.zoom, 0, 0, view.zoom, S / 2 - view.cx * view.zoom, S / 2 - view.cy * view.zoom);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(mapBase, 0, 0, S, S);
  const fctx = fogCanvas.getContext('2d'), fimg = fctx.createImageData(EXP_N, EXP_N);
  for (let i = 0; i < explored.length; i++) { fimg.data[i * 4 + 3] = explored[i] ? 0 : 215; fimg.data[i * 4] = 12; fimg.data[i * 4 + 1] = 20; fimg.data[i * 4 + 2] = 28; }
  fctx.putImageData(fimg, 0, 0); ctx.drawImage(fogCanvas, 0, 0, S, S);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '18px system-ui';
  const icon = (x, z, ch, size = 18) => { const [sx, sy] = toScreen(...toMap(x, z)); ctx.font = `${size}px system-ui`; ctx.shadowColor = '#000'; ctx.shadowBlur = 4; ctx.fillText(ch, sx, sy); ctx.shadowBlur = 0; return [sx, sy]; };
  for (const lm of LANDMARKS) if (discovered.has(lm.id)) {
    const [sx, sy] = icon(lm.x, lm.z, lm.icon);
    ctx.font = '600 11px system-ui'; ctx.fillStyle = '#efe9dd'; ctx.fillText(lm.name, sx, sy + 16);
  }
  for (const c of catches) icon(c.x, c.z, '🐟', 11);
  for (const s of structs) if (!L.PIECES[s.type] && s.type !== 'torch') icon(s.x, s.z, STRUCT_ICON[s.type], 16);
  const [px, py] = toScreen(...(inCave ? toMap(W.CAVE.mouth.x, W.CAVE.mouth.z) : toMap(P.x, P.z)));
  ctx.save(); ctx.translate(px, py); ctx.rotate(-P.yaw);
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath();
  ctx.fillStyle = '#ef4b3a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); ctx.restore();
  // escala e norte
  const px100 = 100 / (MAP_EXT * 2) * 640 * view.zoom;
  ctx.fillStyle = '#efe9dd'; ctx.fillRect(20, S - 24, px100, 3); ctx.font = '12px system-ui'; ctx.textAlign = 'left'; ctx.fillText('100 m', 20, S - 36);
  ctx.textAlign = 'center'; ctx.font = '700 14px system-ui'; ctx.fillText('N ↑', S - 30, 24);
}
{
  const cv = $('#mapc'); let drag = null;
  const scale = () => 640 / cv.getBoundingClientRect().width;
  cv.addEventListener('wheel', e => { e.preventDefault(); view.zoom = clamp(view.zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 1, 6); drawMap(); });
  cv.addEventListener('mousedown', e => { drag = { x: e.clientX, y: e.clientY }; });
  addEventListener('mousemove', e => { if (!drag) return; view.cx -= (e.clientX - drag.x) * scale() / view.zoom; view.cy -= (e.clientY - drag.y) * scale() / view.zoom; drag = { x: e.clientX, y: e.clientY }; drawMap(); });
  addEventListener('mouseup', () => { drag = null; });
}

// ============ salvar / carregar ============
const structData = ({ type, x, z, rot, crop, at, prebuilt, speed, stage, lit, t, catch: c, soil, y, hp, open }) => ({ type, x, z, rot, crop, at, prebuilt, speed, stage, lit, t, catch: c, soil, y, hp, open });
function setStructs(list) { // troca todas as construções (carregar save, mundo online)
  for (const s of structs) scene.remove(s.obj);
  structs.length = 0; list.forEach(d => { const s = { ...d }; addStruct(s); if (s.type === 'plot') updateCrop(s); }); ensureCamp();
  refreshGrassClear();
}
function save() {
  cancelFishing();
  const data = {
    v: SAVE_VERSION, wv: WORLD_VERSION, P: { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch }, stats, clock, sel, objIndex, objv: L.OBJ_VERSION, raft, raftSailDist,
    inv: inv.slots, flags: [...flags], disc: [...discovered], known: [...known], buffs, catches,
    nodes: Object.fromEntries(nodes.map((n, i) => [i, [n.hp, n.dep]]).filter(([, v]) => v[0] != null || v[1] != null)),
    structs: structs.map(structData), fishLog,
    prog, skills, drops: drops.map(({ item, qty, x, z }) => ({ item, qty, x, z })),
    explored: btoa(String.fromCharCode(...explored)), inCave, outside,
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); toast('Jogo salvo 💾', 'good'); showPauseLoad(); }
  catch (e) { console.error('save failed', e); toast('Falha ao salvar: ' + e.message, 'bad'); }
}
const showPauseLoad = () => { $('#bLoad').disabled = false; };
function load() {
  let d;
  try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { console.error('load failed', e); }
  if (!d) return bad('Nenhum jogo salvo');
  if (d.v !== SAVE_VERSION) return bad(`Save incompatível (v${d.v})`);
  cancelFishing(); harvest.node = null; wobbles.length = 0;
  Object.assign(P, d.P, { vy: 0 });
  stats = { ...L.newStats(), ...d.stats };
  clock = d.clock; sel = d.sel ?? 0; objIndex = L.migrateObjIndex(d.objIndex ?? 0, d.objv ?? 1); // saves antigos: objetivos do Farol andaram 5
  raft = d.raft ?? null; raftSailDist = d.raftSailDist ?? 0; if (raft) { raft.vx = raft.vz = raft.w = 0; } SEAF.hook.cancel();
  inv.slots = inv.slots.map((_, i) => { const s = d.inv[i]; return s && ITEMS[s.id] ? s : null; });
  flags.clear(); d.flags.forEach(f => flags.add(f));
  discovered.clear(); d.disc.forEach(f => discovered.add(f));
  known.clear(); (d.known ?? Object.keys(ITEMS)).forEach(id => known.add(id)); // save antigo: já conhece tudo (não some receita de ninguém)
  for (const k in buffs) delete buffs[k]; Object.assign(buffs, d.buffs || {});
  catches.length = 0; catches.push(...(d.catches || []));
  fishLog = d.fishLog ?? {};
  const sameWorld = (d.wv ?? 1) === WORLD_VERSION; // relevo mudou: nós voltam inteiros (o resto do save vale)
  nodes.forEach((n, i) => { const v = sameWorld ? d.nodes[i] : null; n.hp = v ? v[0] : null; n.dep = v ? v[1] : null; placeNode(n); });
  for (const s of structs) scene.remove(s.obj);
  if ((d.objv ?? 1) < 5) for (const s of d.structs) if (s.type === 'lighthouse' && (s.stage ?? 0) >= 4) s.stage = L.BEACON.length; // antes da etapa do rádio
  setStructs(d.structs);
  refreshGrassClear();
  Object.assign(prog, L.newProgress(), d.prog);
  skills = { ...L.newSkills(), ...(d.skills || {}) };
  if (flags.has('rescue')) startRescue(true);
  for (const o of drops) scene.remove(o.obj);
  drops.length = 0; (d.drops || []).forEach(o => spawnDrop(o.item, o.qty, o.x, o.z));
  for (const f of fallers) scene.remove(f.pivot);
  fallers.length = 0;
  Object.assign(outside, d.outside || {}); setCaveMode(!!d.inCave);
  const ex = atob(d.explored); for (let i = 0; i < explored.length; i++) explored[i] = ex.charCodeAt(i) || 0;
  invDirty = true; toast('Jogo carregado', 'good');
  NETC?.resync(); // online: o mundo compartilhado volta a valer por cima do save local (inventário e progresso ficam)
}

// ============ loop ============
function frame(now) {
  V.shared.uTime.value = now / 1000;
  const dt = Math.max(0, Math.min(0.05, (now - lastT) / 1000)); lastT = now; // o 1º quadro pode vir com hora anterior ao carregamento
  if (running()) update(dt);
  else { updateSky(); updateHUD('', false, 0); }
  NETC?.tick(dt);
  if ((RS.frame++ & 1) === 0) renderer.shadowMap.needsUpdate = true;
  if ((RS.frame & 63) === 1) stylize(scene); // o que nasce durante o jogo (estruturas, drops, bichos) entra no estilo; idempotente
  renderer.render(scene, camera);
  adaptResolution(dt);
  requestAnimationFrame(frame);
}
// mede ~1 s de quadros; abaixo de 50 FPS reduz a escala, acima de 58 sobe (até 1,5x)
function adaptResolution(dt) {
  RS.acc += dt; RS.n++;
  if (RS.acc < 1) return;
  RS.fps = RS.n / RS.acc; RS.acc = 0; RS.n = 0;
  const prev = RS.scale;
  if (settings.quality !== 'auto') { RS.scale = +settings.quality; }
  else if (RS.fps < 50) RS.scale = Math.max(RS.min, RS.scale * 0.85);
  else if (RS.fps > 58) RS.scale = Math.min(RS.max, RS.scale * 1.08);
  if (Math.abs(RS.scale - prev) > 0.01) { renderer.setPixelRatio(RS.scale); resize(); }
  if (!$('#fps').hidden) $('#fps').textContent = `${RS.fps.toFixed(0)} FPS · render ${Math.round(RS.scale * 100)}% · ${renderer.info.render.calls} draws · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris`;
}
addEventListener('keydown', e => { if (e.code === 'F3') { e.preventDefault(); settings.showFps = $('#fps').hidden; saveSettings(); applySettings(); $('#sFps').checked = settings.showFps; } });
applySettings();

camera.position.set(P.x, P.y + 1.65, P.z);
camera.rotation.set(P.pitch, P.yaw, 0);
ensureCamp();
showPause(!DEBUG);

// ============ editor de personagem (menu de pausa → Personagem) ============
{
  const L = { head: 'Cabelo e rosto', outfit: 'Roupa', hat: 'Chapéu', cape: 'Capa' };
  const NAMES = { Rogue: 'Explorador', Rogue_Hooded: 'Capuz', Barbarian: 'Bárbaro', Knight: 'Cavaleiro', Mage: 'Mago', none: 'Nenhum' };
  const COLORS = { skin: ['Pele', SKIN_TONES], hair: ['Cor do cabelo', HAIR_COLORS], cloth: ['Cor da roupa', CLOTH_COLORS] };
  const page = $('.pm-page[data-page="char"]');
  const box = document.createElement('div'); box.className = 'cc';
  box.innerHTML = `<canvas id="ccPrev" width="300" height="380" aria-label="Prévia do personagem"></canvas><div class="cc-opts">
    ${Object.entries(L).map(([k, t]) => `<div class="cc-row"><small>${t}</small><div class="cc-chips">${Object.keys(PARTS[k]).map(v => `<button data-cc="${k}" data-v="${v}">${NAMES[v] ?? v}</button>`).join('')}</div></div>`).join('')}
    ${Object.entries(COLORS).map(([k, [t, list]]) => `<div class="cc-row"><small>${t}</small><div class="cc-sw"><button data-cc="${k}" data-v="" title="Original" class="orig">↺</button>${list.map(c => `<button data-cc="${k}" data-v="${c}" style="--c:${c}" title="${c}"></button>`).join('')}</div></div>`).join('')}
  </div>`;
  page.prepend(box);
  const mark = () => { const l = myLook(); box.querySelectorAll('[data-cc]').forEach(b => b.classList.toggle('on', (l[b.dataset.cc] ?? '') === b.dataset.v)); };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-cc]'); if (!b) return;
    settings.look = { ...settings.look, [b.dataset.cc]: b.dataset.v || null }; saveSettings();
    player.setLook(myLook()); prev?.setLook(myLook()); bakeFPArm(); charTool = undefined; // a ferramenta volta para a mão nova
    recolorArms({ skin: myLook().skin ?? '#ffcaa3', shirt: myLook().cloth ?? '#0b7a62' });
    NETC?.look(); mark();
  });
  mark();
  // prévia: um renderizador pequeno só para o painel, girando devagar enquanto a página está aberta
  let pr = null, prev = null, last = 0;
  const loop = t => {
    if (page.hidden || $('#pmRight').hidden || $('#pause').hidden) { pr = null; return; }
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    prev.root.rotation.y += dt * 0.6; prev.update(dt); pr.r.render(pr.s, pr.c); requestAnimationFrame(loop);
  };
  function startPreview() {
    if (pr) return;
    const cv = $('#ccPrev'), r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio));
    const s = new THREE.Scene(); s.add(new THREE.HemisphereLight(0xffffff, 0x5a4a3a, 1.6)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(2, 4, 3); s.add(d);
    const c = new THREE.PerspectiveCamera(30, cv.width / cv.height, 0.1, 20); c.position.set(0, 1.05, 4.2); c.lookAt(0, 0.85, 0);
    if (!prev) prev = createCharacter(myLook()); s.add(prev.root);
    pr = { r, s, c }; last = performance.now(); requestAnimationFrame(loop);
  }
  new MutationObserver(() => { if (!page.hidden && !$('#pmRight').hidden && !$('#pause').hidden) startPreview(); }).observe($('#pause'), { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  if (!settings.look && !DEBUG) requestAnimationFrame(() => { openTab('char'); }); // primeira vez: começa criando o personagem
}

// ============ modo online (src/net.js + server/server.mjs) ============
const netChip = Object.assign(document.createElement('div'), { id: 'netChip', hidden: true }); $('#hud').append(netChip);
const nameBtn = Object.assign(document.createElement('button'), { id: 'pmName', className: 'pm-name', hidden: true }); $('.pm-chips').append(nameBtn);
nameBtn.onclick = () => { const v = prompt('Seu nome no modo online:', net.name); if (v) NETC.rename(v); };
function netStatus() {
  netChip.hidden = nameBtn.hidden = !net.online;
  netChip.textContent = `🌐 Online · ${net.players.size + 1} na ilha`;
  nameBtn.textContent = `🌐 ${net.name} · trocar nome`;
}
NETC = startNet({
  myState: () => player.packState(), myLook,
  remote: remotePlayer, rename: renameRemote,
  applyNode(i, hp, dep) {
    const n = nodes[i]; if (!n) return;
    const fell = n.dep == null && dep != null;
    n.hp = hp; n.dep = dep;
    if (fell) burst(n.x, n.y + FOCUS[n.type] * n.s, n.z, CHIP[n.type], 12); else if (dep == null && hp != null) wobbles.push({ n, t: 0 }); // golpe de outro jogador: o recurso balança
    placeNode(n);
  },
  getStructs: () => structs.map(structData), setStructs,
  getClock: () => clock, setClock(v) { if (v > clock + 0.01) clock = v; },
  snapshot: () => ({ nodes: Object.fromEntries(nodes.map((n, i) => [i, [n.hp, n.dep]]).filter(([, v]) => v[0] != null || v[1] != null)), structs: structs.map(structData), clock }),
  applySnapshot(w) {
    nodes.forEach((n, i) => { const v = w.nodes?.[i]; n.hp = v ? v[0] : null; n.dep = v ? v[1] : null; placeNode(n); });
    if (w.structs) setStructs(w.structs);
    if (w.clock != null && w.clock > clock) clock = w.clock;
  },
  toast: m => toast(m, 'good'), status: netStatus,
});
requestAnimationFrame(frame);

// gancho de QA/depuração (sem efeito no jogo normal)
window.game = {
  get raft() { return raft; }, set raft(v) { raft = v; }, get fishLog() { return fishLog; }, RF, SEAF, get raftAim() { return raftAim; }, dismantle, placeRaftItem,
  heightAt, W,
  player, remotePlayer, swim, rescue, get skills() { return skills; }, gainSkill, startRescue, showEnding,
  CRE, startRaid, fp, anim, known, buffs, P, inv, nodes, fishing, aimTorch, flags, discovered, structs, LANDMARKS, save, load, update, drawMap, togglePanel, doHit, interactPress, lmbPress, lmbRelease, selectSlot,
  get stats() { return stats; }, get clock() { return clock; }, set clock(v) { clock = v; }, get objIndex() { return objIndex; }, get target() { return target; },
  get inCave() { return inCave; }, enterCave, exitCave,
  set lmb(v) { lmb = v; }, press: c => keys.add(c), release: c => keys.delete(c), prog, drops, gainXp, crabs, catchCrab, DOCK, onDock, addStruct, updateCrop, renderer, scene, camera, grass, ocean, hand, arm,
};
