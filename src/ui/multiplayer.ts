import { DIFFICULTIES } from '../game/ai';
import { LOOK_PRESETS } from '../game/looks';
import { NetClient, playerId, serverUrl, type NetStatus } from '../net/client';
import { cleanName, MAX_PLAYERS, PROTOCOL, type S2C } from '../net/protocol';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

type RoomMsg = Extract<S2C, { t: 'room' }>;

export interface MpHooks {
  sfx(name: 'menu' | 'back' | 'go'): void;
  assist(): boolean;
  /** Server started (or resumed) a race. */
  start(m: Extract<S2C, { t: 'start' }>): void;
  /** Snapshot or results for the running race. */
  race(m: S2C): void;
  /** The room went back to its lobby after a race. */
  lobby(): void;
  /** Connection status changed (for the in-race banner). */
  status(s: NetStatus): void;
  /** Player left the room entirely. */
  left(): void;
}

const SESSION = 'capykart.room';

/** Create/join screen, the lobby, and the connection to the room server. */
export class Multiplayer {
  net: NetClient | null = null;
  room: RoomMsg | null = null;
  readonly pid = playerId();
  name = 'CapyRacer';
  look = 0;
  private readonly hooks: MpHooks;
  private readonly url = serverUrl();

  constructor(hooks: MpHooks) {
    this.hooks = hooks;
    try {
      this.name = cleanName(localStorage.getItem('capykart.name') ?? 'CapyRacer');
      this.look = Number(localStorage.getItem('capykart.look') ?? 0) || 0;
    } catch {
      /* defaults */
    }
    $('mpName').addEventListener('input', () => {
      this.name = cleanName(($('mpName') as HTMLInputElement).value);
      this.save();
    });
    const code = $('mpCode') as HTMLInputElement;
    code.addEventListener('input', () => (code.value = code.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)));
    code.addEventListener('keydown', (e) => e.key === 'Enter' && this.join());
    $('mpCreate').addEventListener('click', () => this.create());
    $('mpJoinBtn').addEventListener('click', () => this.join());
    $('mpBack').addEventListener('click', () => this.close(true));
    $('readyBtn').addEventListener('click', () => {
      const me = this.meInRoom();
      this.net?.send({ t: 'ready', ready: !me?.ready });
      this.hooks.sfx('menu');
    });
    $('startBtn').addEventListener('click', () => {
      this.net?.send({ t: 'start' });
      this.hooks.sfx('go');
    });
    $('leaveBtn').addEventListener('click', () => this.leave());
    $('lobbyOpts').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b || !this.isHost) return;
      const k = b.dataset.k!;
      const v = b.dataset.v!;
      this.net?.send({ t: 'settings', settings: k === 'laps' ? { laps: Number(v) } : k === 'cpuFill' ? { cpuFill: v === '1' } : k === 'items' ? { items: v === '1' } : { difficulty: v as never } });
      this.hooks.sfx('menu');
    });
    for (const id of ['mpLooks', 'lobbyLooks']) {
      $(id).addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest('button');
        if (!b) return;
        this.look = Number(b.dataset.look);
        this.save();
        this.net?.send({ t: 'look', look: this.look });
        this.renderLooks();
        this.hooks.sfx('menu');
      });
    }
  }

  get enabled(): boolean {
    return !!this.url;
  }

  get isHost(): boolean {
    return !!this.meInRoom()?.host;
  }

  get inRoom(): boolean {
    return !!this.room;
  }

  private meInRoom() {
    return this.room?.players.find((p) => p.pid === this.pid);
  }

  private save(): void {
    try {
      localStorage.setItem('capykart.name', this.name);
      localStorage.setItem('capykart.look', String(this.look));
    } catch {
      /* ignore */
    }
  }

  open(): void {
    $('mp').hidden = false;
    ($('mpName') as HTMLInputElement).value = this.name;
    this.renderLooks();
    this.showLobby(!!this.room);
    if (!this.url) {
      this.status("Online races aren't switched on for this build yet.");
      ($('mpCreate') as HTMLButtonElement).disabled = true;
      ($('mpJoinBtn') as HTMLButtonElement).disabled = true;
    }
  }

  close(back = false): void {
    $('mp').hidden = true;
    if (back) this.hooks.sfx('back');
  }

  get isOpen(): boolean {
    return !$('mp').hidden;
  }

  private showLobby(on: boolean): void {
    $('mpJoin').hidden = on;
    $('mpLobby').hidden = !on;
    if (on) this.renderLobby();
  }

  private status(msg: string): void {
    $('mpStatus').textContent = msg;
    $('lobbyStatus').textContent = msg;
  }

  private ensureNet(): NetClient {
    if (this.net) return this.net;
    const net = new NetClient(this.url);
    net.onMessage = (m) => this.onMessage(m);
    net.onStatus = (s) => {
      if (s === 'connecting') this.status('Connecting…');
      else if (s === 'reconnecting') this.status(this.room ? 'Reconnecting…' : 'Waking up the race server. This can take up to a minute…');
      else if (s === 'open') this.status('');
      else if (s === 'closed' && this.room) this.status('Lost the connection. Check your internet and try again.');
      this.hooks.status(s);
    };
    this.net = net;
    return net;
  }

  private hello() {
    return { pid: this.pid, name: this.name, look: this.look, assist: this.hooks.assist(), v: PROTOCOL };
  }

  create(): void {
    this.hooks.sfx('go');
    this.ensureNet().connect({ t: 'create', ...this.hello() });
  }

  join(code?: string): void {
    const c = (code ?? ($('mpCode') as HTMLInputElement).value).toUpperCase().trim();
    if (c.length !== 4) {
      this.status('Room codes are 4 letters.');
      return;
    }
    this.hooks.sfx('go');
    this.ensureNet().connect({ t: 'join', code: c, ...this.hello() });
  }

  /** After a page reload, quietly rejoin the room this tab was in. */
  resume(): boolean {
    if (!this.url) return false;
    let code: string | null = null;
    try {
      code = sessionStorage.getItem(SESSION);
    } catch {
      /* ignore */
    }
    if (!code) return false;
    this.ensureNet().connect({ t: 'join', code, ...this.hello() });
    return true;
  }

  leave(): void {
    this.net?.send({ t: 'leave' });
    this.net?.close();
    this.net = null;
    this.room = null;
    try {
      sessionStorage.removeItem(SESSION);
    } catch {
      /* ignore */
    }
    this.hooks.sfx('back');
    this.showLobby(false);
    this.status('');
    this.hooks.left();
  }

  backToLobby(): void {
    this.net?.send({ t: 'lobby' });
  }

  private onMessage(m: S2C): void {
    if (m.t === 'room') {
      const was = this.room?.state;
      this.room = m;
      try {
        sessionStorage.setItem(SESSION, m.code);
      } catch {
        /* ignore */
      }
      this.net?.rememberJoin({ t: 'join', code: m.code, ...this.hello() });
      if (!$('mp').hidden) this.showLobby(true);
      if (m.state === 'lobby' && was && was !== 'lobby') this.hooks.lobby();
      this.renderLobby();
    } else if (m.t === 'start') {
      this.hooks.start(m);
    } else if (m.t === 'error') {
      this.status(m.msg);
      if (m.code === 'no-room' || m.code === 'started' || m.code === 'full' || m.code === 'version') {
        try {
          sessionStorage.removeItem(SESSION);
        } catch {
          /* ignore */
        }
        if (this.room) {
          this.room = null;
          this.hooks.left();
        }
        this.net?.close();
        this.net = null;
        this.showLobby(false);
      }
    } else {
      this.hooks.race(m);
    }
  }

  private renderLooks(): void {
    const html = LOOK_PRESETS.map(
      (p) => `<button role="radio" aria-checked="${p.id === this.look}" data-look="${p.id}" class="${p.id === this.look ? 'on' : ''}"><i style="background:${p.look.kart}"></i>${p.label}</button>`,
    ).join('');
    $('mpLooks').innerHTML = html;
    $('lobbyLooks').innerHTML = html;
  }

  renderLobby(): void {
    const r = this.room;
    if (!r) return;
    $('lobbyCode').textContent = r.code;
    const rows: string[] = r.players.map((p) => {
      const col = LOOK_PRESETS[p.look]?.look.kart ?? '#fff';
      const badges = [p.host ? '<span class="badge host">HOST</span>' : '', !p.connected ? '<span class="badge off">AWAY</span>' : p.ready ? '<span class="badge ok">READY</span>' : ''].join('');
      return `<li class="${p.pid === this.pid ? 'me' : ''}"><i style="background:${col}"></i><span class="nm">${esc(p.name)}${p.pid === this.pid ? ' (you)' : ''}</span>${badges}</li>`;
    });
    for (let i = r.players.length; i < MAX_PLAYERS; i++) rows.push(`<li class="${r.settings.cpuFill ? 'cpu' : 'open'}"><i style="background:transparent"></i><span class="nm">${r.settings.cpuFill ? 'CPU racer' : 'Open seat'}</span></li>`);
    $('slots').innerHTML = rows.join('');

    const host = this.isHost;
    const seg = (k: string, opts: [string, string][], cur: string) =>
      `<div class="seg">${opts.map(([v, l]) => `<button data-k="${k}" data-v="${v}" class="${v === cur ? 'on' : ''}" ${host ? '' : 'disabled'}>${l}</button>`).join('')}</div>`;
    $('lobbyOpts').innerHTML = [
      `<div class="opt"><span>Laps</span>${seg('laps', [['1', '1'], ['3', '3'], ['5', '5']], String(r.settings.laps))}</div>`,
      `<div class="opt"><span>Items</span>${seg('items', [['1', 'On'], ['0', 'Off']], r.settings.items ? '1' : '0')}</div>`,
      `<div class="opt"><span>Fill seats with CPUs</span>${seg('cpuFill', [['1', 'On'], ['0', 'Off']], r.settings.cpuFill ? '1' : '0')}</div>`,
      `<div class="opt"><span>CPU difficulty</span>${seg('difficulty', DIFFICULTIES.map((d) => [d.id, d.label]), r.settings.difficulty)}</div>`,
    ].join('');
    const me = this.meInRoom();
    const waiting = r.players.filter((p) => !p.host && p.connected && !p.ready).map((p) => p.name);
    ($('readyBtn') as HTMLButtonElement).hidden = host;
    $('readyBtn').textContent = me?.ready ? 'NOT READY' : 'READY';
    const start = $('startBtn') as HTMLButtonElement;
    start.hidden = !host;
    start.disabled = waiting.length > 0 || r.state !== 'lobby';
    if (r.state !== 'lobby') this.status('Race in progress…');
    else if (host) this.status(waiting.length ? `Waiting for ${waiting.join(', ')} to be ready` : r.players.length === 1 ? 'Share the code, or start now against CPUs.' : 'Everyone is ready!');
    else this.status(me?.ready ? 'Waiting for the host to start…' : 'Tap READY when you are set.');
  }
}
