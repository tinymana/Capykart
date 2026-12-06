import type { Difficulty } from '../game/ai';

export interface Settings {
  autoAccel: boolean;
  assist: boolean;
  autoRecover: boolean;
  difficulty: Difficulty;
  quality: 'high' | 'low';
  sound: boolean;
}

const KEY = 'capykart.settings.v1';

export function loadSettings(touch: boolean): Settings {
  const base: Settings = {
    autoAccel: touch,
    assist: true,
    autoRecover: true,
    difficulty: 'normal',
    quality: touch ? 'low' : 'high',
    sound: true,
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...base, ...JSON.parse(raw) };
  } catch {
    /* storage can be unavailable; defaults are fine */
  }
  return base;
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}
