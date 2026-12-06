import { BATTLE_TIME, ordinal, type Race, type Racer } from '../game/race';
import { ITEM_IDS, ITEMS, type ItemId } from '../game/items';
import type { Track } from '../game/track';
import { iconSvg } from './icons';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function fmtTime(t: number): string {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

/** The racing HUD: place, laps and times, speed and drift tiers, minimap, countdown, banners, results. */
export class Hud {
  private readonly el = {
    hud: $('hud'),
    place: $('place'),
    placeOf: $('placeOf'),
    lap: $('lap'),
    time: $('time'),
    best: $('best'),
    speed: $('speed'),
    tiers: $('tiers'),
    count: $('count'),
    banner: $('banner'),
  };
  private readonly map: HTMLCanvasElement = $('minimap');
  private readonly mapCtx: CanvasRenderingContext2D;
  private path = new Path2D();
  private toMap: (x: number, z: number) => [number, number] = () => [0, 0];
  private bannerT = 0;
  private lastCount = '';
  private lastIcon = '';
  private nameT = 0;

  constructor(track: Track) {
    this.mapCtx = this.map.getContext('2d')!;
    this.setTrack(track);
  }

  /** Rebuild the minimap for a new course. */
  setTrack(track: Track): void {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of track.samples) {
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minZ = Math.min(minZ, s.z);
      maxZ = Math.max(maxZ, s.z);
    }
    const W = this.map.width;
    const pad = 18;
    const scale = (W - pad * 2) / Math.max(maxX - minX, maxZ - minZ);
    const ox = (W - (maxX - minX) * scale) / 2;
    const oy = (W - (maxZ - minZ) * scale) / 2;
    // Flip z so the ocean (negative z) sits at the bottom of the map.
    this.toMap = (x, z) => [ox + (x - minX) * scale, W - (oy + (z - minZ) * scale)];
    this.path = new Path2D();
    track.samples.forEach((s, i) => {
      const [x, y] = this.toMap(s.x, s.z);
      if (i === 0) this.path.moveTo(x, y);
      else this.path.lineTo(x, y);
    });
    this.path.closePath();
  }

  show(on: boolean): void {
    this.el.hud.hidden = !on;
  }

  banner(text: string, warn = false, dur = 1.6): void {
    const b = this.el.banner;
    b.textContent = text;
    b.classList.toggle('warn', warn);
    b.classList.remove('on');
    void b.offsetWidth;
    b.classList.add('on');
    this.bannerT = dur;
  }

  update(race: Race, me: Racer, dt: number): string {
    const e = this.el;
    e.place.textContent = ordinal(me.place);
    e.placeOf.textContent = `/ ${race.racers.length}`;
    if (race.opts.battle) {
      // Battle: balloons left and the clock counting down; place is by balloons.
      e.lap.textContent = me.out ? 'OUT!' : '🎈'.repeat(me.balloons) || '–';
      e.time.textContent = fmtTime(Math.max(0, BATTLE_TIME - Math.max(0, race.clock)));
      const alive = race.racers.filter((r) => !r.out).length;
      e.best.textContent = `${alive} LEFT`;
    } else {
      e.lap.textContent = `LAP ${Math.max(1, Math.min(race.opts.laps, me.lap))}/${race.opts.laps}`;
      const lapClock = me.finished ? me.finishTime : race.clock;
      e.time.textContent = fmtTime(Math.max(0, lapClock));
      const best = me.lapTimes.length ? Math.min(...me.lapTimes) : 0;
      e.best.textContent = best ? `BEST ${fmtTime(best)}` : '';
    }
    e.speed.textContent = String(Math.round(Math.abs(me.kart.speed) * 3.6));
    const ct = document.getElementById('coinCt')!;
    ct.hidden = !race.coins.length;
    const n = String(me.kart.coins);
    const cn = document.getElementById('coinN')!;
    if (cn.textContent !== n) {
      cn.textContent = n;
      ct.classList.remove('bump');
      void ct.offsetWidth;
      ct.classList.add('bump');
    }
    ct.classList.toggle('max', me.kart.coins >= 10);
    e.tiers.className = 'tiers' + (me.kart.drifting && me.kart.tier ? ` t${me.kart.tier}` : '');

    // Countdown
    let c = '';
    if (race.clock < 0) c = String(Math.min(3, Math.ceil(-race.clock)));
    else if (race.clock < 0.9) c = 'GO!';
    if (race.clock < -3) c = '';
    if (c !== this.lastCount) {
      e.count.textContent = c;
      e.count.classList.remove('pop');
      void e.count.offsetWidth;
      if (c) e.count.classList.add('pop');
    }
    const changed = c !== this.lastCount ? c : '';
    this.lastCount = c;

    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) e.banner.classList.remove('on');
    }
    this.drawMap(race, me);
    this.items(me, dt);
    return changed;
  }

  /** Item slot (with roulette), uses left, Chill meter, and the touch ITEM/CHILL buttons. */
  private items(me: Racer, dt: number): void {
    const st = me.items;
    let icon: string = st.item ?? '';
    if (st.roulette > 0) icon = ITEM_IDS[Math.floor(performance.now() / 80) % ITEM_IDS.length];
    if (icon !== this.lastIcon) {
      this.lastIcon = icon;
      const svg = iconSvg((icon || null) as ItemId | null);
      $('itemIcon').innerHTML = svg;
      $('itemIconT').innerHTML = svg;
    }
    $('itemSlot').classList.toggle('spin', st.roulette > 0);
    const uses = st.item && st.uses > 1 ? String(st.uses) : '';
    $('itemUses').textContent = uses;
    $('itemUsesT').textContent = uses;
    const chilling = me.kart.chillTime > 0;
    $('chillFill').style.width = `${(chilling ? me.kart.chillTime / 5 : st.chill) * 100}%`;
    $('chillBar').classList.toggle('full', st.chill >= 1 && !chilling);
    $('chillBar').classList.toggle('active', chilling);
    $('chillBtn').hidden = !(st.chill >= 1 && !chilling);
    if (this.nameT > 0) {
      this.nameT -= dt;
      if (this.nameT <= 0) $('itemName').classList.remove('on');
    }
  }

  itemName(me: Racer): void {
    if (!me.items.item) return;
    const el = $('itemName');
    el.textContent = ITEMS[me.items.item].name;
    el.classList.add('on');
    this.nameT = 2;
  }

  private drawMap(race: Race, me: Racer): void {
    const g = this.mapCtx;
    const W = this.map.width;
    g.clearRect(0, 0, W, W);
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(29,18,64,.85)';
    g.lineWidth = 13;
    g.stroke(this.path);
    g.strokeStyle = '#fff6e2';
    g.lineWidth = 7;
    g.stroke(this.path);
    const order = [...race.racers].sort((a) => (a === me ? 1 : -1));
    for (const r of order) {
      const [x, y] = this.toMap(r.kart.x, r.kart.z);
      g.beginPath();
      g.arc(x, y, r === me ? 8 : 6, 0, Math.PI * 2);
      g.fillStyle = r === me ? '#ffd23f' : r.look.kart.paint;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = r === me ? '#1d1240' : '#ffffff';
      g.stroke();
    }
  }

  results(race: Race): void {
    const me = race.player;
    if (race.opts.battle) {
      $('resultsHead').innerHTML = '<th>#</th><th>Racer</th><th class="n">Balloons</th><th class="n">Pops</th>';
      $('resultsBody').innerHTML = race
        .standings()
        .map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${ordinal(r.place)}</td><td>${esc(r.name)}</td><td class="n">${r.out ? 'out' : '🎈'.repeat(r.balloons)}</td><td class="n">${r.pops}</td></tr>`)
        .join('');
      $('finishPlace').textContent = me ? (me.place === 1 ? 'Winner!' : `${ordinal(me.place)}`) : 'Results';
      return;
    }
    $('resultsHead').innerHTML = '<th>#</th><th>Racer</th><th class="n">Time</th><th class="n">Best lap</th>';
    const rows = race.standings().map((r) => {
      const best = r.lapTimes.length ? fmtTime(Math.min(...r.lapTimes)) : '–';
      const estimated = r.lapTimes.length < race.opts.laps;
      return `<tr class="${r.isPlayer ? 'me' : ''}"><td>${ordinal(r.place)}</td><td>${esc(r.name)}</td><td class="n">${estimated ? '~' : ''}${fmtTime(r.finishTime)}</td><td class="n">${best}</td></tr>`;
    });
    $('resultsBody').innerHTML = rows.join('');
    $('finishPlace').textContent = me ? `${ordinal(me.place)}${me.place <= 3 ? '!' : ''}` : 'Results';
  }
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
