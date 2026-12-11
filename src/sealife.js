// Vida no mar e no céu: cardumes (instanciados), tartarugas na lagoa, golfinhos saltando ao largo e gaivotas.
// Tudo decorativo e barato: só anima o que está perto da câmera.
import * as THREE from 'three';
import * as W from './world.js';
import { waveHeight } from './visuals.js';

const { SEA, heightAt } = W;
const rnd = (() => { let s = 99; return () => ((s = Math.imul(s ^ (s >>> 15), 2654435761) + 0x6D2B79F5 | 0) >>> 0) / 4294967296; })();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();

function fishGeo() {
  const body = new THREE.SphereGeometry(0.1, 10, 8).scale(0.4, 0.85, 1.5);
  const tail = new THREE.ConeGeometry(0.09, 0.16, 4).rotateX(-Math.PI / 2).scale(0.2, 1, 1).translate(0, 0, 0.2); // leque largo atrás
  const g = new THREE.BufferGeometry().copy(body); // junta à mão para não depender de utils aqui
  const pa = [...body.toNonIndexed().attributes.position.array, ...tail.toNonIndexed().attributes.position.array];
  g.index = null; g.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.computeVertexNormals();
  return g;
}

export function createSeaLife(scene) {
  const group = new THREE.Group(); scene.add(group);
  // ---- cardumes: centro vagueia num raio; cada peixe orbita o centro com ruído ----
  const spots = [[W.REEF.x, W.REEF.z, 10, 1.5, 7], [W.REEF.x + 22, W.REEF.z + 14, 14, 0.6, 1.2], [128, 0, 30, 0.8, 2.5], [150, 40, 25, 0.8, 3], [-60, 175, 25, 1, 4], [W.LAGOON_SHORE.x - 25, W.LAGOON_SHORE.z - 8, 14, 0.5, 1]];
  const PER = 36, palette = [0xf2c94c, 0x56ccf2, 0xf2994a, 0xbbdefb, 0x6fcf97, 0xeb5757];
  const fishMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 });
  const fish = new THREE.InstancedMesh(fishGeo(), fishMat, spots.length * PER); fish.frustumCulled = false; group.add(fish);
  const schools = spots.map(([x, z, r, d0, d1], si) => ({ x, z, r, d0, d1, cx: x, cz: z, a: rnd() * 6.28, sp: 0.15 + rnd() * 0.1,
    f: Array.from({ length: PER }, () => ({ o: rnd() * 6.28, rr: 0.6 + rnd() * 2.2, y: rnd(), w: 0.8 + rnd() * 0.8 })), color: palette[si % palette.length] }));
  schools.forEach((sc, si) => sc.f.forEach((_, i) => fish.setColorAt(si * PER + i, _c.set(sc.color).offsetHSL((rnd() - 0.5) * 0.05, 0, (rnd() - 0.5) * 0.15))));
  // ---- tartarugas na lagoa ----
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x5a6b3a, roughness: 0.7 }), skinMat = new THREE.MeshStandardMaterial({ color: 0x8a9a6a, roughness: 0.8 });
  const turtles = Array.from({ length: 3 }, (_, i) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8).scale(1, 0.38, 1.25), shellMat));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6).scale(1, 0.8, 1.3), skinMat); head.position.set(0, 0, -0.48); g.add(head);
    g.userData.fl = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4).scale(sz < 0 ? 2.2 : 1.2, 0.2, 0.8), skinMat);
      p.position.set(sx * 0.32, -0.02, sz * 0.25); g.add(p); return p;
    });
    g.userData.a = i * 2.1; group.add(g); return g;
  });
  // ---- golfinhos: arco para fora d'água de tempos em tempos ----
  const dolMat = new THREE.MeshStandardMaterial({ color: 0x7d8e9c, roughness: 0.35 });
  const dolGeo = (() => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8).scale(0.75, 0.75, 2.6), dolMat));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 8).rotateX(-Math.PI / 2), dolMat); beak.position.z = -1.15; g.add(beak);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 4).scale(0.3, 1, 1.4), dolMat); fin.position.set(0, 0.38, 0.1); fin.rotation.x = 0.5; g.add(fin);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.22), dolMat); tail.position.z = 1.1; g.add(tail);
    return g;
  })();
  const dolphins = Array.from({ length: 3 }, (_, i) => { const d = dolGeo.clone(); d.visible = false; d.userData = { t: 3 + i * 4, dur: 1.4 }; group.add(d); return d; });
  // ---- gaivotas: de dia algumas circulam sobre cardumes (dica de pesca); outras pousam na areia e
  // levantam voo quando o jogador chega perto; à noite todas pousam ----
  const birdMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.8, side: THREE.DoubleSide });
  const beach = []; // pontos de pouso na areia seca, em volta da ilha
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * 6.283 + 0.13, c = Math.cos(a), sn = Math.sin(a);
    let d = 40; while (d < 230 && heightAt(c * d, sn * d) > SEA + 0.15) d += 0.5;
    const x = c * (d - 3.5), z = sn * (d - 3.5);
    if (heightAt(x, z) > SEA + 0.2 && heightAt(x, z) < SEA + 3) beach.push({ x, z });
  }
  const SCHOOLS_WITH_BIRDS = [1, 2, 3, 5];
  const birds = Array.from({ length: 14 }, (_, i) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.25, 4, 6).rotateX(Math.PI / 2), birdMat));
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.16).translate(-0.28, 0, 0).rotateX(-Math.PI / 2), birdMat), wr = wl.clone(); wr.scale.x = -1;
    g.add(wl, wr);
    const circler = i < SCHOOLS_WITH_BIRDS.length * 2, spot = beach[(i * 5) % beach.length];
    g.userData = { wl, wr, circler, school: SCHOOLS_WITH_BIRDS[i % SCHOOLS_WITH_BIRDS.length], mode: circler ? 'circle' : 'rest', spot,
      x: spot.x, y: heightAt(spot.x, spot.z), z: spot.z, a: rnd() * 6.28, r: 9 + rnd() * 8, h: 10 + rnd() * 8, sp: 0.35 + rnd() * 0.2, ph: rnd() * 6, t: 0, cx: 0, cz: 0 };
    group.add(g); return g;
  });
  const nearSchool = (x, z, maxD = 16) => schools.some((sc, i) => SCHOOLS_WITH_BIRDS.includes(i) && Math.hypot(x - sc.cx, z - sc.cz) < maxD);

  let time = 0;
  function update(dt, cam, splash, player = cam, light = 1) {
    time += dt;
    // cardumes perto da câmera
    let n = 0;
    schools.forEach((sc, si) => {
      const near = Math.hypot(cam.x - sc.x, cam.z - sc.z) < 90;
      sc.a += dt * sc.sp;
      sc.cx = sc.x + Math.cos(sc.a) * sc.r * 0.6; sc.cz = sc.z + Math.sin(sc.a * 1.3) * sc.r * 0.6;
      const floor = heightAt(sc.cx, sc.cz), depth = SEA - floor;
      sc.f.forEach((f, i) => {
        if (!near || depth < 0.6) { fish.setMatrixAt(si * PER + i, _m.makeScale(0, 0, 0)); n++; return; }
        const ang = f.o + time * f.w * 0.9, r = f.rr;
        const x = sc.cx + Math.cos(ang) * r, z = sc.cz + Math.sin(ang) * r;
        const y = Math.max(heightAt(x, z) + 0.25, SEA - Math.min(depth - 0.3, sc.d0 + f.y * (sc.d1 - sc.d0)));
        _e.set(0, -ang + (f.w > 0 ? Math.PI : 0) + Math.sin(time * 9 + i) * 0.15, 0); _q.setFromEuler(_e);
        fish.setMatrixAt(si * PER + i, _m.compose(_p.set(x, Math.min(y, SEA - 0.25), z), _q, _s.setScalar(0.45 + f.y * 0.4)));
        n++;
      });
    });
    fish.instanceMatrix.needsUpdate = true; if (fish.instanceColor) fish.instanceColor.needsUpdate = false;
    // tartarugas
    turtles.forEach((g, i) => {
      const u = g.userData; u.a += dt * 0.05;
      const cx = W.LAGOON_SHORE.x * 1.18, cz = W.LAGOON_SHORE.z * 1.18, r = 14 + i * 6;
      const x = cx + Math.cos(u.a + i) * r, z = cz + Math.sin(u.a + i) * r, fl = heightAt(x, z);
      g.position.set(x, Math.max(fl + 0.3, Math.min(SEA - 0.45, fl + 1.2)), z);
      g.rotation.y = -(u.a + i) + Math.PI; g.visible = Math.hypot(cam.x - x, cam.z - z) < 80;
      u.fl.forEach((p, k) => { p.rotation.y = Math.sin(time * 2 + k) * 0.5 * (k < 2 ? 1 : 0.4); });
    });
    // golfinhos
    dolphins.forEach((d, i) => {
      const u = d.userData; u.t -= dt;
      if (u.t > 0 && !d.visible) return;
      if (!d.visible) { // novo salto no mar aberto, a uns 60-110 m da câmera
        const a = rnd() * 6.28, r = 60 + rnd() * 50, x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r;
        if (W.coastDist(x, z) > -25) { u.t = 1; return; }
        Object.assign(u, { x, z, dir: rnd() * 6.28, k: 0, splashed: false }); d.visible = true;
      }
      u.k += dt / u.dur;
      const k = u.k, fx = Math.sin(u.dir), fz = Math.cos(u.dir), along = (k - 0.5) * 7;
      d.position.set(u.x + fx * along, SEA - 0.6 + Math.sin(k * Math.PI) * 2.4, u.z + fz * along);
      d.rotation.set(Math.cos(k * Math.PI) * 0.9, u.dir + Math.PI, 0, 'YXZ'); // nariz para cima na subida
      if (k > 0.9 && !u.splashed) { u.splashed = true; splash?.(d.position.x, SEA, d.position.z); }
      if (k >= 1) { d.visible = false; u.t = 4 + rnd() * 10; }
    });
    // gaivotas
    const day = light > 0.3;
    birds.forEach(g => {
      const u = g.userData;
      const dp = Math.hypot(player.x - u.x, player.z - u.z);
      if (u.mode === 'rest' && (dp < 9 || (day && u.circler))) { u.mode = 'fly'; u.t = 10 + rnd() * 10; u.cx = u.x; u.cz = u.z; u.a = rnd() * 6.28; u.y += 0.3; }
      if (u.mode === 'circle' && !day) { u.mode = 'land'; u.spot = beach[Math.floor(rnd() * beach.length)]; }
      if (u.mode === 'fly' && (u.t -= dt) <= 0) { u.mode = u.circler && day ? 'circle' : 'land'; if (u.mode === 'land') u.spot = beach[Math.floor(rnd() * beach.length)]; }
      let flying = true;
      if (u.mode === 'circle' || u.mode === 'fly') { // plana em círculo (sobre o cardume ou onde levantou voo)
        const sc = schools[u.school], cx = u.mode === 'circle' ? sc.cx : u.cx, cz = u.mode === 'circle' ? sc.cz : u.cz;
        u.a += dt * u.sp;
        const tx = cx + Math.cos(u.a) * u.r, tz = cz + Math.sin(u.a) * u.r, ty = SEA + u.h + Math.sin(u.a * 2) * 1.5;
        const k = Math.min(1, dt * 1.5); u.x += (tx - u.x) * k; u.y += (ty - u.y) * k; u.z += (tz - u.z) * k;
        g.rotation.set(0, Math.PI - u.a, 0.35);
      } else if (u.mode === 'land') { // desce até o ponto de pouso
        const gy = heightAt(u.spot.x, u.spot.z), dx = u.spot.x - u.x, dz = u.spot.z - u.z, d = Math.hypot(dx, dz);
        const v = Math.min(d, 9 * dt); u.x += dx / (d || 1) * v; u.z += dz / (d || 1) * v; u.y += (gy + Math.min(d * 0.4, 12) - u.y) * Math.min(1, dt * 2);
        g.rotation.set(0, Math.atan2(-dx, -dz), 0);
        if (d < 0.3) { u.mode = 'rest'; u.y = gy; }
      } else { // pousada: bica a areia de vez em quando
        flying = false; u.y = heightAt(u.x, u.z) + 0.1;
        g.rotation.set(Math.max(0, Math.sin(time * 1.3 + u.ph)) > 0.92 ? 0.5 : 0, g.rotation.y, 0);
      }
      g.position.set(u.x, u.y, u.z);
      g.visible = Math.hypot(cam.x - u.x, cam.z - u.z) < 220;
      const flap = flying ? Math.sin(time * 9 + u.ph) * (u.mode === 'land' || Math.sin(time * 0.7 + u.ph) > 0.3 ? 0.6 : 0.08) : -1.2; // pousada: asas fechadas
      u.wl.rotation.z = flap; u.wr.rotation.z = -flap;
    });
  }
  return { group, update, nearSchool };
}
// boia na onda (para o personagem e objetos)
export const surfaceY = (x, z, t, depth) => SEA + waveHeight(x, z, t, depth);
