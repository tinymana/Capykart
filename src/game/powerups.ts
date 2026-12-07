import { BOX_RADIUS, BOX_RESPAWN, BURST_RADIUS, CHILL_TIME, HIT_RADIUS, ITEMS, placeBoxes, ROULETTE, rollItem, SPIN_TIME, type ItemBox, type ItemId, type WorldObject } from './items';
import type { Race, Racer } from './race';

/** Per-racer power-up state, kept on the Racer. */
export interface ItemState {
  item: ItemId | null;
  uses: number;
  /** Seconds left on the roulette before the item is revealed. */
  roulette: number;
  /** Chill meter, 0..1. */
  chill: number;
  /** Seconds left on shields. The duck lasts until it takes a hit (or times out). */
  duck: number;
  bubble: number;
  stampede: number;
  itemHeld: boolean;
  chillHeld: boolean;
  /** CPU: seconds to wait before using the item it's holding. */
  aiWait: number;
  nearCd: number;
}

export function freshItemState(): ItemState {
  return { item: null, uses: 0, roulette: 0, chill: 0, duck: 0, bubble: 0, stampede: 0, itemHeld: false, chillHeld: false, aiWait: 0, nearCd: 0 };
}

/** Chill earned or lost for things that happen to a kart. */
const CHILL_GAIN: Record<string, number> = {
  tier1: 0.03, tier2: 0.04, tier3: 0.05,
  boost1: 0.04, boost2: 0.07, boost3: 0.1,
  'trick-boost': 0.14,
  wall: -0.06, bump: -0.02,
};

/**
 * Item boxes, items, projectiles, hazards and Chill Mode for one race. Runs inside Race.step,
 * so it is server-authoritative online and deterministic from the race seed.
 */
export class PowerUps {
  readonly race: Race;
  readonly boxes: ItemBox[];
  objects: WorldObject[] = [];
  private nextId = 1;

  constructor(race: Race) {
    this.race = race;
    this.boxes = placeBoxes(race.track);
  }

  private emit(racer: number, type: string): void {
    this.race.events.push({ racer, type });
  }

  /** Called once per race step after the karts move. */
  step(dt: number, racing: boolean): void {
    const race = this.race;
    const track = race.track;
    for (const b of this.boxes) b.respawn = Math.max(0, b.respawn - dt);

    // Chill from this step's kart events.
    for (const e of race.events) {
      const g = CHILL_GAIN[e.type];
      if (g && e.racer >= 0) this.addChill(race.racers[e.racer], g);
    }

    for (const r of race.racers) {
      if (r.out) continue;
      const st = r.items;
      const k = r.kart;
      st.duck = Math.max(0, st.duck - dt);
      st.bubble = Math.max(0, st.bubble - dt);
      st.stampede = Math.max(0, st.stampede - dt);
      st.nearCd = Math.max(0, st.nearCd - dt);
      if (!racing) continue;
      if (k.drifting && !k.offroad) this.addChill(r, 0.02 * dt);
      if (k.draft > 1) this.addChill(r, 0.035 * dt);

      // Pick up boxes.
      for (const b of this.boxes) {
        if (b.respawn > 0) continue;
        if (Math.hypot(k.x - b.x, k.z - b.z) < BOX_RADIUS && Math.abs(k.y + 0.6 - b.y) < 2.5) {
          b.respawn = BOX_RESPAWN;
          this.emit(r.id, 'box');
          if (!st.item && st.roulette <= 0 && !r.finished) {
            st.roulette = ROULETTE;
            this.emit(r.id, 'roulette');
          }
        }
      }
      if (st.roulette > 0) {
        st.roulette -= dt;
        if (st.roulette <= 0) {
          st.roulette = 0;
          // Battle: mid-pack odds, comeback odds on your last balloon.
          const place = race.opts.battle ? (r.balloons <= 1 ? race.racers.length : 2) : r.place;
          st.item = rollItem(place, race.racers.length, race.rand);
          st.uses = ITEMS[st.item].uses;
          st.aiWait = race.opts.battle ? 0.2 + race.rand() * 0.8 : 0.5 + race.rand() * 2.5;
          this.emit(r.id, 'item-get');
        }
      }

      // Use item / Chill Mode on the press (not while held).
      const inp = r.input;
      const wantItem = r.ai ? this.cpuWantsItem(r, dt) : !!inp.item;
      // Holding back (brake / down) while using an item throws it behind, like Mario Kart.
      const back = r.ai ? this.cpuThrowsBack(r) : !!inp.back || (inp.brake ?? 0) > 0.5;
      if (wantItem && !st.itemHeld && st.item && st.roulette <= 0 && k.spin <= 0) this.use(r, back);
      st.itemHeld = !!(r.ai ? false : inp.item);
      const wantChill = r.ai ? st.chill >= 1 && Math.abs(track.turnAhead(k.s, 0, 60)) < 0.4 : !!inp.chill;
      if (wantChill && !st.chillHeld && st.chill >= 1 && k.spin <= 0) {
        st.chill = 0;
        k.chillTime = CHILL_TIME;
        this.emit(r.id, 'chill');
      }
      st.chillHeld = !!(r.ai ? false : inp.chill);
    }

    this.moveObjects(dt);
    this.stampedes();
  }

  private addChill(r: Racer, v: number): void {
    const st = r.items;
    const before = st.chill;
    if (r.kart.chillTime > 0 && v > 0) return;
    st.chill = Math.max(0, Math.min(1, st.chill + v));
    if (before < 1 && st.chill >= 1) this.emit(r.id, 'chill-ready');
  }

  /** Shielded, chilled or stampeding karts shrug hits off. Returns true if the hit landed. */
  hit(target: Racer, by: number, cause: string): boolean {
    const st = target.items;
    const k = target.kart;
    if (k.chillTime > 0 || st.bubble > 0 || st.stampede > 0) {
      this.emit(target.id, 'blocked');
      return false;
    }
    if (st.duck > 0) {
      st.duck = 0;
      this.emit(target.id, 'duck-saved');
      return false;
    }
    if (k.spin > 0 || target.out) return false;
    k.spin = SPIN_TIME;
    this.addChill(target, -0.25);
    this.emit(target.id, 'hit');
    this.emit(target.id, `hitby:${cause}`);
    if (by >= 0 && by !== target.id) this.emit(by, `hit-by-me:${cause}`);
    this.race.battleHit(target, by);
    return true;
  }

  private spawn(r: Racer, type: WorldObject['type'], ds: number, d: number, vs: number, vd: number, life: number, target = -1): void {
    const smp = this.race.track.at(r.kart.s + ds);
    this.objects.push({
      id: this.nextId++, type, s: smp.s, d, x: smp.x + smp.rx * d, y: smp.y, z: smp.z + smp.rz * d,
      vs, vd, life, owner: r.id, target, arm: 0.5,
    });
  }

  private use(r: Racer, back = false): void {
    const st = r.items;
    const k = r.kart;
    const id = st.item!;
    const fwd = Math.max(0, k.speed);
    switch (id) {
      // Thrown backwards, projectiles fly at their own speed the other way down the track.
      case 'orange': back ? this.spawn(r, 'orange', -3, k.d, -16, 0, 3) : this.spawn(r, 'orange', 2.5, k.d, fwd + 16, 0, 3); break;
      case 'coconut': this.spawn(r, 'coconut', back ? -3 : 2.5, k.d, back ? -18 : Math.max(32, fwd + 8), (this.race.rand() < 0.5 ? -1 : 1) * 9, 6); break;
      case 'bamboo': back ? this.spawn(r, 'bamboo', -3, k.d, -20, 0, 2) : this.spawn(r, 'bamboo', 2.5, k.d, fwd + 22, 0, 2); break;
      case 'slick': this.spawn(r, 'slick', -3, k.d, 0, 0, 30); break;
      case 'bananas': this.spawn(r, 'banana', -2.5, k.d, 0, 0, 30); break;
      case 'pelican': {
        const target = this.race.opts.battle
          ? this.race.racers.filter((o) => o !== r && !o.out).sort((a, b) => Math.hypot(a.kart.x - k.x, a.kart.z - k.z) - Math.hypot(b.kart.x - k.x, b.kart.z - k.z))[0]
          : this.race.racers.find((o) => o.place === r.place - 1) ?? this.race.racers.find((o) => o.place === 1 && o !== r);
        if (target) this.spawn(r, 'pelican', 0, k.d, 55, 0, 8, target.id);
        break;
      }
      case 'duck': st.duck = 20; break;
      case 'bubble': st.bubble = 6; break;
      case 'golden':
        k.boost = Math.max(k.boost, 2.2);
        k.boostMul = 1.45;
        k.boostTier = 3;
        break;
      case 'stampede':
        st.stampede = 3.5;
        k.boost = Math.max(k.boost, 3.5);
        k.boostMul = 1.38;
        k.boostTier = 2;
        break;
      case 'sleepy':
        for (const o of this.race.racers) if (o !== r && (this.race.opts.battle ? !o.out : o.place < r.place) && !o.finished && this.protectedFrom(o) === null) o.kart.drowsy = 3.5;
        break;
      case 'freeze':
        for (const o of this.race.racers) {
          if (o === r || o.finished) continue;
          if (Math.hypot(o.kart.x - k.x, o.kart.z - k.z) < 22 && this.protectedFrom(o) === null) o.kart.slow = 1.6;
        }
        break;
    }
    this.emit(r.id, `use:${id}`);
    st.uses--;
    if (st.uses <= 0) {
      st.item = null;
      st.uses = 0;
    } else st.aiWait = 0.6 + this.race.rand();
  }

  /** Area effects respect the same protection as hits (the duck is not used up by them). */
  private protectedFrom(o: Racer): string | null {
    if (o.kart.chillTime > 0 || o.items.bubble > 0 || o.items.stampede > 0) {
      this.emit(o.id, 'blocked');
      return 'blocked';
    }
    return null;
  }

  private moveObjects(dt: number): void {
    const race = this.race;
    const track = race.track;
    const keep: WorldObject[] = [];
    for (const o of this.objects) {
      o.life -= dt;
      o.arm -= dt;
      if (o.type === 'pelican') {
        const t = race.racers[o.target];
        if (t) {
          let gap = t.kart.s - o.s;
          if (gap < -track.length / 2) gap += track.length;
          if (gap > track.length / 2) gap -= track.length;
          o.s = track.wrap(o.s + Math.sign(gap) * Math.min(Math.abs(gap), o.vs * dt));
          o.d += (t.kart.d - o.d) * Math.min(1, dt * 4);
        }
      } else {
        o.s = track.wrap(o.s + o.vs * dt);
        o.d += o.vd * dt;
      }
      const smp = track.at(o.s);
      const lim = smp.w / 2 + (smp.bridge ? 0.3 : 2);
      if (Math.abs(o.d) > lim) {
        o.d = Math.sign(o.d) * lim;
        o.vd = -o.vd; // coconuts bounce off the fences
      }
      o.x = smp.x + smp.rx * o.d;
      o.z = smp.z + smp.rz * o.d;
      o.y = smp.y + (o.type === 'pelican' ? 2.5 : 0);

      let gone = o.life <= 0;
      // Stampedes flatten hazards they run through.
      for (const r of race.racers) {
        if (gone) break;
        if (r.out) continue;
        const k = r.kart;
        const dist = Math.hypot(k.x - o.x, k.z - o.z);
        if (r.id === o.owner && o.arm > 0) continue;
        if (o.type === 'pelican' && r.id !== o.target) continue;
        if (dist < HIT_RADIUS[o.type] && Math.abs(k.y - smp.y) < 2.5) {
          if (r.items.stampede > 0 && (o.type === 'slick' || o.type === 'banana')) {
            gone = true;
            this.emit(r.id, 'cleared');
            break;
          }
          if (o.type === 'orange') {
            this.emit(-1, 'burst');
            for (const q of race.racers) if (Math.hypot(q.kart.x - o.x, q.kart.z - o.z) < BURST_RADIUS) this.hit(q, o.owner, 'orange');
          } else this.hit(r, o.owner, o.type);
          gone = true;
        } else if ((o.type === 'slick' || o.type === 'banana') && dist < 3.6 && r.items.nearCd <= 0 && k.speed > 12) {
          // Dodged it: a near miss earns a little chill.
          r.items.nearCd = 1.5;
          this.addChill(r, 0.04);
        }
      }
      if (!gone) keep.push(o);
    }
    this.objects = keep;
  }

  private stampedes(): void {
    const rs = this.race.racers;
    for (const r of rs) {
      if (r.items.stampede <= 0 || r.out) continue;
      for (const o of rs) {
        if (o === r) continue;
        if (Math.hypot(o.kart.x - r.kart.x, o.kart.z - r.kart.z) < 2.6) this.hit(o, r.id, 'stampede');
      }
    }
  }

  /** CPU item sense: attack someone in front, drop when chased, shield when threatened, boost on straights. */
  /** Someone right behind and nobody worth hitting ahead: CPUs throw backwards too. */
  private cpuThrowsBack(r: Racer): boolean {
    const st = r.items;
    if (!st.item || ITEMS[st.item].kind !== 'attack' || st.item === 'pelican') return false;
    const k = r.kart;
    let behind = false;
    let ahead = false;
    for (const o of this.race.racers) {
      if (o === r || o.out) continue;
      const dx = o.kart.x - k.x;
      const dz = o.kart.z - k.z;
      const along = dx * Math.cos(k.h) + dz * Math.sin(k.h);
      const side = Math.abs(-dx * Math.sin(k.h) + dz * Math.cos(k.h));
      if (along < -3 && along > -26 && side < 4) behind = true;
      if (along > 3 && along < 40 && side < 5) ahead = true;
    }
    return behind && !ahead;
  }

  private cpuWantsItem(r: Racer, dt: number): boolean {
    const st = r.items;
    if (!st.item || st.roulette > 0) return false;
    st.aiWait -= dt;
    if (st.aiWait > 0) return false;
    const k = r.kart;
    const others = this.race.racers.filter((o) => o !== r && !o.out);
    const ahead = (max: number, cone: number) =>
      others.some((o) => {
        const dx = o.kart.x - k.x;
        const dz = o.kart.z - k.z;
        const along = dx * Math.cos(k.h) + dz * Math.sin(k.h);
        const side = Math.abs(-dx * Math.sin(k.h) + dz * Math.cos(k.h));
        return along > 3 && along < max && side < cone;
      });
    const behind = others.some((o) => {
      const dx = o.kart.x - k.x;
      const dz = o.kart.z - k.z;
      const along = dx * Math.cos(k.h) + dz * Math.sin(k.h);
      return along < -2 && along > -18 && Math.hypot(dx, dz) < 20;
    });
    const straight = Math.abs(this.race.track.turnAhead(k.s, 0, 50)) < 0.35;
    switch (ITEMS[st.item].kind) {
      case 'attack':
        return st.item === 'pelican' || this.cpuThrowsBack(r) || ahead(st.item === 'coconut' ? 45 : 30, this.race.opts.battle ? 5 : 3) || st.aiWait < (this.race.opts.battle ? -3 : -8);
      case 'drop':
        return behind || st.aiWait < -6;
      case 'defend':
        return this.objects.some((o) => o.owner !== r.id && Math.hypot(o.x - k.x, o.z - k.z) < 25) || st.aiWait < -10;
      case 'boost':
        return straight && k.speed > 10;
      case 'area':
        return st.item === 'sleepy' || others.some((o) => Math.hypot(o.kart.x - k.x, o.kart.z - k.z) < 16);
    }
  }
}
