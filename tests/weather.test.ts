import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { effectiveWeather, rollWeather } from '../src/game/weather';
import { PROTOCOL, type S2C } from '../src/net/protocol';
import { RoomManager, type Conn } from '../server/rooms';

describe('weather', () => {
  it('a fixed pick is kept; a surprise is mostly sunny but sometimes not', () => {
    expect(rollWeather('night', 0.99)).toBe('night');
    const seen = new Map<string, number>();
    for (let i = 0; i < 1000; i++) {
      const w = rollWeather('auto', i / 1000);
      seen.set(w, (seen.get(w) ?? 0) + 1);
    }
    expect([...seen.keys()].sort()).toEqual(['day', 'night', 'rain', 'sunset']);
    expect(seen.get('day')).toBeGreaterThan(400);
  });

  it('indoor courses ignore it, night courses stay at night, and rain turns to snow on snowy courses', () => {
    expect(effectiveWeather('kitchen', 'rain')).toBe('day');
    expect(effectiveWeather('crystal', 'night')).toBe('day');
    expect(effectiveWeather('disco', 'sunset')).toBe('day');
    expect(effectiveWeather('disco', 'rain')).toBe('rain');
    expect(effectiveWeather('snow', 'rain')).toBe('snow');
    expect(effectiveWeather('coconut', 'night')).toBe('night');
  });

  it('online: the host picks it, the server rolls it in the lobby and sends it with the start', () => {
    class Fake implements Conn {
      inbox: S2C[] = [];
      send(m: S2C) {
        this.inbox.push(m);
      }
      close() {}
    }
    const m = new RoomManager();
    const a = new Fake();
    m.message(a, { t: 'create', pid: 'player-aaaa', name: 'Ana', look: DEFAULT_LOOK, assist: true, v: PROTOCOL });
    const room = () => [...a.inbox].reverse().find((x) => x.t === 'room') as Extract<S2C, { t: 'room' }>;
    m.message(a, { t: 'settings', settings: { weather: 'rain' } });
    expect(room().settings.weather).toBe('rain');
    expect(room().settings.wx).toBe('rain');
    m.message(a, { t: 'settings', settings: { weather: 'tornado' as never } });
    expect(room().settings.weather).toBe('rain');
    m.message(a, { t: 'start' });
    m.message(a, { t: 'loaded' });
    expect((a.inbox.find((x) => x.t === 'start') as Extract<S2C, { t: 'start' }>).weather).toBe('rain');
  });
});
