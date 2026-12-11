// Ambiente sonoro por bioma, todo sintetizado (WebAudio, sem arquivos):
// ondas, vento, chuva e cachoeira são ruídos filtrados em laço; mata de dia (pios) e de noite (grilos, sapos)
// são eventos curtos; debaixo d'água tudo passa por um filtro abafado. Volumes cruzam suavemente.
export function createAmbience(ac, master) {
  // filtro "debaixo d'água" entre o master e a saída
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000;
  master.disconnect(); master.connect(lp).connect(ac.destination);
  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // camada contínua: ruído -> filtros -> ganho (com LFO opcional para ondas que vêm e vão)
  const layer = (filters, lfoHz = 0, lfoDepth = 0) => {
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true; src.playbackRate.value = 0.5 + Math.random() * 0.5;
    let node = src;
    for (const [type, f, q] of filters) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q ?? 0.7; node.connect(b); node = b; }
    const swell = ac.createGain(); swell.gain.value = 1; node.connect(swell);
    if (lfoHz) { const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = lfoHz; og.gain.value = lfoDepth; o.connect(og).connect(swell.gain); o.start(); }
    const g = ac.createGain(); g.gain.value = 0; swell.connect(g).connect(master); src.start();
    return g;
  };
  const L = {
    waves: layer([['lowpass', 520], ['highpass', 60]], 0.11, 0.6),
    wind: layer([['bandpass', 420, 0.6]], 0.07, 0.5),
    rain: layer([['highpass', 1400], ['lowpass', 7000]]),
    falls: layer([['bandpass', 900, 0.4]], 0.9, 0.08),
    insects: layer([['bandpass', 5200, 6]], 7, 0.9), // grilos: tremolo rápido
    under: layer([['lowpass', 260]], 0.3, 0.3),
  };
  const set = (g, v, tau = 0.6) => g.gain.setTargetAtTime(v, ac.currentTime, tau);
  const tone = (f, dur, gain, f2, delay = 0, type = 'sine') => {
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  };
  let evT = 1;
  // env: { coast 0..1, alt 0..1, forest 0..1, lake 0..1, falls 0..1, night, rain 0..1, under, cave, birds 0..1 }
  function update(dt, env) {
    lp.frequency.setTargetAtTime(env.under ? 550 : 20000, ac.currentTime, 0.15);
    const out = env.cave || env.under ? 0 : 1;
    set(L.waves, (0.05 + 0.22 * env.coast) * (env.cave ? 0 : 1));
    set(L.wind, (0.02 + 0.12 * env.alt + 0.08 * env.rain) * out);
    set(L.rain, 0.16 * env.rain * out);
    set(L.falls, 0.25 * env.falls * out);
    set(L.insects, (env.night ? 0.03 + 0.05 * env.forest : 0.008 * env.forest) * out * (1 - env.rain * 0.7));
    set(L.under, env.under ? 0.18 : 0, 0.2);
    // eventos: pássaros de dia, sapos à noite perto do lago, bolhas debaixo d'água
    if ((evT -= dt) > 0) return;
    evT = 0.6 + Math.random() * 2.2;
    if (env.under) { for (let i = 0; i < 3; i++) tone(500 + Math.random() * 600, 0.06, 0.04, 900 + Math.random() * 600, i * 0.07); return; }
    if (env.cave || env.rain > 0.6) return;
    if (!env.night && Math.random() < 0.35 + 0.5 * env.forest) { // canto: 2-4 notas que sobem
      const f = 2000 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 3), g = 0.012 + 0.02 * env.forest;
      for (let i = 0; i < n; i++) tone(f * (1 + i * 0.08), 0.09, g, f * (1.3 + i * 0.1), i * 0.13);
    }
    if (!env.night && env.birds > 0.2 && Math.random() < 0.3) tone(1500, 0.35, 0.02 * env.birds, 900, 0, 'triangle'); // gaivota
    if (env.night && env.lake > 0.2 && Math.random() < 0.5) for (let i = 0; i < 2; i++) tone(140 + Math.random() * 30, 0.16, 0.05 * env.lake, 110, i * 0.22, 'square'); // sapo
  }
  // trovão: ruído grave que cresce e some
  function thunder(delay, power) {
    const t = ac.currentTime + delay, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise; f.type = 'lowpass'; f.frequency.value = 160;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * Math.max(0.2, power), t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + 2.8);
  }
  return { update, thunder };
}
