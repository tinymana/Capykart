/**
 * Weather and time of day for a race. Purely cosmetic (no grip or speed changes), so records,
 * ghosts and online races stay fair whatever the sky is doing.
 */

export type Weather = 'day' | 'sunset' | 'night' | 'rain';
/** What a player can choose: a fixed weather, or a surprise each race. */
export type WeatherPick = Weather | 'auto';

export const WEATHERS: { id: WeatherPick; icon: string; label: string }[] = [
  { id: 'auto', icon: '🎲', label: 'Surprise' },
  { id: 'day', icon: '☀️', label: 'Day' },
  { id: 'sunset', icon: '🌅', label: 'Sunset' },
  { id: 'night', icon: '🌙', label: 'Night' },
  { id: 'rain', icon: '🌧️', label: 'Rain' },
];

/** Surprise odds: mostly sunny, sometimes something special. */
const ODDS: [Weather, number][] = [['day', 50], ['sunset', 17], ['night', 18], ['rain', 15]];

export function isWeatherPick(v: unknown): v is WeatherPick {
  return WEATHERS.some((w) => w.id === v);
}

/** Resolve a pick to an actual weather (rand in [0, 1)). */
export function rollWeather(pick: WeatherPick | undefined, rand: number): Weather {
  if (pick && pick !== 'auto') return pick;
  let r = rand * ODDS.reduce((t, [, n]) => t + n, 0);
  for (const [w, n] of ODDS) if ((r -= n) < 0) return w;
  return 'day';
}

/** Courses that are already at night, and the two that are indoors (or underground). */
const NIGHT_THEMES = new Set(['tokyo', 'disco', 'market', 'crystal']);
const INDOOR_THEMES = new Set(['kitchen', 'crystal']);

/**
 * What a course actually shows: indoor courses ignore the weather, night courses stay at
 * night (sunset/night look as normal), and rain falls as snow on snowy courses.
 */
export function effectiveWeather(theme: string, w: Weather | undefined): Weather | 'snow' {
  if (!w || INDOOR_THEMES.has(theme)) return 'day';
  if (NIGHT_THEMES.has(theme) && (w === 'sunset' || w === 'night')) return 'day';
  if (w === 'rain' && theme === 'snow') return 'snow';
  return w;
}
