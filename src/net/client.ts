import type { C2S, S2C } from './protocol';

export type NetStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed' | 'blocked';

/**
 * One WebSocket to the room server with automatic reconnection. The last create/join message is
 * remembered and re-sent after a reconnect, so a dropped phone rejoins its room on its own.
 */
export class NetClient {
  private ws: WebSocket | null = null;
  private hello: C2S | null = null;
  retries = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  status: NetStatus = 'idle';
  rtt = 0.1;
  onMessage: (m: S2C) => void = () => {};
  onStatus: (s: NetStatus) => void = () => {};
  readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  connect(hello: C2S): void {
    this.hello = hello;
    this.retries = 0;
    this.open();
  }

  /** After creating a room, reconnections should join it rather than make a new one. */
  rememberJoin(hello: C2S): void {
    this.hello = hello;
  }

  private setStatus(s: NetStatus): void {
    this.status = s;
    this.onStatus(s);
  }

  private open(): void {
    if (this.timer) clearTimeout(this.timer);
    this.setStatus(this.retries ? 'reconnecting' : 'connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.scheduleRetry();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retries = 0;
      this.setStatus('open');
      if (this.hello) this.send(this.hello);
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 2000);
    };
    ws.onmessage = (e) => {
      let m: S2C;
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (m.t === 'pong') this.rtt = this.rtt * 0.7 + ((performance.now() - m.c) / 1000) * 0.3;
      this.onMessage(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.pingTimer) clearInterval(this.pingTimer);
      if (this.status === 'closed') return;
      // 1008: the server refused this web address (its allowed-origins list). Retrying won't help.
      if (e.code === 1008) {
        this.setStatus('blocked');
        return;
      }
      this.scheduleRetry();
    };
    ws.onerror = () => ws.close();
  }

  private scheduleRetry(): void {
    this.retries++;
    if (this.retries > 12) {
      this.setStatus('closed');
      return;
    }
    this.setStatus('reconnecting');
    const wait = Math.min(8000, 400 * 2 ** (this.retries - 1));
    this.timer = setTimeout(() => this.open(), wait);
  }

  send(m: C2S): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  close(): void {
    this.setStatus('closed');
    if (this.timer) clearTimeout(this.timer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.hello = null;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}

/** The studio's hosted room server (Render). */
export const LIVE_SERVER = 'wss://capykart-server.onrender.com';

/** Where the room server lives: ?server= override, saved choice, build setting, or local dev. */
export function serverUrl(): string {
  try {
    const q = new URLSearchParams(location.search).get('server');
    if (q) {
      localStorage.setItem('capykart.server', q);
      return q;
    }
    const saved = localStorage.getItem('capykart.server');
    if (saved) return saved;
  } catch {
    /* storage may be unavailable */
  }
  const built = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (built) return built;
  const h = location.hostname;
  if (h === 'localhost' || h === '127.0.0.1' || /^\d+\.\d+\.\d+\.\d+$/.test(h) || h.endsWith('.local')) return `ws://${h}:8787`;
  return LIVE_SERVER;
}

/** A stable anonymous id for this device, so a dropped player gets their seat back. */
export function playerId(): string {
  const make = () => 'p-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    let id = localStorage.getItem('capykart.pid');
    if (!id) {
      id = make();
      localStorage.setItem('capykart.pid', id);
    }
    return id;
  } catch {
    return make();
  }
}
