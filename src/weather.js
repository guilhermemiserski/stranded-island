// Clima na tela: chuva (riscos em volta da câmera, sem alocação por quadro) e raios nas tempestades.
// O estado do tempo vem de logic.weatherAt (determinístico); aqui só o visual e a transição suave.
import * as THREE from 'three';
import { WEATHER, weatherAt } from './logic.js';

const N = 1800, BOX = 36, H = 26;
export function createWeather(scene) {
  const pos = new Float32Array(N * 6), seed = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { seed[i * 3] = Math.random() * BOX; seed[i * 3 + 1] = Math.random() * H; seed[i * 3 + 2] = Math.random() * BOX; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xbfcad6, transparent: true, opacity: 0, depthWrite: false, fog: true });
  const rain = new THREE.LineSegments(geo, mat); rain.frustumCulled = false; scene.add(rain);
  const st = { rain: 0, dark: 0, flash: 0, nextBolt: 8, kind: 'clear', t: 0 };

  // devolve o estado suavizado (chuva, escurecimento, clarão) para céu e áudio
  function update(dt, hours, cam, hidden, onThunder) {
    const w = WEATHER[st.kind = weatherAt(hours)];
    const a = Math.min(1, dt * 0.25); // ~4 s para mudar
    st.rain += (w.rain - st.rain) * a; st.dark += (w.dark - st.dark) * a; st.t += dt;
    // raios: só na tempestade, com trovão atrasado pela "distância"
    st.flash = Math.max(0, st.flash - dt * 4);
    if (st.kind === 'storm' && !hidden && (st.nextBolt -= dt) <= 0) {
      st.nextBolt = 6 + Math.random() * 14; st.flash = 1;
      const delay = 0.4 + Math.random() * 2.5; onThunder?.(delay, 1 - delay / 3);
    }
    rain.visible = st.rain > 0.02 && !hidden;
    if (!rain.visible) return st;
    mat.opacity = 0.35 * st.rain + 0.25 * st.flash;
    const fall = 22, wind = 3.5, len = 0.55 + st.rain * 0.4, t = st.t;
    const ox = cam.x - BOX / 2, oz = cam.z - BOX / 2, oy = cam.y - H * 0.4;
    const n = Math.floor(N * st.rain);
    for (let i = 0; i < N; i++) {
      const k = i * 6;
      if (i >= n) { pos[k] = pos[k + 3] = 1e6; continue; } // só desenha a densidade atual
      const y = ((seed[i * 3 + 1] - t * fall) % H + H) % H;
      const x = ((seed[i * 3] + t * wind - (cam.x % BOX)) % BOX + BOX) % BOX, z = ((seed[i * 3 + 2] - (cam.z % BOX)) % BOX + BOX) % BOX;
      pos[k] = ox + x; pos[k + 1] = oy + y; pos[k + 2] = oz + z;
      pos[k + 3] = ox + x - wind * 0.03; pos[k + 4] = oy + y + len; pos[k + 5] = oz + z;
    }
    geo.attributes.position.needsUpdate = true;
    return st;
  }
  return { update, state: st, mesh: rain };
}
