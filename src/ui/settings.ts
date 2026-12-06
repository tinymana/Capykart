import type { Difficulty } from '../game/ai';
import type { WeatherPick } from '../game/weather';

export interface Settings {
  autoAccel: boolean;
  assist: boolean;
  autoRecover: boolean;
  difficulty: Difficulty;
  /** auto = resolution adapts to keep the frame rate up; shadows only on desktop. */
  quality: 'auto' | 'high' | 'low';
  sound: boolean;
  music: boolean;
  /** The announcer's voice. */
  announcer: boolean;
  steering: 'buttons' | 'wheel' | 'tilt';
  vibrate: boolean;
  items: boolean;
  /** Weather for solo races ('auto' = a surprise each race). */
  weather: WeatherPick;
  /** Speed class for solo races. */
  cc: 50 | 100 | 150 | 200;
}

const KEY = 'capykart.settings.v2';

export function loadSettings(touch: boolean): Settings {
  const base: Settings = {
    autoAccel: touch,
    assist: true,
    autoRecover: true,
    difficulty: 'normal',
    quality: 'auto',
    sound: true,
    music: true,
    announcer: true,
    steering: 'buttons',
    vibrate: true,
    items: true,
    cc: 100,
    weather: 'auto',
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
