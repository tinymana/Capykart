import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { S2C } from '../src/net/protocol';
import { RoomManager, type Conn } from './rooms';

/**
 * CAPY KART room server. One process holds every room in memory; rooms vanish when empty.
 * Run: npm run server (dev) or node server/dist/index.js after npm run build:server.
 */

const PORT = Number(process.env.PORT ?? 8787);
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const manager = new RoomManager();

const http = createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, game: 'capykart', rooms: manager.rooms.size }));
    return;
  }
  res.writeHead(404).end();
});

const wss = new WebSocketServer({ server: http, maxPayload: 4096 });

wss.on('connection', (ws: WebSocket, req) => {
  const origin = req.headers.origin ?? '';
  if (ORIGINS.length && !ORIGINS.includes(origin)) {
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

http.listen(PORT, () => console.log(`capykart server on :${PORT}`));
