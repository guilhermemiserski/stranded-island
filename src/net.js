// Modo online (cliente). Conecta sozinho quando o jogo é servido por server/server.mjs (WebSocket /net);
// no servidor simples (tools/serve.py) a conexão falha em silêncio e o jogo segue solo.
// O jogo entrega um "hooks" com o que ler/aplicar; este módulo não conhece o resto do código.
const NAME_KEY = 'stranded-island-name';
export const net = { online: false, id: null, players: new Map(), name: '' };

export function startNet(h) {
  net.name = localStorage.getItem(NAME_KEY) || `Náufrago ${100 + Math.floor(Math.random() * 900)}`;
  localStorage.setItem(NAME_KEY, net.name);
  let ws, lastStructs = '', stT = 0, clockT = 0, retry = 0;
  const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };

  function connect() {
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/net`); } catch { return; }
    ws.onopen = () => { retry = 0; send({ t: 'hello', name: net.name, look: h.myLook() }); };
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      switch (m.t) {
        case 'welcome':
          net.online = true; net.id = m.id;
          if (m.fresh) send({ t: 'seed', world: h.snapshot() }); // servidor novo: o meu mundo vira o de todos
          else { h.applySnapshot(m.world); lastStructs = JSON.stringify(h.getStructs()); }
          for (const p of m.players) { net.players.set(p.id, { name: p.name, look: p.look }); h.remote(p.id, p.s, p.name, p.look); }
          h.status(); h.toast(`Online como ${net.name} · ${net.players.size + 1} na ilha`);
          break;
        case 'join': { const had = net.players.has(m.id); net.players.set(m.id, { ...net.players.get(m.id), name: m.name, look: m.look }); h.rename(m.id, m.name); if (!had) h.toast(`${m.name} chegou na ilha`); h.status(); break; }
        case 'bye': { const p = net.players.get(m.id); net.players.delete(m.id); h.remote(m.id, null); if (p) h.toast(`${p.name} saiu`); h.status(); break; }
        case 'st': { if (!net.players.has(m.id)) net.players.set(m.id, { name: '…' }); const p = net.players.get(m.id); h.remote(m.id, m.s, p.name, p.look); break; }
        case 'node': h.applyNode(m.i, m.hp, m.dep); break;
        case 'structs': h.setStructs(m.list); lastStructs = JSON.stringify(m.list); break;
        case 'clock': h.setClock(m.v); break;
      }
    };
    ws.onclose = () => {
      const was = net.online; net.online = false;
      for (const id of net.players.keys()) h.remote(id, null);
      net.players.clear(); h.status();
      if (was) { h.toast('Conexão perdida — tentando de novo…'); }
      if (was || retry > 0) setTimeout(connect, Math.min(10000, 1000 * 2 ** retry++)); // só insiste se já esteve online
    };
    ws.onerror = () => {}; // servidor sem /net = modo solo
  }
  connect();

  return {
    // chamado todo quadro pelo jogo
    tick(dt) {
      if (!net.online) return;
      if ((stT += dt) > 0.1) { stT = 0; send({ t: 'st', s: h.myState() }); } // 10x/s
      if ((clockT += dt) > 1) { // 1x/s: relógio e construções (compara a lista inteira: poucas dezenas)
        clockT = 0; send({ t: 'clock', v: h.getClock() });
        const s = JSON.stringify(h.getStructs());
        if (s !== lastStructs) { lastStructs = s; send({ t: 'structs', list: JSON.parse(s) }); }
      }
    },
    node(i, hp, dep) { if (net.online) send({ t: 'node', i, hp, dep }); },
    resync() { if (net.online) { ws.close(); } }, // reconecta e recebe o mundo de novo (ex.: depois de carregar um save local)
    look() { send({ t: 'look', look: h.myLook() }); }, // editor de personagem: os outros veem a troca
    rename(name) { net.name = String(name).trim().slice(0, 20) || net.name; localStorage.setItem(NAME_KEY, net.name); send({ t: 'name', name: net.name }); h.status(); },
  };
}
