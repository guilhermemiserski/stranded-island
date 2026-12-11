// Servidor do modo online: serve o jogo (arquivos estáticos, sem cache) e o WebSocket /net na MESMA porta,
// para um único link (rede local ou túnel) bastar. Guarda o mundo compartilhado e salva em server/world.json.
//   npm run online            -> http://localhost:5173 (amigos na rede: http://<seu-ip>:5173)
// Mundo compartilhado: estado dos recursos (hp/dep por índice), construções, relógio. Inventário/status: de cada um.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || process.argv[2] || 5173);
const WORLD_FILE = path.join(ROOT, 'server', 'world.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const PRIVATE = /^(server|\.git|\.claude|\.backup|node_modules)(\/|$)/; // nada disso vai para a rede

// ---------- arquivos ----------
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const file = path.resolve(ROOT, rel);
  rel = path.relative(ROOT, file).split(path.sep).join('/');
  if (rel.startsWith('..') || path.isAbsolute(rel) || PRIVATE.test(rel)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('não encontrado'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
});

// ---------- mundo ----------
let world = { nodes: {}, structs: null, clock: null };
try { world = { ...world, ...JSON.parse(fs.readFileSync(WORLD_FILE, 'utf8')) }; console.log('mundo carregado de', path.relative(ROOT, WORLD_FILE)); } catch { console.log('mundo novo (o primeiro jogador a entrar semeia o mundo)'); }
let dirty = false;
const saveWorld = () => { if (!dirty) return; fs.writeFileSync(WORLD_FILE, JSON.stringify(world)); dirty = false; };
setInterval(saveWorld, 20000).unref();
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { saveWorld(); process.exit(0); });

// ---------- rede ----------
const wss = new WebSocketServer({ server, path: '/net', maxPayload: 2 * 1024 * 1024 });
const players = new Map(); // ws -> { id, name, st }
let nextId = 1;
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
const others = (from, m) => { const s = JSON.stringify(m); for (const ws of players.keys()) if (ws !== from && ws.readyState === 1) ws.send(s); };
const cleanLook = l => (l && typeof l === 'object') ? Object.fromEntries(Object.entries(l).filter(([k, v]) => /^[a-z]{2,8}$/.test(k) && (v == null || /^[#\w]{1,16}$/.test(String(v)))).slice(0, 12)) : null;
const clean = s => String(s ?? '').replace(/[<>&"]/g, '').trim().slice(0, 20) || 'Náufrago';

wss.on('connection', ws => {
  const me = { id: nextId++, name: 'Náufrago', st: null, look: null };
  players.set(ws, me);
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    switch (m.t) {
      case 'hello':
        me.name = clean(m.name); me.look = cleanLook(m.look);
        send(ws, { t: 'welcome', id: me.id, world, fresh: world.structs == null, players: [...players.values()].filter(p => p !== me && p.st).map(p => ({ id: p.id, name: p.name, s: p.st, look: p.look })) });
        others(ws, { t: 'join', id: me.id, name: me.name, look: me.look });
        console.log(`+ ${me.name} (#${me.id}) — ${players.size} online`);
        break;
      case 'seed': // primeiro jogador num servidor novo: o mundo dele vira o compartilhado
        if (world.structs == null && m.world) { world = { nodes: m.world.nodes ?? {}, structs: m.world.structs ?? [], clock: m.world.clock ?? null }; dirty = true; }
        break;
      case 'st': me.st = m.s; others(ws, { t: 'st', id: me.id, s: m.s }); break;
      case 'node':
        if (!Number.isInteger(m.i) || m.i < 0) return;
        if (m.hp == null && m.dep == null) delete world.nodes[m.i]; else world.nodes[m.i] = [m.hp ?? null, m.dep ?? null];
        dirty = true; others(ws, { t: 'node', i: m.i, hp: m.hp ?? null, dep: m.dep ?? null });
        break;
      case 'structs':
        if (!Array.isArray(m.list)) return;
        world.structs = m.list; dirty = true; others(ws, { t: 'structs', list: m.list });
        break;
      case 'clock': // o mais adiantado vence (quem dorme passa a noite para todos)
        if (typeof m.v === 'number' && (world.clock == null || m.v > world.clock)) { world.clock = m.v; dirty = true; others(ws, { t: 'clock', v: m.v }); }
        break;
      case 'name': me.name = clean(m.name); others(ws, { t: 'join', id: me.id, name: me.name, look: me.look }); break;
      case 'look': me.look = cleanLook(m.look); others(ws, { t: 'join', id: me.id, name: me.name, look: me.look }); break;
    }
  });
  ws.on('close', () => { players.delete(ws); others(ws, { t: 'bye', id: me.id }); console.log(`- ${me.name} (#${me.id}) — ${players.size} online`); });
});

server.listen(PORT, () => {
  console.log(`Ilha Náufraga online em http://localhost:${PORT}`);
  console.log('Na mesma rede, os amigos abrem http://<IP deste PC>:' + PORT + '  ·  pela internet: um túnel para esta porta');
});
