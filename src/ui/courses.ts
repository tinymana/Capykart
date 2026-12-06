import { ARENAS, COURSES, CUPS, mirrorOf } from '../game/courses';
import type { Profile } from '../game/profile';
import { courseKey, MIRROR, SPEED_CLASSES, speedClass, type SpeedClass } from '../game/race';
import { Track } from '../game/track';
import type { TrackDef } from '../game/tracks';
import type { Records } from '../net/records';
import { themeOf } from '../render/themes';
import { fmtTime } from './hud';
import { WEATHERS, type WeatherPick } from '../game/weather';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Track outline for a course card, as an SVG path in a 100×100 box. */
const outlines = new Map<string, string>();
function outline(def: TrackDef): string {
  const id = def.id + (def.mirror ? '@m' : '');
  let d = outlines.get(id);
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
  outlines.set(id, d);
  return d;
}

const TROPHY = ['', '🥇', '🥈', '🥉'];

/** A testing switch: add ?unlockall to the address to open every cup. */
const UNLOCK_ALL = /[?&]unlockall\b/.test(location.search);

/** Cups open in order: winning any trophy in a cup (any class) opens the next. */
export function cupUnlocked(profile: Profile, i: number): boolean {
  if (i <= 0 || UNLOCK_ALL) return true;
  const prev = CUPS[i - 1];
  return Object.keys(profile.stats.cups).some((k) => k.split('@')[0] === prev);
}
export const cupKey = (cup: string, cc: number) => `${cup}@${cc}`;
/** Mirror mode opens once you've won any 150cc trophy. */
export function mirrorUnlocked(profile: Profile): boolean {
  return UNLOCK_ALL || Object.keys(profile.stats.cups).some((k) => k.endsWith('@150'));
}

export interface PickOptions {
  /** 'solo': quick race or Grand Prix. 'lobby': the online host picks a course. */
  mode: 'solo' | 'lobby';
  current: string;
  /** Speed class shown (records and trophies are per class). Solo can change it. */
  cc: SpeedClass;
  setCc?(cc: SpeedClass): void;
  /** Solo only: the weather choice (cosmetic). */
  weather?: WeatherPick;
  setWeather?(w: WeatherPick): void;
  pick(id: string): void;
  grandPrix?(cup: string): void;
  /** Solo only: start a Time Trial; the picker then shows Time Trial records. */
  timeTrial?(id: string): void;
  /** Your Time Trial best for a course key. */
  ttBest?(key: string): number | undefined;
  /** Open on the Time Trial tab. */
  startTt?: boolean;
  /** Solo only: start a Balloon Battle in an arena. */
  battle?(id: string): void;
  close(): void;
}

/** The course select screen: cup tabs, four course cards per cup, records and Grand Prix. */
export class CoursePicker {
  private opts: PickOptions | null = null;
  private cup = CUPS[0];
  private tt = false;
  private battle = false;
  /** Time Trial top-10 view: which course is showing (null = the course cards). */
  private board: string | null = null;
  private tops = new Map<string, { at: number; rows: { name: string; time: number }[] | null }>();

  constructor(private readonly profile: Profile, private readonly records: Records, private readonly sfx: (n: 'menu' | 'back' | 'go') => void) {
    $('courseBack').addEventListener('click', () => {
      this.sfx('back');
      this.close();
    });
    $('cupTabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-cup]');
      if (!b) return;
      this.cup = b.dataset.cup!;
      if (this.board) this.board = COURSES.find((c) => c.cup === this.cup)!.id;
      this.sfx('menu');
      this.render();
    });
    $('ccTabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-cc]:not([disabled])');
      if (!b || !this.opts?.setCc) return;
      this.opts.cc = Number(b.dataset.cc) as SpeedClass;
      this.opts.setCc(this.opts.cc);
      this.sfx('menu');
      this.render();
    });
    $('courseCards').addEventListener('click', (e) => {
      const tab = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-board]');
      if (tab) {
        this.board = tab.dataset.board!;
        this.sfx('menu');
        this.render();
        return;
      }
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-id]:not([disabled])');
      if (!b || !this.opts) return;
      const o = this.opts;
      const tt = this.tt;
      const battle = this.battle;
      this.close(false);
      if (battle && o.battle) o.battle(b.dataset.id!);
      else if (tt && o.timeTrial) o.timeTrial(b.dataset.id!);
      else o.pick(b.dataset.id!);
    });
    $('modeTabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-mode]');
      if (!b) return;
      this.tt = b.dataset.mode === 'tt';
      this.board = null;
      this.battle = b.dataset.mode === 'battle';
      this.sfx('menu');
      this.render();
    });
    $('wxTabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-wx]');
      if (!b || !this.opts?.setWeather) return;
      this.opts.weather = b.dataset.wx as WeatherPick;
      this.opts.setWeather(this.opts.weather);
      this.sfx('menu');
      this.render();
    });
    $('boardBtn').addEventListener('click', () => {
      this.board = this.board ? null : COURSES.find((c) => c.cup === this.cup)!.id;
      this.sfx('menu');
      this.render();
    });
    $('gpBtn').addEventListener('click', () => {
      if (!this.opts?.grandPrix || !this.open_(this.cup)) return;
      const o = this.opts;
      this.close(false);
      o.grandPrix!(this.cup);
    });
    records.onChange = () => this.opts && this.render();
  }

  private open_(cup: string): boolean {
    return this.opts?.mode === 'lobby' || cupUnlocked(this.profile, CUPS.indexOf(cup));
  }

  get isOpen(): boolean {
    return !!this.opts;
  }

  open(o: PickOptions): void {
    this.opts = o;
    this.cup = COURSES.find((c) => c.id === o.current)?.cup ?? CUPS[0];
    this.tt = !!o.startTt && !!o.timeTrial;
    this.battle = !!o.battle && ARENAS.some((a) => a.id === o.current);
    this.board = null;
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

  /** Speed class buttons; Mirror shows a lock until a 150cc trophy (and never for arenas). */
  private ccTabs(cc: number, mirror: boolean): string {
    const open = mirrorUnlocked(this.profile) || this.opts?.mode === 'lobby';
    return SPEED_CLASSES.filter((c) => c.cc !== MIRROR || mirror)
      .map((c) => {
        const lock = c.cc === MIRROR && !open;
        return `<button data-cc="${c.cc}" class="${c.cc === cc ? 'on' : ''} ${c.cc === MIRROR ? 'mirror' : ''} ${lock ? 'locked' : ''}" ${lock ? 'disabled title="Win any 150cc trophy to unlock Mirror mode"' : ''}>${lock ? '🔒 ' : ''}${c.label}</button>`;
      })
      .join('');
  }

  private render(): void {
    const o = this.opts;
    if (!o) return;
    const s = this.profile.stats;
    $('ccTabs').hidden = !o.setCc;
    $('wxRow').hidden = !o.setWeather || this.battle || !!this.board;
    $('wxTabs').innerHTML = WEATHERS.map(
      (w) => `<button data-wx="${w.id}" class="${(o.weather ?? 'auto') === w.id ? 'on' : ''}" title="${w.label}" aria-label="${w.label}" aria-pressed="${(o.weather ?? 'auto') === w.id}"><b>${w.icon}</b><span>${w.label}</span></button>`,
    ).join('');
    const modes = o.mode === 'solo' && !!o.timeTrial;
    $('modeTabs').hidden = !modes;
    $('courseTitle').hidden = modes;
    const m = this.battle ? 'battle' : this.tt ? 'tt' : 'race';
    $('modeTabs').innerHTML = (
      [['race', 'RACE'], ['tt', 'TIME TRIAL'], ...(o.battle ? [['battle', 'BATTLE']] : [])] as [string, string][]
    ).map(([id, label]) => `<button data-mode="${id}" class="${m === id ? 'on' : ''}">${label}</button>`).join('');
    $('cupTabs').hidden = this.battle;
    if (this.battle) {
      $('courseCards').innerHTML = ARENAS.map((c) => {
        const th = themeOf(c.theme);
        return `<button class="ccard ${c.id === o.current ? 'cur' : ''}" data-id="${c.id}" style="--sky1:${th.sky[0]};--sky2:${th.sky[2]};--road:${th.kerb[0]}">
          <svg viewBox="0 0 100 100" aria-hidden="true"><path d="${outline(c)}"/></svg>
          <div class="cinfo"><div class="cname">${esc(c.name)}</div><div class="cblurb">${esc(c.blurb)}</div><div class="pb"><b>Balloon Battle</b> 3 🎈 each</div></div>
        </button>`;
      }).join('');
      ($('gpBtn') as HTMLButtonElement).hidden = true;
      $('ccTabs').innerHTML = this.ccTabs(o.cc, false);
      return;
    }
    $('ccTabs').innerHTML = this.ccTabs(o.cc, true);
    $('cupTabs').innerHTML = CUPS.map((cup) => {
      const t = s.cups[cupKey(cup, o.cc)];
      const lock = !this.open_(cup);
      return `<button data-cup="${esc(cup)}" class="${cup === this.cup ? 'on' : ''} ${lock ? 'locked' : ''}">${lock ? '🔒 ' : ''}${esc(cup.replace(' Cup', ''))}${t ? ` <span class="tro">${TROPHY[t]}</span>` : ''}</button>`;
    }).join('');
    const locked = !this.open_(this.cup);
    const bb = $('boardBtn') as HTMLButtonElement;
    bb.hidden = !this.tt || locked;
    bb.textContent = this.board ? 'BACK TO COURSES' : '🏆 TOP 10';
    if (this.tt && this.board && !locked) {
      this.renderBoard(o.cc);
      return;
    }
    $('courseCards').classList.remove('board');
    $('courseCards').innerHTML = COURSES.filter((c) => c.cup === this.cup)
      .map((c) => {
        const th = themeOf(c.theme);
        const key = courseKey(c.id, o.cc);
        const wr = this.records.get(key);
        const mine = s.bestLaps[key];
        const ttWr = this.records.tt[key];
        const ttMine = o.ttBest?.(key);
        const lines = this.tt
          ? [
              ttWr ? `<div class="wr"><b>WR</b> ${fmtTime(ttWr.time)} <span>${esc(ttWr.name)}</span></div>` : '<div class="wr"><b>WR</b> <span>no record yet</span></div>',
              `<div class="pb"><b>Ghost</b> ${ttMine ? fmtTime(ttMine) : '–'}</div>`,
            ]
          : [
              wr.lap ? `<div class="wr"><b>WR lap</b> ${fmtTime(wr.lap.time)} <span>${esc(wr.lap.name)}</span></div>` : '<div class="wr"><b>WR</b> <span>no record yet</span></div>',
              `<div class="pb"><b>Best lap</b> ${mine ? fmtTime(mine) : '–'}</div>`,
            ];
        if (locked) lines.splice(0, 2, '<div class="wr"><span>Locked</span></div>');
        return `<button class="ccard ${c.id === o.current && !locked ? 'cur' : ''} ${locked ? 'locked' : ''}" data-id="${c.id}" ${locked ? 'disabled' : ''} style="--sky1:${th.sky[0]};--sky2:${th.sky[2]};--road:${th.kerb[0]}">
          <svg viewBox="0 0 100 100" aria-hidden="true"><path d="${outline(o.cc === MIRROR ? mirrorOf(c) : c)}"/></svg>
          <div class="cinfo"><div class="cname">${esc(c.name)}</div><div class="cblurb">${esc(c.blurb)}</div>${lines.join('')}</div>
        </button>`;
      })
      .join('');
    const gp = $('gpBtn') as HTMLButtonElement;
    gp.hidden = o.mode !== 'solo' || !o.grandPrix || this.tt;
    gp.disabled = locked;
    const prev = CUPS[CUPS.indexOf(this.cup) - 1] ?? '';
    gp.textContent = locked ? `WIN A ${prev.replace(' Cup', '').toUpperCase()} TROPHY TO UNLOCK` : `${this.cup.replace(' Cup', '').toUpperCase()} GRAND PRIX · ${speedClass(o.cc).label.toUpperCase()}`;
  }

  /** Top 10 Time Trial times for one course of the cup, fetched from the record server. */
  private renderBoard(cc: number): void {
    const id = this.board!;
    const key = courseKey(id, cc);
    const cached = this.tops.get(key);
    if (!cached || Date.now() - cached.at > 60_000) {
      this.tops.set(key, { at: Date.now(), rows: cached?.rows ?? null });
      void this.records.ttTop(key).then((rows) => {
        this.tops.set(key, { at: Date.now(), rows });
        if (this.board === id && this.opts) this.render();
      });
    }
    const rows = this.tops.get(key)!.rows;
    const me = this.profile.name;
    const tabs = COURSES.filter((c) => c.cup === this.cup)
      .map((c) => `<button data-board="${c.id}" class="${c.id === id ? 'on' : ''}">${esc(c.name)}</button>`)
      .join('');
    const list = !rows
      ? '<li class="none">Loading…</li>'
      : rows.length
        ? rows.map((r, i) => `<li class="${r.name === me ? 'me' : ''}"><b>${i < 3 ? TROPHY[i + 1] : i + 1}</b><span>${esc(r.name)}</span><i>${fmtTime(r.time)}</i></li>`).join('')
        : '<li class="none">No times yet. Set the first one!</li>';
    const ghost = this.opts?.ttBest?.(key);
    $('courseCards').classList.add('board');
    $('courseCards').innerHTML = `<div class="seg btabs">${tabs}</div><ol class="top10">${list}</ol>${ghost ? `<div class="pb mine">Your best: <b>${fmtTime(ghost)}</b></div>` : ''}<div class="pb">${esc(speedClass(cc).label)} · 3 laps</div>`;
  }
}
