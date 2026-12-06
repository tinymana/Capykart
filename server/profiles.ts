import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { dirname } from 'node:path';
import { sanitizeProfile, type Profile } from '../src/game/profile';

/**
 * Cloud profiles: a racer name plus a 4-digit PIN, so a family can pick up their capybara on
 * any device without email accounts (master prompt §5, §13). PINs are salted and hashed with
 * scrypt; sign-ins are rate-limited per name and per address.
 *
 * Storage is pluggable. MemoryStore for tests, FileStore for a server with a disk, and
 * SupabaseStore (REST) when SUPABASE_URL and SUPABASE_SERVICE_KEY are set.
 */

export interface ProfileRecord {
  key: string;
  name: string;
  salt: string;
  hash: string;
  token: string;
  profile: Profile;
  updated: number;
}

export interface ProfileStore {
  get(key: string): Promise<ProfileRecord | null>;
  byToken(token: string): Promise<ProfileRecord | null>;
  put(rec: ProfileRecord): Promise<void>;
}

export class MemoryStore implements ProfileStore {
  protected recs = new Map<string, ProfileRecord>();
  async get(key: string) {
    return this.recs.get(key) ?? null;
  }
  async byToken(token: string) {
    for (const r of this.recs.values()) if (r.token === token) return r;
    return null;
  }
  async put(rec: ProfileRecord) {
    this.recs.set(rec.key, rec);
  }
}

/** JSON file on disk. Fine on a server with a persistent disk; free Render instances lose it on restart. */
export class FileStore extends MemoryStore {
  private readonly path: string;
  private ready: Promise<void>;
  private writing: Promise<void> = Promise.resolve();

  constructor(path: string) {
    super();
    this.path = path;
    this.ready = fs
      .readFile(path, 'utf8')
      .then((txt) => {
        for (const r of JSON.parse(txt) as ProfileRecord[]) this.recs.set(r.key, r);
      })
      .catch(() => undefined);
  }
  async get(key: string) {
    await this.ready;
    return super.get(key);
  }
  async byToken(token: string) {
    await this.ready;
    return super.byToken(token);
  }
  async put(rec: ProfileRecord) {
    await this.ready;
    await super.put(rec);
    const data = JSON.stringify([...this.recs.values()]);
    this.writing = this.writing.then(async () => {
      await fs.mkdir(dirname(this.path), { recursive: true });
      await fs.writeFile(this.path + '.tmp', data);
      await fs.rename(this.path + '.tmp', this.path);
    });
    await this.writing;
  }
}

/** Supabase table `capykart_profiles` (see server/supabase.sql), via the REST API with the service key. */
export class SupabaseStore implements ProfileStore {
  constructor(private readonly url: string, private readonly key: string) {}
  private async req(path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(`${this.url}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: this.key, authorization: `Bearer ${this.key}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
  }
  private async one(query: string): Promise<ProfileRecord | null> {
    const res = await this.req(`capykart_profiles?${query}&limit=1`);
    if (!res.ok) throw new Error(`supabase ${res.status}`);
    const rows = (await res.json()) as { key: string; name: string; salt: string; hash: string; token: string; profile: Profile; updated: number }[];
    return rows[0] ?? null;
  }
  get(key: string) {
    return this.one(`key=eq.${encodeURIComponent(key)}`);
  }
  byToken(token: string) {
    return this.one(`token=eq.${encodeURIComponent(token)}`);
  }
  async put(rec: ProfileRecord) {
    const res = await this.req('capykart_profiles?on_conflict=key', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(rec) });
    if (!res.ok) throw new Error(`supabase ${res.status}`);
  }
}

export type ProfileError = 'name-taken' | 'bad-name' | 'bad-pin' | 'wrong-pin' | 'no-profile' | 'locked' | 'signed-out';

const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,15}$/u;
const nameKey = (n: string) => n.trim().toLowerCase().replace(/\s+/g, ' ');
const hashPin = (pin: string, salt: string) => scryptSync(pin, salt, 32).toString('hex');
const newToken = () => randomBytes(24).toString('hex');

export class ProfileService {
  private readonly store: ProfileStore;
  private failures = new Map<string, { n: number; until: number }>();
  private now: () => number;

  constructor(store: ProfileStore, now: () => number = Date.now) {
    this.store = store;
    this.now = now;
  }

  private locked(id: string): boolean {
    const f = this.failures.get(id);
    return !!f && f.until > this.now();
  }

  private fail(id: string): void {
    const f = this.failures.get(id) ?? { n: 0, until: 0 };
    f.n++;
    // Five wrong PINs locks that name (and that address) for five minutes.
    if (f.n >= 5) {
      f.until = this.now() + 5 * 60_000;
      f.n = 0;
    }
    this.failures.set(id, f);
  }

  async register(name: string, pin: string, profile: unknown): Promise<{ token: string; profile: Profile } | { error: ProfileError }> {
    const clean = String(name ?? '').trim();
    if (!NAME_RE.test(clean)) return { error: 'bad-name' };
    if (!/^\d{4}$/.test(String(pin))) return { error: 'bad-pin' };
    const key = nameKey(clean);
    if (await this.store.get(key)) return { error: 'name-taken' };
    const salt = randomBytes(12).toString('hex');
    const p = sanitizeProfile(profile);
    p.name = clean;
    const rec: ProfileRecord = { key, name: clean, salt, hash: hashPin(String(pin), salt), token: newToken(), profile: p, updated: this.now() };
    await this.store.put(rec);
    return { token: rec.token, profile: p };
  }

  async login(name: string, pin: string, addr = ''): Promise<{ token: string; profile: Profile } | { error: ProfileError }> {
    const key = nameKey(String(name ?? ''));
    if (this.locked(`n:${key}`) || (addr && this.locked(`a:${addr}`))) return { error: 'locked' };
    const rec = await this.store.get(key);
    if (!rec) return { error: 'no-profile' };
    const ok = /^\d{4}$/.test(String(pin)) && timingSafeEqual(Buffer.from(hashPin(String(pin), rec.salt), 'hex'), Buffer.from(rec.hash, 'hex'));
    if (!ok) {
      this.fail(`n:${key}`);
      if (addr) this.fail(`a:${addr}`);
      return { error: 'wrong-pin' };
    }
    this.failures.delete(`n:${key}`);
    rec.token = newToken(); // signing in elsewhere signs older devices out
    rec.updated = this.now();
    await this.store.put(rec);
    return { token: rec.token, profile: rec.profile };
  }

  async save(token: string, profile: unknown): Promise<{ ok: true } | { error: ProfileError }> {
    if (!/^[a-f0-9]{48}$/.test(String(token))) return { error: 'signed-out' };
    const rec = await this.store.byToken(String(token));
    if (!rec) return { error: 'signed-out' };
    const p = sanitizeProfile(profile);
    p.name = rec.name; // the name is the account; changing it needs a new account
    rec.profile = p;
    rec.updated = this.now();
    await this.store.put(rec);
    return { ok: true };
  }
}

export function storeFromEnv(): { store: ProfileStore; kind: string } {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (url && key) return { store: new SupabaseStore(url.replace(/\/$/, ''), key), kind: 'supabase' };
  const path = process.env.PROFILE_FILE ?? './data/profiles.json';
  return { store: new FileStore(path), kind: `file:${path}` };
}
