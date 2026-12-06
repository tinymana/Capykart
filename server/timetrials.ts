import { promises as fs } from 'node:fs';
import { dirname } from 'node:path';
import { sanitizeLook } from '../src/game/cosmetics';
import { checkGhost, type GhostData } from '../src/game/ghost';
import { kartStats } from '../src/game/karts';
import { speedClass } from '../src/game/race';
import { cleanName } from '../src/net/protocol';
import { minLap, parseKey } from './records';
import { trackFor } from './rooms';

/**
 * Time Trials: every racer's best 3-lap time per course key with their ghost, a top-10 board,
 * and the world-record ghost to race against. Uploaded runs are checked (see checkGhost).
 */

export interface TtRow {
  course: string;
  name: string;
  time: number;
  ghost: string;
  at: number;
}
export interface TtEntry {
  name: string;
  time: number;
}

export interface TtStore {
  /** Every row without its ghost (for boards and records). */
  index(): Promise<Omit<TtRow, 'ghost'>[]>;
  ghost(course: string, name: string): Promise<string | null>;
  put(row: TtRow): Promise<void>;
}

export class MemoryTt implements TtStore {
  protected rows = new Map<string, TtRow>();
  async index() {
    return [...this.rows.values()].map(({ ghost: _g, ...r }) => r);
  }
  async ghost(course: string, name: string) {
    return this.rows.get(`${course}/${name}`)?.ghost ?? null;
  }
  async put(row: TtRow) {
    this.rows.set(`${row.course}/${row.name}`, row);
  }
}

export class FileTt extends MemoryTt {
  private ready: Promise<void>;
  private writing: Promise<void> = Promise.resolve();
  constructor(private readonly path: string) {
    super();
    this.ready = fs
      .readFile(path, 'utf8')
      .then((t) => {
        for (const r of JSON.parse(t) as TtRow[]) this.rows.set(`${r.course}/${r.name}`, r);
      })
      .catch(() => undefined);
  }
  async index() {
    await this.ready;
    return super.index();
  }
  async ghost(course: string, name: string) {
    await this.ready;
    return super.ghost(course, name);
  }
  async put(row: TtRow) {
    await this.ready;
    await super.put(row);
    const data = JSON.stringify([...this.rows.values()]);
    this.writing = this.writing.then(async () => {
      await fs.mkdir(dirname(this.path), { recursive: true });
      await fs.writeFile(this.path + '.tmp', data);
      await fs.rename(this.path + '.tmp', this.path);
    });
    await this.writing;
  }
}

export class SupabaseTt implements TtStore {
  constructor(private readonly url: string, private readonly key: string) {}
  private req(path: string, init: RequestInit = {}) {
    return fetch(`${this.url}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: this.key, authorization: `Bearer ${this.key}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
  }
  async index() {
    const res = await this.req('capykart_tt?select=course,name,time,at');
    if (!res.ok) throw new Error(`supabase ${res.status}`);
    return (await res.json()) as Omit<TtRow, 'ghost'>[];
  }
  async ghost(course: string, name: string) {
    const res = await this.req(`capykart_tt?select=ghost&course=eq.${encodeURIComponent(course)}&name=eq.${encodeURIComponent(name)}&limit=1`);
    if (!res.ok) return null;
    const rows = (await res.json()) as { ghost: string }[];
    return rows[0]?.ghost ?? null;
  }
  async put(row: TtRow) {
    const res = await this.req('capykart_tt?on_conflict=course,name', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(row) });
    if (!res.ok) throw new Error(`supabase ${res.status}`);
  }
}

export function ttStoreFromEnv(): TtStore {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (url && key) return new SupabaseTt(url.replace(/\/$/, ''), key);
  return new FileTt(process.env.TT_FILE ?? './data/timetrials.json');
}

/** Fastest kart in the game, for the ghost speed check. */
const TOP_KART = Math.max(...(['chillmobile', 'coconut', 'hottub', 'banana', 'duck', 'camper', 'bigchill', 'tater', 'bamboo', 'golden'] as const).map((k) => kartStats(k).maxSpeed));

export class TimeTrials {
  private rows = new Map<string, Map<string, { time: number; at: number }>>();
  private loaded: Promise<void>;
  private tries = new Map<string, number[]>();

  constructor(private readonly store: TtStore, private readonly now = () => Date.now()) {
    this.loaded = store
      .index()
      .then((rows) => rows.forEach((r) => this.board(r.course).set(r.name, { time: r.time, at: r.at })))
      .catch(() => undefined);
  }

  private board(course: string) {
    let b = this.rows.get(course);
    if (!b) this.rows.set(course, (b = new Map()));
    return b;
  }

  private sorted(course: string): TtEntry[] {
    return [...this.board(course).entries()].map(([name, r]) => ({ name, time: r.time, at: r.at })).sort((a, b) => a.time - b.time || a.at - b.at).map(({ name, time }) => ({ name, time }));
  }

  /** Top n for a course key. */
  async top(course: string, n = 10): Promise<TtEntry[]> {
    await this.loaded;
    return this.sorted(course).slice(0, n);
  }

  /** World record per course key. */
  async records(): Promise<Record<string, TtEntry>> {
    await this.loaded;
    const out: Record<string, TtEntry> = {};
    for (const course of this.rows.keys()) {
      const best = this.sorted(course)[0];
      if (best) out[course] = best;
    }
    return out;
  }

  /** The world-record ghost (or a named racer's) for a course key. */
  async ghost(course: string, name?: string): Promise<GhostData | null> {
    await this.loaded;
    const who = name ?? this.sorted(course)[0]?.name;
    if (!who) return null;
    const g = await this.store.ghost(course, who).catch(() => null);
    try {
      return g ? (JSON.parse(g) as GhostData) : null;
    } catch {
      return null;
    }
  }

  async submit(m: { ghost?: unknown }, addr = ''): Promise<{ rank: number; pb: boolean; wr: boolean; top: TtEntry[] } | { error: 'bad' | 'busy' }> {
    await this.loaded;
    const t = this.now();
    const recent = (this.tries.get(addr) ?? []).filter((x) => t - x < 60_000);
    if (recent.length >= 10) return { error: 'busy' };
    recent.push(t);
    this.tries.set(addr, recent);

    const g = m.ghost as GhostData | undefined;
    if (!g || typeof g !== 'object' || g.v !== 1 || typeof g.frames !== 'string' || g.frames.length > 250_000) return { error: 'bad' };
    const key = parseKey(String(g.course ?? ''));
    if (!key) return { error: 'bad' };
    const course = String(g.course);
    const time = Number(g.time);
    if (!(time >= minLap(course) * 3) || time > 1800) return { error: 'bad' };
    const why = checkGhost(g, trackFor(key.course, key.cc), TOP_KART * speedClass(key.cc).speed * 1.45);
    if (why) return { error: 'bad' };
    const name = cleanName(g.name);
    const clean: GhostData = { v: 1, course, name, time: Math.round(time * 1000) / 1000, laps: g.laps.map(Number), look: sanitizeLook(g.look), frames: g.frames };
    const board = this.board(course);
    const prev = board.get(name);
    const wasWr = this.sorted(course)[0];
    const pb = !prev || clean.time < prev.time;
    if (pb) {
      board.set(name, { time: clean.time, at: t });
      await this.store.put({ course, name, time: clean.time, ghost: JSON.stringify(clean), at: t }).catch(() => undefined);
    }
    const top = this.sorted(course);
    const rank = top.findIndex((e) => e.name === name) + 1;
    return { rank, pb, wr: pb && rank === 1 && (!wasWr || clean.time < wasWr.time), top: top.slice(0, 10) };
  }
}
