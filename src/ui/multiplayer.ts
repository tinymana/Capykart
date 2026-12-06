import { WEATHERS, type Weather, type WeatherPick } from '../game/weather';
import { courseById } from '../game/courses';
import { DIFFICULTIES } from '../game/ai';
import { CAPY_OPTIONS, type RacerLook } from '../game/cosmetics';
import { KART_BY_ID } from '../game/karts';
import { NetClient, playerId, serverUrl, type NetStatus } from '../net/client';
import { cleanName, MAX_PLAYERS, PROTOCOL, type S2C } from '../net/protocol';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

type RoomMsg = Extract<S2C, { t: 'room' }>;

export interface MpHooks {
  sfx(name: 'menu' | 'back' | 'go'): void;
  assist(): boolean;
  /** The player's racer (from their profile) and name. */
  look(): RacerLook;
  name(): string;
  setName(name: string): void;
  /** Open the creator; Multiplayer reopens when it closes. */
  customize(): void;
  /** Server started (or resumed) a race. */
  start(m: Extract<S2C, { t: 'start' }>): void;
  /** The host picked a course: build it now, while everyone waits in the lobby. */
  preload(course: string, cc: number, weather?: Weather): void;
  /** Host only: open the course picker for the room. */
  pickCourse(current: string, cc: 50 | 100 | 150 | 200, done: (id: string) => void): void;
  /** Snapshot or results for the running race. */
  race(m: S2C): void;
  /** The room went back to its lobby after a race. */
  lobby(): void;
  /** Connection status changed (for the in-race banner). */
  status(s: NetStatus): void;
  /** Someone new came into the lobby. */
  joined?(): void;
  /** Player left the room entirely. */
  left(): void;
}

const SESSION = 'capykart.room';

/** Create/join screen, the lobby, and the connection to the room server. */
export class Multiplayer {
  net: NetClient | null = null;
  room: RoomMsg | null = null;
  readonly pid = playerId();
  private readonly hooks: MpHooks;
  private readonly url = serverUrl();

  constructor(hooks: MpHooks) {
    this.hooks = hooks;
    $('mpName').addEventListener('input', () => this.hooks.setName(cleanName(($('mpName') as HTMLInputElement).value)));
    for (const id of ['mpCustomize', 'lobbyCustomize']) $(id).addEventListener('click', () => {
      this.hooks.sfx('menu');
      this.close();
      this.hooks.customize();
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
      if (k === 'course') {
        this.hooks.pickCourse(this.room?.settings.course ?? '', this.room?.settings.cc ?? 100, (id) => this.net?.send({ t: 'settings', settings: { course: id } }));
        return;
      }
      const v = b.dataset.v!;
      this.net?.send({ t: 'settings', settings: k === 'laps' ? { laps: Number(v) } : k === 'cc' ? { cc: Number(v) as 50 | 100 | 150 | 200 } : k === 'cpuFill' ? { cpuFill: v === '1' } : k === 'weather' ? { weather: v as WeatherPick } : k === 'mode' ? { mode: v as 'race' | 'battle' } : k === 'items' ? { items: v === '1' } : { difficulty: v as never } });
      this.hooks.sfx('menu');
    });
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

  open(): void {
    $('mp').hidden = false;
    ($('mpName') as HTMLInputElement).value = this.hooks.name();
    this.renderLooks();
    // Came back from Customize: tell the room about the new look.
    if (this.room) this.net?.send({ t: 'look', look: this.hooks.look() });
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
      else if (s === 'reconnecting')
        this.status(this.room ? 'Reconnecting…' : net.retries > 7 ? "Still can't reach the race server. Check your internet, or try again in a few minutes." : 'Waking up the race server. This can take up to a minute…');
      else if (s === 'blocked') this.status(`The race server doesn't accept games from ${location.host} yet. (Add ${location.origin} to ALLOWED_ORIGINS on Render.)`);
      else if (s === 'open') this.status('');
      else if (s === 'closed') this.status(this.room ? 'Lost the connection. Check your internet and try again.' : "Couldn't reach the race server. Close this and try again in a minute.");
      this.hooks.status(s);
    };
    this.net = net;
    return net;
  }

  private hello() {
    return { pid: this.pid, name: this.hooks.name(), look: this.hooks.look(), assist: this.hooks.assist(), v: PROTOCOL };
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
      const before = this.room?.code === m.code ? this.room.players.length : -1;
      this.room = m;
      if (before >= 0 && m.players.length > before && m.state === 'lobby') this.hooks.joined?.();
      try {
        sessionStorage.setItem(SESSION, m.code);
      } catch {
        /* ignore */
      }
      this.net?.rememberJoin({ t: 'join', code: m.code, ...this.hello() });
      if (!$('mp').hidden) this.showLobby(true);
      if (m.state === 'lobby' && was && was !== 'lobby') this.hooks.lobby();
      if (m.state === 'lobby') this.hooks.preload(m.settings.course, m.settings.cc ?? 100, m.settings.wx);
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
    const look = this.hooks.look();
    const persona = CAPY_OPTIONS.personality.find((p) => p.id === look.capy.personality)?.label ?? '';
    const html = `<i style="background:${look.kart.paint}"></i>${esc(KART_BY_ID[look.kart.kart].name)} · ${esc(persona)}`;
    $('mpRacer').innerHTML = html;
    $('lobbyRacer').innerHTML = html;
  }

  renderLobby(): void {
    const r = this.room;
    if (!r) return;
    $('lobbyCode').textContent = r.code;
    const rows: string[] = r.players.map((p) => {
      const col = p.look?.kart?.paint ?? '#fff';
      const badges = [p.host ? '<span class="badge host">HOST</span>' : '', !p.connected ? '<span class="badge off">AWAY</span>' : p.ready ? '<span class="badge ok">READY</span>' : ''].join('');
      return `<li class="${p.pid === this.pid ? 'me' : ''}"><i style="background:${col}"></i><span class="nm">${esc(p.name)}${p.pid === this.pid ? ' (you)' : ''}</span>${badges}</li>`;
    });
    for (let i = r.players.length; i < MAX_PLAYERS; i++) rows.push(`<li class="${r.settings.cpuFill ? 'cpu' : 'open'}"><i style="background:transparent"></i><span class="nm">${r.settings.cpuFill ? 'CPU racer' : 'Open seat'}</span></li>`);
    $('slots').innerHTML = rows.join('');

    const host = this.isHost;
    const seg = (k: string, opts: [string, string][], cur: string) =>
      `<div class="seg">${opts.map(([v, l]) => `<button data-k="${k}" data-v="${v}" class="${v === cur ? 'on' : ''}" ${host ? '' : 'disabled'}>${l}</button>`).join('')}</div>`;
    $('lobbyOpts').innerHTML = [
      `<div class="opt"><span>Mode</span>${seg('mode', [['race', 'Race'], ['battle', '🎈 Balloon Battle']], r.settings.mode ?? 'race')}</div>`,
      `<div class="opt"><span>${r.settings.mode === 'battle' ? 'Arena' : 'Course'}</span><div class="seg"><button data-k="course" class="on" ${host ? '' : 'disabled'}>${esc(courseById(r.settings.course).name)}${host ? ' ›' : ''}</button></div></div>`,
      `<div class="opt"><span>Weather</span>${seg('weather', WEATHERS.map((w) => [w.id, w.icon] as [string, string]), r.settings.weather ?? 'auto')}</div>`,
      `<div class="opt"><span>Speed</span>${seg('cc', [['50', '50cc'], ['100', '100cc'], ['150', '150cc'], ['200', 'Mirror']], String(r.settings.cc ?? 100))}</div>`,
      r.settings.mode === 'battle' ? '' : `<div class="opt"><span>Laps</span>${seg('laps', [['1', '1'], ['3', '3'], ['5', '5']], String(r.settings.laps))}</div>`,
      r.settings.mode === 'battle' ? '' : `<div class="opt"><span>Items</span>${seg('items', [['1', 'On'], ['0', 'Off']], r.settings.items ? '1' : '0')}</div>`,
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
