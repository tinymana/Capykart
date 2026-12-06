import { COURSES, CUPS } from '../game/courses';
import type { Profile } from '../game/profile';
import { Track } from '../game/track';
import type { TrackDef } from '../game/tracks';
import type { Records } from '../net/records';
import { themeOf } from '../render/themes';
import { fmtTime } from './hud';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Track outline for a course card, as an SVG path in a 100×100 box. */
const outlines = new Map<string, string>();
function outline(def: TrackDef): string {
  let d = outlines.get(def.id);
  if (d) return d;
  const S = new Track(def).samples;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of S) {
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    minZ = Math.min(minZ, s.z);
    maxZ = Math.max(maxZ, s.z);
  }
  const k = 84 / Math.max(maxX - minX, maxZ - minZ);
  const ox = (100 - (maxX - minX) * k) / 2;
  const oy = (100 - (maxZ - minZ) * k) / 2;
  const pts = S.filter((_, i) => i % 6 === 0).map((s) => `${(ox + (s.x - minX) * k).toFixed(1)},${(100 - oy - (s.z - minZ) * k).toFixed(1)}`);
  d = `M${pts.join('L')}Z`;
  outlines.set(def.id, d);
  return d;
}

const TROPHY = ['', '🥇', '🥈', '🥉'];

export interface PickOptions {
  /** 'solo': quick race or Grand Prix. 'lobby': the online host picks a course. */
  mode: 'solo' | 'lobby';
  current: string;
  pick(id: string): void;
  grandPrix?(cup: string): void;
  close(): void;
}

/** The course select screen: cup tabs, four course cards per cup, records and Grand Prix. */
export class CoursePicker {
  private opts: PickOptions | null = null;
  private cup = CUPS[0];

  constructor(private readonly profile: Profile, private readonly records: Records, private readonly sfx: (n: 'menu' | 'back' | 'go') => void) {
    $('courseBack').addEventListener('click', () => {
      this.sfx('back');
      this.close();
    });
    $('cupTabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-cup]');
      if (!b) return;
      this.cup = b.dataset.cup!;
      this.sfx('menu');
      this.render();
    });
    $('courseCards').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-id]');
      if (!b || !this.opts) return;
      const o = this.opts;
      this.close(false);
      o.pick(b.dataset.id!);
    });
    $('gpBtn').addEventListener('click', () => {
      if (!this.opts?.grandPrix) return;
      const o = this.opts;
      this.close(false);
      o.grandPrix!(this.cup);
    });
    records.onChange = () => this.opts && this.render();
  }

  get isOpen(): boolean {
    return !!this.opts;
  }

  open(o: PickOptions): void {
    this.opts = o;
    this.cup = COURSES.find((c) => c.id === o.current)?.cup ?? CUPS[0];
    $('courseTitle').textContent = o.mode === 'lobby' ? 'Pick the course' : 'Pick a course';
    this.render();
    $('courses').hidden = false;
    void this.records.refresh();
    this.sfx('menu');
  }

  close(notify = true): void {
    const o = this.opts;
    this.opts = null;
    $('courses').hidden = true;
    if (notify) o?.close();
  }

  private render(): void {
    const o = this.opts;
    if (!o) return;
    const s = this.profile.stats;
    $('cupTabs').innerHTML = CUPS.map((cup) => {
      const t = s.cups[cup];
      return `<button data-cup="${esc(cup)}" class="${cup === this.cup ? 'on' : ''}">${esc(cup.replace(' Cup', ''))}${t ? ` <span class="tro">${TROPHY[t]}</span>` : ''}</button>`;
    }).join('');
    $('courseCards').innerHTML = COURSES.filter((c) => c.cup === this.cup)
      .map((c) => {
        const th = themeOf(c.theme);
        const wr = this.records.get(c.id);
        const mine = s.bestLaps[c.id];
        const lines = [
          wr.lap ? `<div class="wr"><b>WR</b> ${fmtTime(wr.lap.time)} <span>${esc(wr.lap.name)}</span></div>` : '<div class="wr"><b>WR</b> <span>no record yet</span></div>',
          `<div class="pb"><b>Best</b> ${mine ? fmtTime(mine) : '–'}</div>`,
        ];
        return `<button class="ccard ${c.id === o.current ? 'cur' : ''}" data-id="${c.id}" style="--sky1:${th.sky[0]};--sky2:${th.sky[2]};--road:${th.kerb[0]}">
          <svg viewBox="0 0 100 100" aria-hidden="true"><path d="${outline(c)}"/></svg>
          <div class="cinfo"><div class="cname">${esc(c.name)}</div><div class="cblurb">${esc(c.blurb)}</div>${lines.join('')}</div>
        </button>`;
      })
      .join('');
    const gp = $('gpBtn') as HTMLButtonElement;
    gp.hidden = o.mode !== 'solo' || !o.grandPrix;
    gp.textContent = `${this.cup.replace(' Cup', '').toUpperCase()} GRAND PRIX`;
  }
}
