// Animais: cervo (foge), veado-galheiro (defende o território), lobo (caça você; à noite vem em matilha atacar a base).
// Modelos animados do Quaternius (assets/animals, CC0) no estilo da ilha (stylize); até carregarem, um corpo de primitivas.
// Regras de vida/saque em logic.js (SPECIES, hitAnimal); paredes e estacas chegam por ctx/opts (blocked, bite).
// ponytail: simulação local (cada jogador online tem os seus bichos e matilhas); sincronizar pelo servidor se a caça em grupo importar.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SPECIES, hitAnimal } from './logic.js';
import { stylize } from './style.js';

const ATTACK = { deer: 'Attack_Headbutt', stag: 'Attack_Headbutt', wolf: 'Attack' };
const MODEL = {}; // type -> { scene, clips, scale, y0 }
const EYE_GEO = new THREE.SphereGeometry(0.03, 6, 4), EYE_MAT = new THREE.MeshBasicMaterial({ color: 0xffd04a, fog: false });

// corpo provisório: barril + cabeça + 4 pernas (só até o GLB carregar)
function fallback({ part, merge, Box, Dod }, type) {
  const c = { deer: [0xb07a4a, 0x8a5a36], stag: [0x8a6440, 0x5e4430], wolf: [0x8a8f94, 0x5a5e62] }[type];
  const body = merge(part(Dod(0.5), c[0], { y: 0.75, sx: 0.7, sy: 0.7, sz: 1.3 }), part(Box(0.26, 0.28, 0.4), c[1], { y: 1.0, z: 0.7 }));
  const leg = part(Box(0.1, 0.55, 0.1), c[1], { y: -0.27 });
  return { body, leg, hips: [[0.18, 0.55, 0.42], [-0.18, 0.55, 0.42], [0.18, 0.55, -0.42], [-0.18, 0.55, -0.42]] };
}

// spawns: [{ type, x, z }]; opts: { heightAt, isLand(x, z), blocked(x, z, r) -> peça | null, part, merge, Box, Dod, mat }
export function createCreatures(scene, spawns, opts) {
  const { heightAt, isLand, blocked } = opts;
  const group = new THREE.Group(); scene.add(group);
  const list = [];

  function play(a, name, once = false) {
    const M = MODEL[a.type]; if (!a.mixer || !M.clips[name] || (a.cur === name && !once)) return;
    const act = a.acts[name] ??= a.mixer.clipAction(M.clips[name]);
    act.reset(); act.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); act.clampWhenFinished = once; act.timeScale = 1;
    act.fadeIn(0.18).play(); if (a.curAct && a.curAct !== act) a.curAct.fadeOut(0.18);
    a.cur = name; a.curAct = act; if (once) a.lock = M.clips[name].duration;
  }
  function dress(a) { // troca o provisório pelo modelo animado
    const M = MODEL[a.type]; if (!M || a.mixer) return;
    a.g.clear();
    const m = SkeletonUtils.clone(M.scene); m.scale.setScalar(M.scale); m.position.y = -M.y0 * M.scale; a.g.add(m);
    a.mixer = new THREE.AnimationMixer(m); a.acts = {}; a.cur = null; a.legs = [];
    const head = a.type === 'wolf' && m.getObjectByName('Head');
    if (head) { // olhos que brilham no escuro: no corpo, onde a cabeça fica na pose de descanso (o osso tem escala do arquivo)
      a.g.updateMatrixWorld(true); const hp = a.g.worldToLocal(head.getWorldPosition(new THREE.Vector3()));
      a.eyes = new THREE.Group(); a.eyes.position.copy(hp);
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(EYE_GEO, EYE_MAT); e.position.set(sx * 0.07, 0.06, 0.16); a.eyes.add(e); }
      a.g.add(a.eyes); a.eyes.visible = false;
    }
    if (a.mode === 'dead') play(a, 'Death', true); else play(a, 'Idle');
  }
  function make(type, x, z, extra = {}) {
    const f = fallback(opts, type), g = new THREE.Group(); g.rotation.order = 'YXZ'; // giro, depois inclinação
    const body = new THREE.Mesh(f.body, opts.mat); body.castShadow = true; g.add(body);
    const legs = f.hips.map(([hx, hy, hz]) => { const l = new THREE.Mesh(f.leg, opts.mat); l.position.set(hx, hy, hz); g.add(l); return l; });
    group.add(g);
    const a = { type, def: SPECIES[type], g, legs, home: { x, z }, x, z, dir: Math.random() * 6.28, hp: SPECIES[type].hp, angry: 0, calm: 0, mode: 'walk', t: Math.random() * 3, cd: 0, kx: 0, kz: 0, hurtT: 0, phase: 0, dead: 0, lock: 0, lunge: 0, ...extra };
    list.push(a); dress(a); return a;
  }
  for (const s of spawns) make(s.type, s.x, s.z);
  const gl = new GLTFLoader();
  for (const type of Object.keys(SPECIES)) gl.load(`assets/animals/${type}.glb`, gltf => {
    stylize(gltf.scene); gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const box = new THREE.Box3().setFromObject(gltf.scene, true), size = box.getSize(new THREE.Vector3());
    const clips = {}; for (const c of gltf.animations) if (!c.name.includes('|')) clips[c.name] = c; // o arquivo repete cada clipe com prefixo
    MODEL[type] = { scene: gltf.scene, clips, scale: SPECIES[type].len / Math.max(size.x, size.z), y0: box.min.y };
    for (const a of list) if (a.type === type) dress(a);
  }, undefined, e => console.warn('animal não carregou, usando provisório:', type, e?.message ?? e));

  const reset = a => Object.assign(a, { x: a.home.x, z: a.home.z, hp: a.def.hp, angry: 0, calm: 0, mode: 'walk', dead: 0, kx: 0, kz: 0, lock: 0 });
  const remove = a => { group.remove(a.g); list.splice(list.indexOf(a), 1); };
  let time = 0;

  // ctx: { p (jogador), night, inCave, base {x,z} | null, hurt(dmg, a), aggro(a), bite(peça, dmg, a) }
  function update(dt, ctx) {
    time += dt; group.visible = !ctx.inCave;
    if (ctx.inCave) return;
    const { p } = ctx;
    for (const a of [...list]) {
      const d = Math.hypot(p.x - a.x, p.z - a.z), D = a.def;
      if (a.mode === 'dead') { // animação de morte, fica um pouco, afunda; renasce em casa (matilha não volta)
        a.dead += dt;
        if (!a.mixer) a.g.rotation.z = Math.min(Math.PI / 2, a.dead * 5);
        a.g.position.y = heightAt(a.x, a.z) - Math.max(0, a.dead - 5) * 0.4;
        a.g.visible = a.dead < 7.5;
        if (a.mixer && a.g.visible) a.mixer.update(dt);
        if (a.raid && a.dead > 8) remove(a);
        else if (a.dead > 240 && Math.hypot(p.x - a.home.x, p.z - a.home.z) > 60) { reset(a); a.g.rotation.z = 0; play(a, 'Idle'); }
        continue;
      }
      a.g.visible = d < 110;
      if (!a.g.visible) { if (a.raid && !ctx.night) remove(a); continue; }
      a.angry = Math.max(0, a.angry - dt); a.calm = Math.max(0, a.calm - dt); a.cd = Math.max(0, a.cd - dt); a.hurtT = Math.max(0, a.hurtT - dt * 4); a.lock = Math.max(0, a.lock - dt);
      // decide o que fazer
      let tx = p.x, tz = p.z; // alvo de quem persegue
      if (a.raid) { // matilha: de noite vai para a base (ou para você, se estiver nela); ao amanhecer foge e some
        if (!ctx.night || a.calm > 0) { a.mode = 'flee'; if (d > 70) { remove(a); continue; } }
        else { a.mode = 'chase'; if (ctx.base && Math.hypot(p.x - ctx.base.x, p.z - ctx.base.z) > 30) { tx = ctx.base.x; tz = ctx.base.z; } }
      } else {
        const aggroR = ctx.night && D.aggroNight ? D.aggroNight : D.aggro ?? 0;
        if (D.temper === 'shy') { if (d < 8 || a.angry > 0) a.mode = 'flee'; else if (a.mode === 'flee') a.mode = 'walk'; }
        else if (a.calm <= 0 && (a.angry > 0 || d < aggroR)) { if (a.mode !== 'chase') { a.mode = 'chase'; ctx.aggro?.(a); } }
        else if (a.mode === 'chase') a.mode = 'walk';
        if (a.mode === 'chase' && Math.hypot(a.x - a.home.x, a.z - a.home.z) > 38) { a.mode = 'walk'; a.angry = 0; a.calm = 6; } // longe demais de casa: desiste
      }
      let sp = 0;
      const dt2 = Math.hypot(tx - a.x, tz - a.z);
      if (a.mode === 'flee') { a.dir = Math.atan2(a.x - p.x, a.z - p.z) + Math.sin(time * 2 + a.home.x) * 0.5; sp = D.run; }
      else if (a.mode === 'chase') {
        a.dir = Math.atan2(tx - a.x, tz - a.z);
        if (tx === p.x && d < D.r + 1.0) { if (a.cd <= 0) { a.cd = 1.4; a.lunge = 1; play(a, ATTACK[a.type], true); ctx.hurt(D.dmg, a); } } // morde você
        else if (dt2 > 1.5) sp = a.lock > 0 ? 0 : D.run;
      } else {
        if ((a.t -= dt) <= 0) { a.t = 2 + Math.random() * 4; a.mode = Math.random() < 0.4 ? 'idle' : 'walk'; a.dir += (Math.random() - 0.5) * 2.2; }
        if (Math.hypot(a.x - a.home.x, a.z - a.home.z) > 16) a.dir = Math.atan2(a.home.x - a.x, a.home.z - a.z);
        sp = a.mode === 'walk' ? D.walk : 0;
      }
      // anda (sem entrar na água nem atravessar paredes) + empurrão do golpe
      const nx = a.x + (Math.sin(a.dir) * sp + a.kx) * dt, nz = a.z + (Math.cos(a.dir) * sp + a.kz) * dt;
      const wall = blocked(nx, nz, D.r);
      if (wall) {
        if (a.mode === 'chase') { sp = 0; if (a.cd <= 0) { a.cd = 1.4; a.lunge = 1; play(a, ATTACK[a.type], true); ctx.bite(wall, D.dmg, a); } } // morde a parede no caminho
        else { a.dir += Math.PI * 0.7; a.t = 0.5; }
      } else if (isLand(nx, nz)) { a.x = nx; a.z = nz; } else { a.dir += Math.PI * 0.7; a.t = 0.5; }
      a.kx *= Math.max(0, 1 - dt * 6); a.kz *= Math.max(0, 1 - dt * 6);
      const ov = D.r + 0.45 - Math.hypot(a.x - p.x, a.z - p.z); // não atravessa o jogador
      if (ov > 0 && d > 1e-3) { a.x += (a.x - p.x) / d * ov; a.z += (a.z - p.z) / d * ov; }
      // pose / animação
      a.lunge = Math.max(0, a.lunge - dt * 3);
      a.g.position.set(a.x, heightAt(a.x, a.z), a.z);
      a.g.scale.setScalar(1 + a.hurtT * 0.08);
      if (a.eyes) a.eyes.visible = !!ctx.night;
      if (a.mixer) {
        a.g.rotation.set(0, a.dir, 0);
        if (a.lock <= 0) {
          if (sp > D.walk * 1.5) { play(a, 'Gallop'); a.curAct.timeScale = Math.min(1.6, Math.max(0.7, sp / 6)); }
          else if (sp > 0) { play(a, 'Walk'); a.curAct.timeScale = Math.min(1.6, Math.max(0.6, sp / 1.1)); }
          else play(a, a.mode === 'chase' ? 'Idle' : (a.home.x * 7 + Math.floor(time / 8)) % 3 < 1 ? 'Eating' : 'Idle'); // às vezes pasta
        }
        if (d < 70) a.mixer.update(dt);
      } else { // provisório: pernas em pêndulo
        a.phase += dt * sp * 3.2;
        const sw = sp > 0 ? Math.sin(a.phase) * Math.min(0.9, 0.35 + sp * 0.1) : 0;
        a.legs.forEach((l, i) => { l.rotation.x = (i === 0 || i === 3 ? sw : -sw); });
        a.g.rotation.set(-a.lunge * 0.25, a.dir, 0);
      }
    }
  }
  // golpe vindo de (fx, fz) (jogador ou estaca)
  function hit(a, dmg, fx, fz) {
    const r = hitAnimal(a, dmg), d = Math.hypot(a.x - fx, a.z - fz) || 1;
    a.kx = (a.x - fx) / d * 5; a.kz = (a.z - fz) / d * 5; a.hurtT = 1; a.calm = 0;
    if (r.killed) { a.mode = 'dead'; a.dead = 0; play(a, 'Death', true); }
    else if (a.lock <= 0) play(a, 'Idle_HitReact_Left', true);
    return r;
  }
  // matilha noturna: nasce nos pontos dados e corre para a base
  const raid = (type, points) => points.map(p => make(type, p.x, p.z, { raid: true, mode: 'chase', angry: 999 }));
  const alive = () => list.filter(a => a.mode !== 'dead' && a.g.visible);
  const calmAll = () => { for (const a of list) { a.angry = 0; a.calm = 20; if (a.mode === 'chase') a.mode = a.raid ? 'flee' : 'walk'; } };
  return { group, list, update, hit, alive, calmAll, raid };
}
