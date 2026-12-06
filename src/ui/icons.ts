import type { ItemId } from '../game/items';

/** Small hand-drawn item icons (inline SVG, 48×48). Placeholder art in the game's palette. */
const O = 'stroke="#1d1240" stroke-width="3" stroke-linejoin="round"';

export const ITEM_ICONS: Record<ItemId, string> = {
  orange: `<circle cx="24" cy="27" r="15" fill="#ff9a1f" ${O}/><path d="M24 12c3-6 9-7 12-5-2 5-7 7-12 5z" fill="#5fb84a" ${O}/><path d="M7 10l4 4M41 12l-4 4M5 27h4" stroke="#ff4f6d" stroke-width="3" stroke-linecap="round"/>`,
  coconut: `<circle cx="24" cy="25" r="16" fill="#8a5a32" ${O}/><circle cx="19" cy="20" r="2.6" fill="#1d1240"/><circle cx="28" cy="20" r="2.6" fill="#1d1240"/><circle cx="23.5" cy="28" r="2.6" fill="#1d1240"/>`,
  slick: `<path d="M6 30a18 18 0 0 0 36 0z" fill="#ff5f7e" ${O}/><path d="M9 30a15 15 0 0 0 30 0" fill="none" stroke="#5fb84a" stroke-width="4"/><circle cx="18" cy="35" r="1.8" fill="#1d1240"/><circle cx="28" cy="36" r="1.8" fill="#1d1240"/><path d="M14 17c2-4 6-4 8 0" fill="#ff5f7e" ${O}/>`,
  duck: `<ellipse cx="22" cy="31" rx="15" ry="10" fill="#ffd23f" ${O}/><circle cx="30" cy="17" r="8" fill="#ffd23f" ${O}/><path d="M37 17l8 2-8 3z" fill="#ff9a1f" ${O}/><circle cx="31" cy="15" r="1.8" fill="#1d1240"/>`,
  bubble: `<circle cx="24" cy="26" r="16" fill="#8fe3ff" fill-opacity=".75" ${O}/><path d="M16 20a9 9 0 0 1 7-6" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M18 8c-2-3 2-4 0-7M26 8c-2-3 2-4 0-7" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  golden: `<circle cx="24" cy="27" r="15" fill="#ffd23f" ${O}/><path d="M24 12c3-6 9-7 12-5-2 5-7 7-12 5z" fill="#5fb84a" ${O}/><path d="M18 22l3 3M27 31l3 3" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M4 22h6M38 40l5 3M42 26h4" stroke="#ff9a1f" stroke-width="3" stroke-linecap="round"/>`,
  pelican: `<path d="M8 28c6-10 20-12 28-6l-6 10c-6 4-16 4-22-4z" fill="#ffffff" ${O}/><path d="M30 20l15 2-13 6z" fill="#ff9a1f" ${O}/><path d="M14 24l-8-10 14 6" fill="#e6e6f0" ${O}/><circle cx="30" cy="21" r="1.6" fill="#1d1240"/>`,
  stampede: `<ellipse cx="14" cy="30" rx="9" ry="6" fill="#a8693d" ${O}/><ellipse cx="34" cy="30" rx="9" ry="6" fill="#a8693d" ${O}/><ellipse cx="24" cy="20" rx="10" ry="7" fill="#b9784a" ${O}/><path d="M2 40h12M18 44h14M36 40h10" stroke="#e9cf94" stroke-width="3" stroke-linecap="round"/>`,
  bananas: `<path d="M8 14c4 16 18 22 30 14-12 2-22-4-26-16z" fill="#ffd23f" ${O}/><path d="M16 10c4 14 16 20 26 12-10 0-18-4-22-14z" fill="#ffe066" ${O}/><path d="M24 6c3 10 12 14 19 9-7-1-13-4-16-11z" fill="#ffd23f" ${O}/>`,
  sleepy: `<path d="M10 34a8 8 0 0 1 2-16 10 10 0 0 1 19-2 8 8 0 0 1 8 14 6 6 0 0 1-4 4z" fill="#d9dbe6" ${O}/><path d="M30 6h8l-8 8h8" fill="none" stroke="#7a4be0" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`,
  bamboo: `<rect x="8" y="6" width="7" height="36" rx="3" fill="#5fb84a" ${O}/><rect x="20.5" y="6" width="7" height="36" rx="3" fill="#7fd06a" ${O}/><rect x="33" y="6" width="7" height="36" rx="3" fill="#5fb84a" ${O}/><path d="M8 20h7M20.5 26h7M33 18h7" stroke="#1d1240" stroke-width="2.5"/>`,
  freeze: `<path d="M24 4v40M7 14l34 20M7 34l34-20" stroke="#59c8ff" stroke-width="5" stroke-linecap="round"/><path d="M24 4v40M7 14l34 20M7 34l34-20" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/><circle cx="24" cy="24" r="5" fill="#ffffff" ${O}/>`,
};

export function iconSvg(id: ItemId | null): string {
  return id ? `<svg viewBox="0 0 48 48" aria-hidden="true">${ITEM_ICONS[id]}</svg>` : '';
}
