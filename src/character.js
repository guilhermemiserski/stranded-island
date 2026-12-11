// Personagem jogável (e, no futuro, jogadores remotos do multiplayer): corpo montado em código com
// juntas hierárquicas e animação procedural (parado, andar, correr, pular, nadar, golpear, pescar, comer, deitar).
// O estado de animação é um objeto simples e serializável (packState/applyState) para mandar pela rede.
// Quando o modelo do Meshy (com esqueleto e animações) carrega, ele substitui o corpo de primitivas,
// que fica como reserva. Nado, pesca e comer não existem no catálogo: são rotações por cima dos ossos.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { stylize, flatMat } from './style.js';

// ---------- modelo: KayKit "Rogue" (Kay Lousberg, CC0; assets/kaykit/LICENSE.txt) ----------
// Low-poly com 76 animações num arquivo só e um osso "handslot" para segurar objetos. Carregado uma vez, clonado por personagem.
const HEIGHT = 1.78;
let MODEL = null; const waiting = new Set();
const CLIP_OF = { Idle: 'idle', Walking_A: 'walk', Running_A: 'run', Jump_Idle: 'jump', '1H_Melee_Attack_Chop': 'chop', PickUp: 'pick', Lie_Idle: 'lie', Use_Item: 'eat' };
// ---------- peças do editor (5 arquivos do KayKit, mesmo esqueleto: dá para misturar) ----------
const FILES = ['Rogue', 'Barbarian', 'Knight', 'Mage', 'Rogue_Hooded']; // o 1º é a base (esqueleto + animações)
export const PARTS = {
  head: { Rogue: 'Rogue_Head', Rogue_Hooded: 'Rogue_Head_Hooded', Barbarian: 'Barbarian_Head', Knight: 'Knight_Head', Mage: 'Mage_Head' },
  outfit: { Rogue: 'Rogue', Barbarian: 'Barbarian', Knight: 'Knight', Mage: 'Mage' },
  hat: { none: null, Barbarian: 'Barbarian_Hat', Knight: 'Knight_Helmet', Mage: 'Mage_Hat' },
  cape: { none: null, Rogue: 'Rogue_Cape', Barbarian: 'Barbarian_Cape', Knight: 'Knight_Cape', Mage: 'Mage_Cape' },
};
// cores originais (já no estilo: k-means por malha) que cada opção de cor troca; casam por igualdade de cor
const HAIR = { Rogue_Head: ['#b26c51', '#a66049', '#8c4734'], Rogue_Head_Hooded: ['#af694f', '#a7614b'], Mage_Head: ['#322d31', '#282427', '#191718', '#222c30'],
  Knight_Head: ['#f5cd9c', '#f2c997', '#eec28f', '#eabb87'], Barbarian_Head: ['#999087', '#aaa29a', '#837771'] };
const CLOTH = { Rogue: ['#097661', '#029d65', '#0b5c52', '#00985d', '#1a7d66'], Rogue_Head_Hooded: ['#008558', '#00945c', '#00a05e'], Barbarian: ['#52738a', '#577a94', '#597c96', '#537287', '#52748b', '#577993'],
  Knight: ['#818b90', '#909ba1', '#7d878c', '#9ba7ad', '#808a8f', '#6c7579'], Mage: ['#504b7c', '#605b8f', '#3e3a65', '#44416b', '#5b5689', '#211f3e', '#242142'] };
const _hsl = {};
const isSkin = c => { c.getHSL(_hsl, THREE.SRGBColorSpace); return _hsl.h > 0.04 && _hsl.h < 0.12 && _hsl.s > 0.6 && _hsl.l > 0.75; }; // pele (#ffcaa3...)
export const SKIN_TONES = ['#ffcaa3', '#f1b58c', '#d99a6c', '#b97a4f', '#8d5a36', '#5e3b24'];
export const HAIR_COLORS = ['#b26c51', '#3a2a22', '#6b4a2f', '#d9b36a', '#e8e2d4', '#c8463a', '#4a6fa5'];
export const CLOTH_COLORS = ['#0b7a62', '#52738a', '#8a8f94', '#504b7c', '#a5523f', '#c9a24b', '#3d3d3d', '#e6e1d4'];
export const DEFAULT_LOOK = { head: 'Rogue', outfit: 'Rogue', hat: 'none', cape: 'none', skin: null, hair: null, cloth: null, // null = cor original
  shirt: '#0b7a62', shorts: '#6b4a2f' }; // shirt/shorts: só o corpo provisório (antes do modelo carregar)
const HIDE = /handslot/; // armas: um náufrago não tem
export function preloadCharacter(dir = 'assets/kaykit/') {
  const gl = new GLTFLoader(), get = f => new Promise((ok, no) => gl.load(dir + f + '.glb', ok, undefined, no));
  Promise.all(FILES.map(get)).then(files => {
    const a = files[0], clips = {};
    for (const c of a.animations) if (CLIP_OF[c.name]) clips[CLIP_OF[c.name]] = c;
    // sem deslocamento do quadril no chão (o jogo move o personagem): fica só o sobe-desce
    for (const c of Object.values(clips)) for (const tr of c.tracks) if (/hips\.position$/.test(tr.name) && c !== clips.lie) for (let i = 0; i < tr.values.length; i += 3) { tr.values[i] = tr.values[0]; tr.values[i + 2] = tr.values[2]; }
    const lib = {}; // nome da malha -> malha (já no estilo)
    for (const f of files) {
      const drop = []; f.scene.traverse(o => { if (o.isMesh && HIDE.test(o.parent?.name ?? '')) drop.push(o); });
      for (const o of drop) o.parent.remove(o);
      f.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
      stylize(f.scene);
      f.scene.updateMatrixWorld(true);
      f.scene.traverse(o => { if (o.isMesh && !lib[o.name]) lib[o.name] = o; });
    }
    const box = new THREE.Box3().setFromObject(a.scene, true); // altura medida com o Ladino completo, antes de tirar as peças
    const base = a.scene, parts = []; base.traverse(o => { if (o.isMesh) parts.push(o); });
    for (const o of parts) o.parent.remove(o); // a base vira só esqueleto; as peças entram pelo look
    MODEL = { scene: base, clips, lib, scale: HEIGHT / (box.max.y - box.min.y), y0: box.min.y };
    for (const f of waiting) f(); waiting.clear();
  }).catch(e => console.warn('personagem não carregou, usando o provisório:', e?.message ?? e));
}
// troca cores de uma malha clonada: alvo × (brilho da face / brilho médio das faces trocadas) = mantém o sombreado
function recolor(geo, match, hex) {
  if (!hex) return;
  const col = geo.attributes.color, c = new THREE.Color(), t = new THREE.Color(hex), hits = [];
  for (let i = 0; i < col.count; i += 3) { c.fromBufferAttribute(col, i); if (match(c)) hits.push(i); }
  if (!hits.length) return;
  const lum = i => { c.fromBufferAttribute(col, i); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11; };
  const mean = hits.reduce((s, i) => s + lum(i), 0) / hits.length;
  for (const i of hits) { const k = Math.min(1.4, lum(i) / mean); c.copy(t).multiplyScalar(k); for (let j = 0; j < 3; j++) col.setXYZ(i + j, c.r, c.g, c.b); }
  col.needsUpdate = true;
}
const hexOf = c => '#' + c.getHexString(THREE.SRGBColorSpace);
const inList = list => c => !!list && list.includes(hexOf(c));
// monta um personagem com as peças de `look` sobre um clone do esqueleto base (ossos casados por nome)
export function buildBody(look = DEFAULT_LOOK) {
  const L = { ...DEFAULT_LOOK, ...look }, lib = MODEL.lib;
  const model = SkeletonUtils.clone(MODEL.scene), bones = {};
  model.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const rig = model.getObjectByName('Rig') ?? model;
  const head = PARTS.head[L.head] ?? PARTS.head.Rogue, outfit = PARTS.outfit[L.outfit] ? L.outfit : 'Rogue';
  const names = [head, ...['Body', 'ArmLeft', 'ArmRight', 'LegLeft', 'LegRight'].map(p => outfit + '_' + p)];
  for (const n of names) {
    const src = lib[n]; if (!src) continue;
    const m = src.clone(); m.geometry = src.geometry.clone();
    const skel = new THREE.Skeleton(src.skeleton.bones.map(b => bones[b.name]), src.skeleton.boneInverses.map(x => x.clone()));
    m.bind(skel, src.bindMatrix.clone()); rig.add(m);
    const hair = inList(n === head ? HAIR[n] : null);
    recolor(m.geometry, c => isSkin(c) && !hair(c), L.skin); // cabelo loiro também "parece pele": fica de fora
    recolor(m.geometry, hair, L.hair);
    recolor(m.geometry, inList(CLOTH[n === head ? n : outfit]), L.cloth); // o capuz acompanha a cor da roupa
  }
  for (const [slot, bone] of [['hat', 'head'], ['cape', 'chest']]) { // acessórios rígidos presos a um osso
    const src = lib[PARTS[slot][L[slot]]]; if (!src || !bones[bone]) continue;
    bones[bone].add(src.clone());
  }
  return model;
}
// Braço direito em 1ª pessoa = o braço do próprio personagem, congelado numa pose e assado em geometria estática.
// Saída no referencial do "arm" do viewmodel: mão (handslot) na origem, cabo ao longo de `handle`, cotovelo para −y.
export function firstPersonArm(handle, look = DEFAULT_LOOK, clip = 'idle', at = 0.3) {
  if (!MODEL) return null;
  const m = buildBody(look); m.scale.setScalar(MODEL.scale);
  const mixer = new THREE.AnimationMixer(m); mixer.clipAction(MODEL.clips[clip]).play(); mixer.setTime(at); m.updateMatrixWorld(true);
  let arm = null; m.traverse(o => { if (o.isSkinnedMesh && /ArmRight/.test(o.name)) arm = o; });
  const slot = m.getObjectByName('handslotr'), elbow = m.getObjectByName('lowerarmr');
  if (!arm || !slot || !elbow) return null;
  arm.skeleton.update();
  const src = arm.geometry.attributes.position, pos = new Float32Array(src.count * 3), v = new THREE.Vector3();
  const hand = slot.getWorldPosition(new THREE.Vector3()), el = elbow.getWorldPosition(new THREE.Vector3());
  const handleW = new THREE.Vector3(0, 1, 0).applyQuaternion(slot.getWorldQuaternion(new THREE.Quaternion())); // objetos no handslot apontam para +y
  const basis = (a, b) => { const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(); return new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)); };
  const R = basis(handle, new THREE.Vector3(0, 1, 0)).multiply(basis(handleW, hand.clone().sub(el)).transpose());
  for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i); arm.applyBoneTransform(i, v); v.applyMatrix4(arm.matrixWorld).sub(hand).applyMatrix4(R); pos.set([v.x, v.y, v.z], i * 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (arm.geometry.attributes.color) geo.setAttribute('color', arm.geometry.attributes.color.clone());
  if (arm.geometry.index) geo.setIndex(arm.geometry.index.clone());
  const out = geo.index ? geo.toNonIndexed() : geo; out.computeVertexNormals();
  return { geometry: out, material: flatMat({ vc: true, side: THREE.DoubleSide }) };
}
export function whenCharacterReady(f) { if (MODEL) f(); else waiting.add(f); }

const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _ax = new THREE.Vector3();
// gira um osso em torno de um eixo do mundo (não depende dos eixos locais do esqueleto)
function turn(bone, axis, ang) {
  if (!bone || !ang) return;
  bone.parent.getWorldQuaternion(_pq);
  _ax.copy(axis).applyQuaternion(_pq.invert());
  bone.quaternion.premultiply(_q.setFromAxisAngle(_ax, ang));
  bone.updateMatrixWorld(true);
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// membro: cápsula pendurada para baixo a partir da junta
const limb = (r, len, mat) => {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 10).translate(0, -len / 2, 0), mat);
  m.castShadow = true; return m;
};
const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
// sólido de revolução (tronco, quadril) achatado na frente/costas
const lathe = (pts, mat, sz = 0.72) => {
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 16).scale(1, 1, sz), mat);
  m.castShadow = true; return m;
};

export function createCharacter(look = DEFAULT_LOOK) {
  const M = {
    skin: new THREE.MeshStandardMaterial({ roughness: 0.65 }), hair: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    shirt: new THREE.MeshStandardMaterial({ roughness: 0.85 }), shorts: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.8 }), eye: new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.3 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.4 }),
  };
  const root = new THREE.Group();              // posição/rotação no mundo (pés em y = 0, frente = -z)
  const body = joint(root, 0, 0.98, 0);        // pivô do quadril: gira o corpo inteiro (nadar, deitar)
  const J = { body };
  // quadril + bermuda
  body.add(lathe([[0.001, -0.16], [0.17, -0.16], [0.185, -0.06], [0.17, 0.06], [0.15, 0.12], [0.001, 0.12]], M.shorts, 0.75));
  // tronco com camisa: cintura fina, peito largo
  const spine = J.spine = joint(body, 0, 0.1, 0);
  spine.add(lathe([[0.001, 0], [0.15, 0], [0.158, 0.1], [0.185, 0.24], [0.205, 0.36], [0.2, 0.43], [0.12, 0.49], [0.06, 0.51], [0.001, 0.51]], M.shirt, 0.66));
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 6, 14).rotateX(Math.PI / 2), M.shirt); collar.position.y = 0.49; spine.add(collar);
  // pescoço e cabeça
  const neck = J.neck = joint(spine, 0, 0.5, 0);
  neck.add(limb(0.058, 0.1, M.skin).rotateX(Math.PI));
  const head = J.head = joint(neck, 0, 0.135, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 16).scale(0.92, 1.08, 1), M.skin); skull.castShadow = true; head.add(skull);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10).scale(1, 0.8, 0.95), M.skin); jaw.position.set(0, -0.06, -0.025); head.add(jaw);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.122, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(0.95, 1.08, 1.05), M.hair);
  hair.rotation.x = 0.35; hair.position.set(0, 0.012, 0.008); hair.castShadow = true; head.add(hair);
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), M.white); w.position.set(sx * 0.04, 0.012, -0.098); w.scale.z = 0.6; head.add(w);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), M.eye); e.position.set(sx * 0.04, 0.012, -0.108); head.add(e);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.009, 0.012), M.hair); brow.position.set(sx * 0.042, 0.042, -0.104); brow.rotation.z = -sx * 0.12; head.add(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6).scale(0.5, 1, 0.8), M.skin); ear.position.set(sx * 0.105, 0, 0.005); head.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.045, 6).rotateX(-Math.PI / 2 - 0.3), M.skin); nose.position.set(0, -0.012, -0.115); head.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.006, 0.01), M.dark); mouth.position.set(0, -0.058, -0.1); head.add(mouth);
  // braços: ombro -> braço (manga curta) -> cotovelo -> antebraço -> mão
  for (const [k, sx] of [['L', -1], ['R', 1]]) {
    const sh = J['shoulder' + k] = joint(spine, sx * 0.205, 0.415, 0);
    sh.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10).scale(1, 0.9, 1), M.shirt));
    sh.add(limb(0.07, 0.17, M.shirt));                            // manga curta
    sh.add(limb(0.056, 0.29, M.skin));
    const el = J['elbow' + k] = joint(sh, 0, -0.27, 0);
    el.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), M.skin));
    el.add(limb(0.05, 0.25, M.skin));
    const hd = J['hand' + k] = joint(el, 0, -0.27, 0);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10).scale(0.65, 1.25, 1), M.skin); palm.position.y = -0.03; palm.castShadow = true; hd.add(palm);
    const thumb = limb(0.014, 0.05, M.skin); thumb.position.set(-sx * 0.0, -0.01, -0.03); thumb.rotation.x = 0.6; hd.add(thumb);
  }
  // pernas: quadril -> coxa (bermuda até o joelho) -> joelho -> canela -> pé com sandália
  for (const [k, sx] of [['L', -1], ['R', 1]]) {
    const hp = J['hip' + k] = joint(body, sx * 0.095, -0.06, 0);
    hp.add(limb(0.098, 0.33, M.shorts));
    hp.add(limb(0.08, 0.43, M.skin));
    const kn = J['knee' + k] = joint(hp, 0, -0.42, 0);
    kn.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), M.skin));
    kn.add(limb(0.066, 0.43, M.skin));
    const ft = J['foot' + k] = joint(kn, 0, -0.43, 0);
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 8).rotateX(Math.PI / 2).scale(1, 0.65, 1), M.skin); foot.position.set(0, -0.02, -0.06); foot.castShadow = true; ft.add(foot);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.25), M.dark); sole.position.set(0, -0.05, -0.06); ft.add(sole);
  }
  // ponta da ferramenta (linha de pesca em 3ª pessoa) e encaixe na mão direita
  const grip = new THREE.Group(); grip.position.set(0, -0.06, 0); grip.rotation.x = -Math.PI / 2; J.handR.add(grip);
  const tip = new THREE.Object3D(); grip.add(tip);

  const rest = {}; // rotação atual de cada junta (suavizada)
  for (const k in J) rest[k] = new THREE.Euler().copy(J[k].rotation);
  const st = { speed: 0, ground: true, swim: false, under: false, swing: 1, pick: 1, action: 'idle', tool: null, charge: 0 };
  let phase = 0, t = 0, toolMesh = null;

  function lookColors(l) { // corpo provisório (antes do modelo carregar)
    look = { ...DEFAULT_LOOK, ...l };
    for (const [k, v] of [['skin', look.skin ?? '#ffcaa3'], ['hair', look.hair ?? '#b26c51'], ['shirt', look.cloth ?? look.shirt], ['shorts', look.shorts]]) M[k].color.set(v);
  }
  function setLook(l) { lookColors(l); if (sk) attachSkinned(); } // editor de personagem: remonta com as peças novas
  lookColors(look);
  function setTool(mesh, len = 0.75) {
    toolMesh?.parent?.remove(toolMesh);
    toolMesh = mesh; tip.position.set(0, 0, 0);
    if (!mesh) return;
    mesh.traverse(o => { if (o.isMesh) o.castShadow = true; });
    if (sk && mesh.userData.y0 === undefined) { // segura perto da ponta do cabo (a cabeça da ferramenta fica em +y)
      mesh.userData.y0 = mesh.position.y; mesh.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(mesh, true); mesh.position.y -= b.min.y + 0.18 * (b.max.y - b.min.y);
    }
    if (sk) { // osso "handslot" do rig: objetos apontam para +y a partir da pegada; desfaz a escala herdada
      sk.hand.add(mesh); sk.model.updateMatrixWorld(true); sk.hand.getWorldScale(_ws0);
      sk.hand.scale.setScalar(1 / _ws0.x); sk.hand.rotation.set(0, TOOL_SPIN, 0);
      mesh.add(tip); tip.position.set(0, len * 0.9 / Math.max(mesh.scale.x, 1e-3), 0);
    } else { grip.add(mesh); grip.add(tip); tip.position.set(0, len * 0.9, 0); }
  }
  const _ws0 = new THREE.Vector3();
  const TOOL_SPIN = 0; // giro da lâmina em volta do cabo (ajuste visual)

  // alvos de rotação por junta para o estado atual
  const T = {};
  const set = (k, x = 0, y = 0, z = 0) => { (T[k] ??= new THREE.Euler()).set(x, y, z); };
  function pose(dt) {
    t += dt;
    for (const k in J) set(k);
    const amp = clamp(st.speed / 4.6, 0, 1.6), run = clamp((st.speed - 5) / 2.5, 0, 1);
    phase += dt * (st.swim ? 3 + st.speed * 1.2 : st.speed * 3.1);
    const s = Math.sin(phase), c = Math.cos(phase);
    let hipsY = 0.98;
    if (st.action === 'rest') { // deitado de costas na rede, mãos atrás da cabeça
      set('body', 1.45); set('shoulderL', 2.6, 0, -0.5); set('shoulderR', 2.6, 0, 0.5); set('elbowL', 2.2); set('elbowR', 2.2);
      set('hipL', 0.1); set('hipR', 0.25, 0, 0.1); set('kneeL', -0.2); set('kneeR', -0.5); set('head', -0.3);
    } else if (st.swim) {
      if (st.speed > 0.4) { // crawl: corpo na horizontal, braçadas alternadas, pernas batendo
        set('body', st.under ? -1.5 : -1.3); set('head', st.under ? 0.4 : 0.9);
        set('shoulderL', phase % (Math.PI * 2), 0, -0.25); set('shoulderR', (phase + Math.PI) % (Math.PI * 2), 0, 0.25);
        set('elbowL', 0.4 + 0.4 * Math.max(0, s)); set('elbowR', 0.4 + 0.4 * Math.max(0, -s));
        set('hipL', Math.sin(t * 9) * 0.3); set('hipR', -Math.sin(t * 9) * 0.3); set('kneeL', -0.25 - Math.max(0, Math.sin(t * 9)) * 0.3); set('kneeR', -0.25 - Math.max(0, -Math.sin(t * 9)) * 0.3);
      } else { // boiando: pernas pedalando devagar, braços abanando
        set('body', -0.25); set('shoulderL', 0.3, 0, -0.9 + Math.sin(t * 2.4) * 0.35); set('shoulderR', 0.3, 0, 0.9 - Math.sin(t * 2.4) * 0.35);
        set('elbowL', 0.5); set('elbowR', 0.5);
        set('hipL', 0.4 + Math.sin(t * 3) * 0.35); set('hipR', 0.4 - Math.sin(t * 3) * 0.35); set('kneeL', -0.7 - Math.sin(t * 3) * 0.3); set('kneeR', -0.7 + Math.sin(t * 3) * 0.3);
      }
    } else if (!st.ground) { // no ar
      set('hipL', 0.7); set('hipR', -0.15); set('kneeL', -1.1); set('kneeR', -0.4);
      set('shoulderL', -0.4, 0, -0.5); set('shoulderR', 0.6, 0, 0.5); set('elbowL', 0.5); set('elbowR', 0.6); set('spine', -0.08);
    } else {
      // passada: coxas em oposição, joelho dobra na volta, braços contrários, quadril sobe e desce
      const legA = (0.5 + 0.25 * run) * Math.min(amp, 1.2);
      set('hipL', s * legA); set('hipR', -s * legA);
      set('kneeL', -Math.max(0, c) * (0.7 + 0.8 * run) * Math.min(amp, 1.2) - 0.04); set('kneeR', -Math.max(0, -c) * (0.7 + 0.8 * run) * Math.min(amp, 1.2) - 0.04);
      set('footL', Math.max(0, -c) * 0.3 * amp); set('footR', Math.max(0, c) * 0.3 * amp);
      set('shoulderL', -s * (0.45 + 0.3 * run) * amp, 0, -0.08); set('shoulderR', s * (0.45 + 0.3 * run) * amp, 0, 0.08);
      set('elbowL', 0.15 + (0.35 + 1.0 * run) * amp); set('elbowR', 0.15 + (0.35 + 1.0 * run) * amp);
      set('spine', -0.05 * amp - 0.18 * run, s * 0.1 * amp); set('head', 0.05 * amp + 0.1 * run, -s * 0.06 * amp);
      hipsY = 0.98 - 0.025 * amp + Math.abs(c) * 0.045 * amp;
      if (amp < 0.1) { // parado: respira e balança de leve
        const b = Math.sin(t * 1.8);
        set('spine', b * 0.015); set('shoulderL', b * 0.03, 0, -0.07 - b * 0.02); set('shoulderR', -b * 0.03, 0, 0.07 + b * 0.02);
        set('elbowL', 0.12); set('elbowR', 0.12); set('head', Math.sin(t * 0.5) * 0.04, Math.sin(t * 0.31) * 0.15);
      }
    }
    // braço direito: ação por cima da locomoção
    if (st.action !== 'rest') {
      if (st.swing < 1) { // golpe: prepara por cima do ombro, desce rápido, volta
        const k = st.swing, up = k < 0.35 ? Math.sin(k / 0.35 * Math.PI / 2) : k < 0.55 ? 1 - (k - 0.35) / 0.2 * 1.3 : -0.3 * (1 - (k - 0.55) / 0.45);
        set('shoulderR', 0.9 + up * 1.9, 0, 0.15); set('elbowR', 0.3 + Math.max(0, up) * 0.9); set('spine', -0.1 - up * 0.1, -up * 0.25);
      } else if (st.action === 'eat') { set('shoulderR', 1.1, 0.3, 0.2); set('elbowR', 2.3); }
      else if (st.action === 'fish') { set('shoulderR', 1.0 - st.charge * 1.6, 0, 0.1); set('elbowR', 0.4 + st.charge * 0.6); }
      else if (st.tool && !st.swim) { const kk = T.shoulderR; kk.x = kk.x * 0.4 + 0.45; T.elbowR.x = 0.9; }
    }
    // suaviza a transição entre poses
    const a = Math.min(1, dt * 14);
    for (const k in J) {
      const r = rest[k], g = T[k];
      r.set(lerp(r.x, g.x, a), lerp(r.y, g.y, a), lerp(r.z, g.z, a));
      J[k].rotation.copy(r);
    }
    body.position.y = lerp(body.position.y, st.swim ? 0.6 : st.action === 'rest' ? 0.35 : hipsY, a);
  }

  // ---------- versão com esqueleto (KayKit) ----------
  let sk = null; // { model, pivot, mixer, act, bones, grip }
  const W8 = { idle: 1, walk: 0, run: 0, jump: 0, chop: 0, pick: 0, lie: 0, eat: 0 };
  function attachSkinned() {
    if (sk) root.remove(sk.pivot); // troca de aparência: sai o modelo antigo
    const model = buildBody(look);
    model.scale.setScalar(MODEL.scale); model.position.y = -MODEL.y0 * MODEL.scale - 0.95; // pés no chão, pivô no quadril
    model.rotation.y = Math.PI; // glTF olha para +z; o jogo usa -z como frente
    const pivot = new THREE.Group(); pivot.position.y = 0.95; pivot.add(model); root.add(pivot);
    body.visible = false;
    const mixer = new THREE.AnimationMixer(model), act = {};
    for (const k in W8) { const c = MODEL.clips[k]; if (!c) continue; const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(W8[k]); act[k] = a; }
    for (const k of ['chop', 'pick']) if (act[k]) act[k].paused = true; // sincronizados com o golpe/coleta do jogo
    const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name] = o; });
    const hand = new THREE.Group(); bones.handslotr?.add(hand);
    sk = { model, pivot, mixer, act, bones, hand };
    if (toolMesh) setTool(toolMesh);
  }
  if (MODEL) attachSkinned(); else waiting.add(attachSkinned);
  const RIGHT = new THREE.Vector3(), FWD = new THREE.Vector3(), _ws = new THREE.Vector3();
  function poseSkinned(dt) {
    const { act, bones, pivot } = sk, k = Math.min(1, dt * 8);
    const run = clamp((st.speed - 1.6) / 1.0, 0, 1), moving = st.speed > 0.35 && st.ground && !st.swim; // personagem chibi: passada curta (medido: andar ≈ 0,6 m/s, correr ≈ 1,2 m/s ao natural)
    const target = { idle: 0, walk: 0, run: 0, jump: 0, chop: 0, pick: 0, lie: 0, eat: 0 };
    if (st.action === 'rest') target.lie = 1;
    else if (st.action === 'eat' && !st.swim) target.eat = 1;
    else if (st.swing < 1 && !st.swim) target.chop = 1;
    else if (st.pick < 1 && !st.swim) target.pick = 1;
    else if (!st.ground && !st.swim) target.jump = 1;
    else if (moving) { target.walk = 1 - run; target.run = run; }
    else target.idle = 1;
    for (const n in act) { W8[n] = lerp(W8[n], target[n], target.chop || target.pick ? 1 : k); act[n].setEffectiveWeight(W8[n]); }
    // passada acompanha a velocidade (evita o pé deslizando)
    // casar o pé com o chão exigiria ~4x: fica natural acelerando pouco (escorrega um tanto, imperceptível no estilo)
    if (act.walk) act.walk.timeScale = clamp(st.speed / 1.2, 0.6, 1.6);
    if (act.run) act.run.timeScale = clamp(st.speed / 3.0, 0.9, 1.9);
    if (act.chop) act.chop.time = Math.min(st.swing, 0.999) * act.chop.getClip().duration; // golpe do jogo = clipe inteiro (impacto perto da metade nos dois)
    if (act.pick) act.pick.time = Math.min(st.pick, 0.999) * act.pick.getClip().duration;
    sk.mixer.update(dt);
    // nadar: corpo deita para frente; braçadas e pernas batendo por cima do "parado"
    const pitch = st.swim ? (st.speed > 0.4 ? (st.under ? -1.45 : -1.3) : -0.3) : moving ? -0.1 * clamp((st.speed - 5) / 2.5, 0, 1) : 0; // no sprint inclina o tronco
    pivot.rotation.x = lerp(pivot.rotation.x, pitch, k);
    pivot.position.y = lerp(pivot.position.y, st.swim ? (st.speed > 0.4 ? 0.62 : 0.55) : 0.95, k); // nadando: corpo dentro d'água (só cabeça e costas de fora)
    root.updateMatrixWorld(true);
    RIGHT.set(1, 0, 0).applyQuaternion(root.quaternion); FWD.set(0, 0, -1).applyQuaternion(root.quaternion);
    if (st.swim) {
      if (st.speed > 0.4) {
        // crawl: cada braço dá a volta inteira (passa por cima d'água e puxa por baixo), um oposto ao outro
        turn(bones.upperarml, RIGHT, -(phase % (Math.PI * 2))); turn(bones.upperarmr, RIGHT, -((phase + Math.PI) % (Math.PI * 2)));
        turn(bones.lowerarml, RIGHT, -0.3); turn(bones.lowerarmr, RIGHT, -0.3);
        turn(bones.upperlegl, RIGHT, Math.sin(t * 9) * 0.35); turn(bones.upperlegr, RIGHT, -Math.sin(t * 9) * 0.35);
      } else {
        turn(bones.upperarml, FWD, -0.9 + Math.sin(t * 2.4) * 0.35); turn(bones.upperarmr, FWD, 0.9 - Math.sin(t * 2.4) * 0.35);
        turn(bones.upperlegl, RIGHT, 0.4 + Math.sin(t * 3) * 0.35); turn(bones.upperlegr, RIGHT, 0.4 - Math.sin(t * 3) * 0.35);
      }
      turn(bones.head, RIGHT, st.speed > 0.4 && !st.under ? 0.9 : 0); // cabeça erguida olhando para frente
    } else if (st.action === 'fish') { turn(bones.upperarmr, RIGHT, -0.9 + st.charge * 1.6); turn(bones.lowerarmr, RIGHT, -0.4); }
    phase += dt * (st.swim ? 3 + st.speed * 1.2 : 0); t += dt;
  }

  return {
    root, joints: J, tip, state: st, setLook, setTool, get look() { return look; }, get skinned() { return !!sk; },
    update(dt) { if (sk) poseSkinned(dt); else pose(dt); },
    // rede: o estado inteiro cabe em poucos números
    packState() { return { p: [root.position.x, root.position.y, root.position.z, root.rotation.y], s: +st.speed.toFixed(2), g: st.ground ? 1 : 0, w: st.swim ? (st.under ? 2 : 1) : 0, sw: +st.swing.toFixed(2), pk: +st.pick.toFixed(2), a: st.action, t: st.tool, c: +st.charge.toFixed(2) }; },
    applyState(m) {
      root.position.set(m.p[0], m.p[1], m.p[2]); root.rotation.y = m.p[3];
      Object.assign(st, { speed: m.s, ground: !!m.g, swim: m.w > 0, under: m.w === 2, swing: m.sw, pick: m.pk ?? 1, action: m.a, tool: m.t, charge: m.c });
    },
  };
}
