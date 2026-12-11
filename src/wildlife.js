// Fauna da ilha: borboletas (dia, perto de frutas silvestres = dica de comida), vaga-lumes (noite, mata e lago)
// e galinhas-do-mato (andam, ciscam, fogem do jogador; botam nos ninhos). Instanciado, sem alocação por quadro,
// e só simula o que está perto da câmera.
import * as THREE from 'three';
import { heightAt } from './world.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export function createWildlife(scene, { fruitSpots, forestSpots, nestSpots }) {
  const group = new THREE.Group(); scene.add(group);

  // ---- borboletas: duas asas instanciadas que batem ----
  const BF = Math.min(60, fruitSpots.length * 3);
  const wingGeo = new THREE.PlaneGeometry(0.12, 0.09).translate(0.06, 0, 0).rotateX(-Math.PI / 2);
  const wingMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: true });
  const wl = new THREE.InstancedMesh(wingGeo, wingMat, BF), wr = new THREE.InstancedMesh(wingGeo, wingMat, BF);
  wl.frustumCulled = wr.frustumCulled = false; group.add(wl, wr);
  const PAL = [0xffc93c, 0xff7b54, 0x7ecbff, 0xffffff, 0xd78bff, 0xfff176];
  const bflies = Array.from({ length: BF }, (_, i) => {
    const sp = fruitSpots[i % fruitSpots.length], c = PAL[i % PAL.length];
    wl.setColorAt(i, _c.set(c)); wr.setColorAt(i, _c.set(c));
    return { ax: sp.x, az: sp.z, x: sp.x, z: sp.z, y: 1, a: Math.random() * 6.28, ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 0.6 };
  });

  // ---- vaga-lumes: pontos que piscam ----
  const FF = Math.min(220, forestSpots.length * 10);
  const fpos = new Float32Array(FF * 3), fph = new Float32Array(FF), fanchor = [];
  for (let i = 0; i < FF; i++) { const s = forestSpots[i % forestSpots.length]; fanchor.push([s.x + (Math.random() - 0.5) * 14, s.z + (Math.random() - 0.5) * 14]); fph[i] = Math.random() * 20; }
  const fgeo = new THREE.BufferGeometry(); fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3)); fgeo.setAttribute('ph', new THREE.BufferAttribute(fph, 1));
  const fmat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uOn: { value: 0 } },
    vertexShader: 'attribute float ph; uniform float uT; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vA = pow(max(0.0, sin(uT * 1.3 + ph)), 6.0); gl_PointSize = 70.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uOn; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA * uOn; gl_FragColor = vec4(vec3(0.75, 1.0, 0.35) * a, 1.0); }',
  });
  const flies = new THREE.Points(fgeo, fmat); flies.frustumCulled = false; group.add(flies);

  // ---- galinhas-do-mato (provisório em primitivas) ----
  const hen = new THREE.Group();
  const brown = new THREE.MeshStandardMaterial({ color: 0x8a4f2a, roughness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a3a2a, roughness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc8322a, roughness: 0.7 }), yel = new THREE.MeshStandardMaterial({ color: 0xe0a53a, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8).scale(0.85, 0.8, 1.25), brown); body.position.y = 0.26; hen.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6).rotateX(-0.9), dark); tail.position.set(0, 0.36, 0.2); hen.add(tail);
  const head = new THREE.Group(); head.position.set(0, 0.42, -0.16); hen.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), brown));
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.07), red); comb.position.set(0, 0.07, 0); head.add(comb);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 4).rotateX(-Math.PI / 2), yel); beak.position.set(0, -0.01, -0.08); head.add(beak);
  for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4), yel); leg.position.set(sx * 0.05, 0.08, 0); leg.name = sx < 0 ? 'L' : 'R'; hen.add(leg); }
  hen.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const hens = nestSpots.flatMap((n, k) => [0, 1].map(j => {
    const g = hen.clone(); group.add(g);
    return { g, head: g.children[2], legs: [g.getObjectByName('L'), g.getObjectByName('R')], ax: n.x, az: n.z, x: n.x + j * 2, z: n.z + 1, dir: Math.random() * 6.28, t: Math.random() * 3, mode: 'walk', flee: 0 };
  }));

  let time = 0;
  // p: posição do jogador; light: 0 noite .. 1 dia; rain 0..1
  function update(dt, cam, p, light, rain) {
    time += dt;
    const day = light > 0.35 && rain < 0.5;
    // borboletas
    let any = false;
    bflies.forEach((b, i) => {
      if (!day || Math.hypot(cam.x - b.ax, cam.z - b.az) > 60) { wl.setMatrixAt(i, HIDE); wr.setMatrixAt(i, HIDE); return; }
      any = true;
      const dp = Math.hypot(p.x - b.x, p.z - b.z);
      b.a += dt * (Math.sin(time * 0.7 + b.ph) * 1.6 + (dp < 2.5 ? 4 : 0));
      const v = b.sp * (dp < 2.5 ? 3 : 1);
      b.x += Math.cos(b.a) * v * dt; b.z += Math.sin(b.a) * v * dt;
      const dx = b.x - b.ax, dz = b.z - b.az, r = Math.hypot(dx, dz);
      if (r > 3.5) { b.a = Math.atan2(-dz, -dx) + (Math.random() - 0.5); } // volta para perto da planta
      b.y = heightAt(b.x, b.z) + 0.8 + Math.sin(time * 1.7 + b.ph) * 0.35 + (dp < 2.5 ? 1 : 0);
      const flap = Math.sin(time * 22 + b.ph) * 0.9;
      _p.set(b.x, b.y, b.z);
      _q.setFromEuler(_e.set(0, -b.a, flap)); wl.setMatrixAt(i, _m.compose(_p, _q, _s.set(1, 1, 1)));
      _q.setFromEuler(_e.set(0, -b.a + Math.PI, flap)); wr.setMatrixAt(i, _m.compose(_p, _q, _s));
    });
    wl.instanceMatrix.needsUpdate = wr.instanceMatrix.needsUpdate = true;
    wl.visible = wr.visible = any;
    // vaga-lumes
    fmat.uniforms.uT.value = time; fmat.uniforms.uOn.value += ((light < 0.25 && rain < 0.4 ? 1 : 0) - fmat.uniforms.uOn.value) * Math.min(1, dt);
    flies.visible = fmat.uniforms.uOn.value > 0.01;
    if (flies.visible) {
      for (let i = 0; i < FF; i++) {
        const [ax, az] = fanchor[i], k = i * 3, t = time * 0.3 + fph[i];
        fpos[k] = ax + Math.sin(t * 1.3) * 2.5; fpos[k + 2] = az + Math.cos(t * 0.9) * 2.5;
        fpos[k + 1] = heightAt(fpos[k], fpos[k + 2]) + 0.6 + Math.sin(t * 2.1) * 0.5;
      }
      fgeo.attributes.position.needsUpdate = true;
    }
    // galinhas: andam/ciscam perto do ninho; correm do jogador; à noite somem (empoleiradas)
    for (const h of hens) {
      const near = Math.hypot(cam.x - h.x, cam.z - h.z) < 70;
      h.g.visible = near && light > 0.2;
      if (!h.g.visible) continue;
      const dp = Math.hypot(p.x - h.x, p.z - h.z);
      if (dp < 5) { h.mode = 'flee'; h.flee = 1.5; h.dir = Math.atan2(h.x - p.x, h.z - p.z) + (Math.random() - 0.5) * 0.6; }
      if ((h.t -= dt) <= 0 && h.mode !== 'flee') { h.t = 1 + Math.random() * 3; h.mode = Math.random() < 0.45 ? 'peck' : 'walk'; h.dir += (Math.random() - 0.5) * 2; }
      if (h.mode === 'flee' && (h.flee -= dt) <= 0) h.mode = 'walk';
      const sp = h.mode === 'flee' ? 3.2 : h.mode === 'walk' ? 0.5 : 0;
      if (Math.hypot(h.x - h.ax, h.z - h.az) > 14 && h.mode !== 'flee') h.dir = Math.atan2(h.ax - h.x, h.az - h.z);
      const nx = h.x + Math.sin(h.dir) * sp * dt, nz = h.z + Math.cos(h.dir) * sp * dt;
      if (heightAt(nx, nz) > 1.6) { h.x = nx; h.z = nz; } else h.dir += Math.PI * 0.8;
      h.g.position.set(h.x, heightAt(h.x, h.z), h.z); h.g.rotation.y = h.dir + Math.PI;
      const step = sp > 0 ? Math.sin(time * (sp > 1 ? 26 : 12)) : 0;
      h.legs[0].rotation.x = step * 0.6; h.legs[1].rotation.x = -step * 0.6;
      h.head.rotation.x = h.mode === 'peck' ? Math.max(0, Math.sin(time * 9)) * 0.9 : 0;
    }
  }
  return { group, update };
}
