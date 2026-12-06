import type { Profile } from '../game/profile';
import { serverUrl } from './client';

/** Cloud save: the room server's profile API (racer name + 4-digit PIN, no email). */

const KEY = 'capykart.cloud';

export interface CloudSession {
  name: string;
  token: string;
}

export const CLOUD_ERRORS: Record<string, string> = {
  'name-taken': 'That racer name is taken. Try another, or sign in if it is yours.',
  'bad-name': 'Names are 2–16 letters or numbers.',
  'bad-pin': 'The PIN is 4 digits.',
  'wrong-pin': "That PIN doesn't match.",
  'no-profile': 'No racer with that name yet. Create one?',
  locked: 'Too many tries. Wait five minutes and try again.',
  'signed-out': 'Signed out (you signed in on another device). Sign in again to keep saving.',
  offline: "Can't reach the server. Check your connection; progress is still saved on this device.",
};

export function apiBase(): string {
  const ws = serverUrl();
  return ws ? ws.replace(/^ws/, 'http').replace(/\/$/, '') : '';
}

export async function post<T>(path: string, body: unknown): Promise<T | { error: string }> {
  const base = apiBase();
  if (!base) return { error: 'offline' };
  try {
    const res = await fetch(`${base}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return (await res.json()) as T | { error: string };
  } catch {
    return { error: 'offline' };
  }
}

export class Cloud {
  session: CloudSession | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  onSignedOut: () => void = () => {};

  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.session = JSON.parse(raw);
    } catch {
      /* none */
    }
  }

  /** True once the server confirms it keeps profiles somewhere that survives restarts. */
  durable = false;

  get available(): boolean {
    return !!apiBase() && this.durable;
  }

  /** Ask the server where it stores profiles. A free Render disk is wiped on restart, so cloud
   *  save only switches on with real storage (Supabase), or on a local dev server. */
  async check(): Promise<void> {
    const base = apiBase();
    if (!base) return;
    try {
      const h = (await (await fetch(`${base}/health`)).json()) as { profiles?: string };
      const local = /^(localhost|127\.0\.0\.1|\d+\.\d+\.\d+\.\d+)$/.test(location.hostname);
      this.durable = h.profiles === 'supabase' || (local && h.profiles === 'file');
    } catch {
      this.durable = false;
    }
  }

  private remember(s: CloudSession | null): void {
    this.session = s;
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }

  async register(name: string, pin: string, profile: Profile): Promise<{ profile: Profile } | { error: string }> {
    const r = await post<{ token: string; profile: Profile }>('register', { name, pin, profile });
    if ('error' in r) return r;
    this.remember({ name: r.profile.name, token: r.token });
    return { profile: r.profile };
  }

  async login(name: string, pin: string): Promise<{ profile: Profile } | { error: string }> {
    const r = await post<{ token: string; profile: Profile }>('login', { name, pin });
    if ('error' in r) return r;
    this.remember({ name: r.profile.name, token: r.token });
    return { profile: r.profile };
  }

  signOut(): void {
    this.remember(null);
  }

  /** Save soon (batches rapid changes). */
  queueSave(profile: Profile): void {
    if (!this.session) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      if (!this.session) return;
      const r = await post<{ ok: true }>('save', { token: this.session.token, profile });
      if ('error' in r && r.error === 'signed-out') {
        this.remember(null);
        this.onSignedOut();
      }
    }, 1500);
  }
}
