import { promises as fs } from 'node:fs';
import { dirname } from 'node:path';
import { COURSE_BY_ID } from '../src/game/courses';
import { speedClass } from '../src/game/race';
import { cleanName } from '../src/net/protocol';
import { trackFor } from './rooms';

/**
 * World records: the fastest lap and fastest 3-lap race on every course, with the racer's name.
 * Online results come straight from the server's own race (trusted). Solo results are sent by
 * the game and checked against what a kart can physically do on that course.
 */

export type RecordKind = 'lap' | 'race';
export interface RecordRow {
  course: string;
  kind: RecordKind;
  name: string;
  time: number;
  online: boolean;
  at: number;
}
export type RecordBook = Record<string, Partial<Record<RecordKind, { name: string; time: number; online: boolean }>>>;

export interface RecordStore {
  all(): Promise<RecordRow[]>;
  put(row: RecordRow): Promise<void>;
}

export class MemoryRecords implements RecordStore {
  protected rows = new Map<string, RecordRow>();
  async all() {
    return [...this.rows.values()];
  }
  async put(row: RecordRow) {
    this.rows.set(`${row.course}/${row.kind}`, row);
  }
}

export class FileRecords extends MemoryRecords {
  private ready: Promise<void>;
  private writing: Promise<void> = Promise.resolve();
  constructor(private readonly path: string) {
    super();
    this.ready = fs
      .readFile(path, 'utf8')
      .then((txt) => {
        for (const r of JSON.parse(txt) as RecordRow[]) this.rows.set(`${r.course}/${r.kind}`, r);
      })
      .catch(() => undefined);
  }
  async all() {
    await this.ready;
    return super.all();
  }
  async put(row: RecordRow) {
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

export class SupabaseRecords implements RecordStore {
  constructor(private readonly url: string, private readonly key: string) {}
  private req(path: string, init: RequestInit = {}) {
    return fetch(`${this.url}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: this.key, authorization: `Bearer ${this.key}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
  }
  async all() {
    const res = await this.req('capykart_records?select=*');
    if (!res.ok) throw new Error(`supabase ${res.status}`);
    return (await res.json()) as RecordRow[];
  }
  async put(row: RecordRow) {
    const res = await this.req('capykart_records?on_conflict=course,kind', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(row) });
    if (!res.ok) throw new Error(`supabase ${res.status}`);
  }
}

export function recordStoreFromEnv(): RecordStore {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (url && key) return new SupabaseRecords(url.replace(/\/$/, ''), key);
  return new FileRecords(process.env.RECORDS_FILE ?? './data/records.json');
}

/** Fastest a kart can cover the course: top speed with a constant boost and a little slack. */
const FASTEST_MPS = 46;
/** Record keys are a course id, with "@50" or "@150" for the other speed classes. */
export function parseKey(key: string): { course: string; cc: number } | null {
  const [course, cls] = key.split('@');
  const cc = cls === undefined ? 100 : cls === 'mirror' ? 200 : Number(cls);
  if (!COURSE_BY_ID[course] || (cls !== undefined && ![50, 150, 200].includes(cc)) || cls === '200') return null;
  if (cc === 200 && COURSE_BY_ID[course].arena) return null;
  return { course, cc };
}
export function minLap(key: string): number {
  const k = parseKey(key)!;
  return trackFor(k.course, k.cc).length / (FASTEST_MPS * speedClass(k.cc).speed);
}

export class RecordService {
  private book: RecordBook = {};
  private loaded: Promise<void>;
  private tries = new Map<string, number[]>();
  constructor(private readonly store: RecordStore, private readonly now = () => Date.now()) {
    this.loaded = store
      .all()
      .then((rows) => {
        for (const r of rows) (this.book[r.course] ??= {})[r.kind] = { name: r.name, time: r.time, online: r.online };
      })
      .catch(() => undefined);
  }

  async all(): Promise<RecordBook> {
    await this.loaded;
    return this.book;
  }

  /**
   * Offer a result. lap: the best lap; race: the total for a 3-lap race (or 0). Returns which
   * records were broken, plus the course's records afterwards.
   */
  async submit(m: { course?: unknown; name?: unknown; lap?: unknown; race?: unknown; laps?: unknown }, trusted: boolean, addr = ''): Promise<{ lap: boolean; race: boolean; records: RecordBook[string] } | { error: 'bad' | 'busy' }> {
    await this.loaded;
    const course = String(m.course ?? '');
    if (!parseKey(course)) return { error: 'bad' };
    if (!trusted) {
      const t = this.now();
      const recent = (this.tries.get(addr) ?? []).filter((x) => t - x < 60_000);
      if (recent.length >= 20) return { error: 'busy' };
      recent.push(t);
      this.tries.set(addr, recent);
    }
    const name = cleanName(String(m.name ?? ''));
    const lap = Number(m.lap) || 0;
    const race = Number(m.laps) === 3 ? Number(m.race) || 0 : 0;
    const floor = minLap(course);
    const okLap = lap >= floor && lap < 600;
    const okRace = race >= floor * 3 && race < 1800 && (!lap || race >= lap * 3 - 0.01);
    if ((lap && !okLap) || (race && !okRace) || !name) return { error: 'bad' };
    const rec = (this.book[course] ??= {});
    const out = { lap: false, race: false };
    for (const kind of ['lap', 'race'] as const) {
      const time = kind === 'lap' ? lap : race;
      if (!time) continue;
      const cur = rec[kind];
      if (cur && cur.time <= time) continue;
      const rounded = Math.round(time * 1000) / 1000;
      rec[kind] = { name, time: rounded, online: trusted };
      out[kind] = true;
      await this.store.put({ course, kind, name, time: rounded, online: trusted, at: this.now() }).catch(() => undefined);
    }
    return { ...out, records: rec };
  }
}
