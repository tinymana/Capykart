import { CHARACTER_BY_ID, CHARACTERS, speciesKey, type Species } from '../game/characters';
import {
  CAPY_OPTIONS, cleanPlate, GLOW_COLORS, GLOW_PRICE, KART_OPTIONS, NOSE_COLORS, ownKey, PAINT_COLORS, sanitizeLook,
  unownedParts, type KartId, type Option, type RacerLook,
} from '../game/cosmetics';
import { KART_BY_ID, KARTS, kartPrice, type KartRatings } from '../game/karts';
import { buy, licenseOf, wearable, type Profile } from '../game/profile';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

type Tab = 'capy' | 'style' | 'extras' | 'outfit' | 'vibe' | 'kart' | 'parts';
const TABS: [Tab, string][] = [['capy', 'CHARACTER'], ['style', 'HATS'], ['extras', 'EXTRAS'], ['outfit', 'OUTFIT'], ['vibe', 'VIBE'], ['kart', 'KART'], ['parts', 'PARTS']];

const PERSONALITY_BLURB: Record<string, string> = {
  chill: 'Leans back and lets the race come to them.',
  sleepy: 'Nods off on the straights. Naps after winning.',
  overconfident: 'Chin up, always. Celebrates early and often.',
  competitive: 'Hunched over the wheel. Hops for joy.',
  goofy: 'Head bobbing, celebrates with donuts.',
  fancy: 'Perfect posture. Takes a polite bow.',
  chaotic: 'Twitchy. Celebrates with flips.',
};
const RATING_LABELS: [keyof KartRatings, string][] = [['speed', 'Top speed'], ['accel', 'Acceleration'], ['handling', 'Handling'], ['drift', 'Drift'], ['traction', 'Traction'], ['weight', 'Weight'], ['boost', 'Boost']];

export interface CreatorHooks {
  profile(): Profile;
  save(): void;
  preview(look: RacerLook): void;
  celebrate(): void;
  horn(id: RacerLook['kart']['horn']): void;
  sfx(name: 'menu' | 'back' | 'item' | 'wrong' | 'coin'): void;
  close(): void;
}

/** The Customize screen: capybara creator and kart garage, with the shop built in. */
export class Creator {
  private draft: RacerLook = sanitizeLook(null);
  private tab: Tab = 'capy';
  private readonly hooks: CreatorHooks;

  constructor(hooks: CreatorHooks) {
    this.hooks = hooks;
    $('crTabs').innerHTML = TABS.map(([id, label]) => `<button data-tab="${id}">${label}</button>`).join('');
    $('crTabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      this.tab = b.dataset.tab as Tab;
      this.hooks.sfx('menu');
      this.render();
      $('crBody').scrollTop = 0;
    });
    $('crBody').addEventListener('click', (e) => this.onClick(e));
    $('crBody').addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === 'crPlate') {
        this.draft.kart.plate = cleanPlate(el.value);
        this.changed(false);
      }
    });
    $('crFoot').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b?.dataset.buy) return;
      const p = this.hooks.profile();
      if (buy(p, b.dataset.buy, Number(b.dataset.price))) {
        this.hooks.sfx('coin');
        this.hooks.save();
      } else this.hooks.sfx('wrong');
      this.render();
    });
    $('crBack').addEventListener('click', () => this.done());
  }

  open(): void {
    this.draft = sanitizeLook(structuredClone(this.hooks.profile().look));
    $('creator').hidden = false;
    this.render();
    this.hooks.preview(this.draft);
  }

  get isOpen(): boolean {
    return !$('creator').hidden;
  }

  /** Keep what's owned; anything not bought goes back to what was worn before. */
  done(): void {
    const p = this.hooks.profile();
    const before = wearable(p);
    p.look = this.draft;
    const worn = wearable(p);
    const dropped = unownedParts(this.draft, new Set(p.owned), kartPrice);
    if (dropped.length) {
      // Unbought items revert to the previous outfit rather than to defaults.
      p.look = sanitizeLook({ capy: { ...before.capy, ...diffOwned(this.draft.capy, worn.capy, before.capy) }, kart: { ...before.kart, ...diffOwned(this.draft.kart, worn.kart, before.kart) } });
      p.look = wearable(p);
    } else p.look = worn;
    this.hooks.save();
    $('creator').hidden = true;
    this.hooks.sfx('back');
    this.hooks.close();
  }

  private changed(full = true): void {
    this.hooks.preview(this.draft);
    if (full) this.render();
    else this.renderFoot();
  }

  private onClick(e: Event): void {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    const { slot, v } = b.dataset;
    if (b.id === 'crCelebrate') {
      this.hooks.celebrate();
      return;
    }
    if (!slot) return;
    const c = this.draft.capy as unknown as Record<string, unknown>;
    const k = this.draft.kart as unknown as Record<string, unknown>;
    if (slot === 'size' || slot === 'chub') c[slot] = Number(v);
    else if (slot === 'headphones') c.headphones = v === 'on';
    else if (slot === 'kart') {
      k.kart = v as KartId;
    } else if (slot === 'species') {
      c.species = v;
      c.fur = CHARACTER_BY_ID[v as Species].fur[0];
    } else if (slot in c) c[slot] = v;
    else if (slot in k) k[slot] = v;
    if (slot === 'horn') this.hooks.horn(v as RacerLook['kart']['horn']);
    else this.hooks.sfx('menu');
    this.changed();
  }

  private render(): void {
    $('crTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const p = this.hooks.profile();
    $('crCoins').textContent = String(p.coins);
    const owned = new Set(p.owned);
    const c = this.draft.capy;
    const k = this.draft.kart;
    const chips = (slot: string, opts: readonly Option[], cur: string, ownSlot = slot) =>
      `<div class="chips">${opts
        .map((o) => {
          const locked = o.price > 0 && !owned.has(ownKey(ownSlot, o.id));
          return `<button data-slot="${slot}" data-v="${o.id}" class="${o.id === cur ? 'on' : ''}">${esc(o.label)}${locked ? `<em>${o.price}</em>` : ''}</button>`;
        })
        .join('')}</div>`;
    const swatches = (slot: string, cols: string[], cur: string) =>
      `<div class="swatches">${cols.map((col) => `<button data-slot="${slot}" data-v="${col}" class="${col === cur ? 'on' : ''}" style="background:${col === 'none' ? 'transparent' : col}" aria-label="${col}">${col === 'none' ? '×' : ''}</button>`).join('')}</div>`;
    const row = (label: string, inner: string) => `<div class="crow"><h3>${label}</h3>${inner}</div>`;
    const sizeOpts: Option[] = [{ id: '0.92', label: 'Small', price: 0 }, { id: '1', label: 'Medium', price: 0 }, { id: '1.12', label: 'Large', price: 0 }];
    const chubOpts: Option[] = [{ id: '0', label: 'Slim', price: 0 }, { id: '0.35', label: 'Comfy', price: 0 }, { id: '0.7', label: 'Round', price: 0 }, { id: '1', label: 'Very round', price: 0 }];
    const nearest = (val: number, opts: Option[]) => opts.reduce((a, o) => (Math.abs(Number(o.id) - val) < Math.abs(Number(a.id) - val) ? o : a)).id;
    let html = '';
    switch (this.tab) {
      case 'capy':
        {
          const me = CHARACTER_BY_ID[c.species];
          const friends = `<div class="chips friends">${CHARACTERS.map((ch) => {
            const mine = ch.id === 'capybara' || owned.has(speciesKey(ch.id));
            return `<button data-slot="species" data-v="${ch.id}" class="${ch.id === c.species ? 'on' : ''} ${mine ? '' : 'locked'}"><b>${ch.icon}</b>${esc(ch.label)}${mine ? '' : '<i>🔒</i>'}</button>`;
          }).join('')}</div>`;
          const lockNote = c.species !== 'capybara' && !owned.has(speciesKey(c.species)) ? `<p class="unlock">🔒 <b>${esc(me.name)}</b>: ${esc(me.how)} to unlock, or buy below.</p>` : '';
          html = row('Character', friends + lockNote) + row('Fur', swatches('fur', me.fur, c.fur)) + row('Pattern', chips('pattern', CAPY_OPTIONS.pattern, c.pattern)) +
            row('Size', chips('size', sizeOpts, nearest(c.size, sizeOpts))) + row('Chubbiness', chips('chub', chubOpts, nearest(c.chub, chubOpts))) +
            (c.species === 'capybara' ? row('Ears', chips('ears', CAPY_OPTIONS.ears, c.ears)) + row('Nose', swatches('nose', NOSE_COLORS, c.nose)) : '') +
            row('Skin', chips('skin', CAPY_OPTIONS.skin, c.skin));
        }
        break;
      case 'style':
        html = row('Eyes', chips('eyes', CAPY_OPTIONS.eyes, c.eyes)) + row('Expression', chips('mouth', CAPY_OPTIONS.mouth, c.mouth)) +
          row('Hat', chips('hat', CAPY_OPTIONS.hat, c.hat)) + (['cap', 'helmet', 'cowboy', 'tophat', 'party', 'beanie', 'bucket', 'wizard', 'propeller'].includes(c.hat) ? row('Hat colour', swatches('hatColor', PAINT_COLORS, c.hatColor)) : '') +
          row('Glasses', chips('glasses', CAPY_OPTIONS.glasses, c.glasses));
        break;
      case 'extras':
        html = row('Face', chips('face', CAPY_OPTIONS.face, c.face)) + row('Neck', chips('neck', CAPY_OPTIONS.neck, c.neck)) +
          row('On your back', chips('back', CAPY_OPTIONS.back, c.back)) + row('Headphones', chips('headphones', CAPY_OPTIONS.headphones, c.headphones ? 'on' : 'off'));
        break;
      case 'outfit':
        html = row('Outfit', chips('outfit', CAPY_OPTIONS.outfit, c.outfit)) +
          (['tee', 'hawaiian', 'racing', 'pajamas', 'superhero'].includes(c.outfit) ? row('Colour', swatches('outfitColor', PAINT_COLORS, c.outfitColor)) : '');
        break;
      case 'vibe':
        html = row('Personality', `<div class="persona">${CAPY_OPTIONS.personality
          .map((o) => `<button data-slot="personality" data-v="${o.id}" class="${o.id === c.personality ? 'on' : ''}"><b>${o.label}</b><span>${PERSONALITY_BLURB[o.id]}</span></button>`)
          .join('')}</div>`) + `<p class="note">Personality changes animations and celebrations, never speed.</p><div class="row"><button class="pbtn go mini" id="crCelebrate">PREVIEW CELEBRATION</button></div>`;
        break;
      case 'kart': {
        const lic = licenseOf(p.stats.points);
        html = `<div class="karts">${KARTS.map((kd) => {
          const own = kd.price === 0 || owned.has(ownKey('kart', kd.id));
          const lockedByLicense = kd.requires && lic.index < kd.requires.license;
          const bars = RATING_LABELS.map(([key, label]) => `<div class="bar"><span>${label}</span><i style="width:${kd.ratings[key] * 20}%"></i></div>`).join('');
          return `<button data-slot="kart" data-v="${kd.id}" class="kartcard ${kd.id === k.kart ? 'on' : ''}"><b>${esc(kd.name)}</b><span class="blurb">${esc(kd.blurb)}</span>${bars}<span class="tag">${own ? 'OWNED' : lockedByLicense ? `${kd.requires!.text} + ${kd.price}` : `<em>${kd.price}</em>`}</span></button>`;
        }).join('')}</div><p class="note">Every kart has the same total stats: rare karts are different, not better.</p>`;
        break;
      }
      case 'parts':
        html = row('Paint', swatches('paint', PAINT_COLORS, k.paint)) + row('Wrap', chips('wrap', KART_OPTIONS.wrap, k.wrap)) + row('Trim', swatches('trim', PAINT_COLORS, k.trim)) +
          row('Livery', chips('livery', KART_OPTIONS.livery, k.livery)) + row('Wheels', chips('wheels', KART_OPTIONS.wheels, k.wheels)) +
          row('Spoiler', chips('spoiler', KART_OPTIONS.spoiler, k.spoiler)) + row('Exhaust', chips('exhaust', KART_OPTIONS.exhaust, k.exhaust)) +
          row(`Underglow${owned.has('glow') ? '' : ` <em>${GLOW_PRICE}</em>`}`, swatches('glow', GLOW_COLORS, k.glow)) +
          row('Boost trail', chips('trail', KART_OPTIONS.trail, k.trail)) + row('Horn (tap to hear)', chips('horn', KART_OPTIONS.horn, k.horn)) +
          row('Number plate', `<input id="crPlate" maxlength="7" value="${esc(k.plate)}" autocomplete="off" spellcheck="false" autocapitalize="characters" aria-label="Number plate">`);
        break;
    }
    $('crBody').innerHTML = html;
    this.renderFoot();
  }

  /** The shop line: what the preview is wearing that isn't owned yet. */
  private renderFoot(): void {
    const p = this.hooks.profile();
    const missing = unownedParts(this.draft, new Set(p.owned), kartPrice);
    const lic = licenseOf(p.stats.points);
    const foot = $('crFoot');
    if (!missing.length) {
      foot.innerHTML = `<span class="ok">Everything here is yours. Tap DONE to wear it.</span>`;
      return;
    }
    foot.innerHTML = missing
      .map((m) => {
        const kartId = m.key.startsWith('kart:') ? (m.key.slice(5) as KartId) : null;
        const req = kartId ? KART_BY_ID[kartId].requires : undefined;
        const blocked = req && lic.index < req.license;
        const label = kartId ? KART_BY_ID[kartId].name : m.label;
        const can = !blocked && p.coins >= m.price;
        return `<div class="buy"><span>${esc(label)}</span><button class="pbtn go mini" data-buy="${m.key}" data-price="${m.price}" ${can ? '' : 'disabled'}>${blocked ? `NEEDS ${req!.text.toUpperCase()}` : can ? `BUY ${m.price}` : `${m.price - p.coins} MORE`}</button></div>`;
      })
      .join('');
  }
}

/** For each field: keep the draft's value if it survived `wearable`, else the previous one. */
function diffOwned<T extends object>(draft: T, worn: T, before: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(draft) as (keyof T)[]) out[key] = draft[key] === worn[key] ? draft[key] : before[key];
  return out;
}
