import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { S2C } from '../src/net/protocol';
import { ProfileService, storeFromEnv } from './profiles';
import { courseKey } from '../src/game/race';
import { recordStoreFromEnv, RecordService } from './records';
import { TimeTrials, ttStoreFromEnv } from './timetrials';
import { finishHooks, RoomManager, type Conn } from './rooms';

/**
 * CAPY KART room server. One process holds every room in memory; rooms vanish when empty.
 * Run: npm run server (dev) or node server/dist/index.js after npm run build:server.
 */

const PORT = Number(process.env.PORT ?? 8787);
// Compared by host name only (http or https, any letter case, with or without a trailing slash),
// so a site served before its HTTPS certificate is ready still gets in. The studio's own
// addresses are always allowed; ALLOWED_ORIGINS on Render can add more.
const normOrigin = (o: string) => o.trim().replace(/^["']|["']$/g, '').replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
const BUILT_IN = ['tinymana.github.io', 'capykart.com', 'www.capykart.com'];
const EXTRA = (process.env.ALLOWED_ORIGINS ?? '').split(/[,\s]+/).map(normOrigin).filter(Boolean);
const ORIGINS = EXTRA.length ? [...new Set([...BUILT_IN, ...EXTRA])] : [];
const manager = new RoomManager();
const { store, kind } = storeFromEnv();
const profiles = new ProfileService(store);
const records = new RecordService(recordStoreFromEnv());
const tt = new TimeTrials(ttStoreFromEnv());
// Online races are run by this server, so their times count as records without further checks.
finishHooks.push((course, laps, race, cc) => {
  for (const r of race.racers) {
    if (!r.isPlayer || !r.lapTimes.length) continue;
    const total = r.lapTimes.length === laps ? r.lapTimes.reduce((a, b) => a + b, 0) : 0;
    void records.submit({ course: courseKey(course, cc), name: r.name, lap: Math.min(...r.lapTimes), race: total, laps }, true);
  }
});

function cors(origin: string): Record<string, string> {
  const allow = !ORIGINS.length || ORIGINS.includes(normOrigin(origin)) ? origin || '*' : `https://${ORIGINS[0]}`;
  return { 'access-control-allow-origin': allow, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' };
}

const http = createServer((req, res) => {
  const origin = String(req.headers.origin ?? '');
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, game: 'capykart', rooms: manager.rooms.size, profiles: kind.split(':')[0] }));
    return;
  }
  if (req.url?.startsWith('/api/')) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors(origin)).end();
      return;
    }
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > (req.url === '/api/tt' ? 300_000 : 64_000)) req.destroy();
    });
    req.on('end', async () => {
      const send = (code: number, data: unknown) => {
        res.writeHead(code, { 'content-type': 'application/json', ...cors(origin) });
        res.end(JSON.stringify(data));
      };
      try {
        const m = JSON.parse(body || '{}');
        const addr = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
        let out: unknown;
        if (req.url === '/api/records') out = { records: await records.all(), tt: await tt.records() };
        else if (req.url === '/api/tt') out = await tt.submit(m, addr);
        else if (req.url === '/api/ttboard') out = { top: await tt.top(String(m.course ?? ''), 10) };
        else if (req.url === '/api/ttghost') out = { ghost: await tt.ghost(String(m.course ?? ''), m.name ? String(m.name) : undefined) };
        else if (req.url === '/api/record') out = await records.submit(m, false, addr);
        else if (req.url === '/api/register') out = await profiles.register(m.name, m.pin, m.profile);
        else if (req.url === '/api/login') out = await profiles.login(m.name, m.pin, addr);
        else if (req.url === '/api/save') out = await profiles.save(m.token, m.profile);
        else return send(404, { error: 'not-found' });
        send((out as { error?: string }).error ? 400 : 200, out);
      } catch {
        send(500, { error: 'server' });
      }
    });
    return;
  }
  res.writeHead(404).end();
});

const wss = new WebSocketServer({ server: http, maxPayload: 4096 });

wss.on('connection', (ws: WebSocket, req) => {
  const origin = req.headers.origin ?? '';
  if (ORIGINS.length && !ORIGINS.includes(normOrigin(origin))) {
    console.log(`refused a game from origin "${origin}" (allowed: ${ORIGINS.join(', ')})`);
    ws.close(1008, 'origin not allowed');
    return;
  }
  const conn: Conn = {
    send(m: S2C) {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
    },
    close() {
      ws.close();
    },
  };
  let alive = true;
  ws.on('pong', () => (alive = true));
  const beat = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, 15000);
  ws.on('message', (data) => manager.message(conn, data.toString()));
  ws.on('close', () => {
    clearInterval(beat);
    manager.disconnect(conn);
  });
  ws.on('error', () => ws.terminate());
});

// Fixed real-time tick for every room.
let last = performance.now();
setInterval(() => {
  const now = performance.now();
  manager.advance(Math.min(0.25, (now - last) / 1000));
  last = now;
}, 1000 / 60);

http.listen(PORT, () => console.log(`capykart server on :${PORT} (profiles: ${kind})`));
