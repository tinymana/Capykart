import { describe, expect, it } from 'vitest';
import type { KartState } from '../src/game/kart';
import { Track } from '../src/game/track';
import { COCONUT_COAST } from '../src/game/tracks';
import { DEFAULT_LOOK } from '../src/game/cosmetics';
import { OnlineRace } from '../src/net/online';
import { PROTOCOL, type C2S, type S2C } from '../src/net/protocol';
import { RoomManager, type Conn } from '../server/rooms';

const track = new Track(COCONUT_COAST);

/** A client and the real room server joined by a laggy, jittery link. */
function link(m: RoomManager, oneWayMs: number, jitterMs: number) {
  let clock = 0;
  const toServer: { at: number; msg: C2S }[] = [];
  const toClient: { at: number; msg: S2C }[] = [];
  const inbox: S2C[] = [];
  let seed = 9;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const lag = () => oneWayMs + rnd() * jitterMs;
  const conn: Conn = { send: (msg) => toClient.push({ at: clock + lag(), msg }), close() {} };
  return {
    conn,
    inbox,
    send: (msg: C2S) => toServer.push({ at: clock + lag(), msg }),
    tick(nowMs: number) {
      clock = nowMs;
      // Deliver in send order (TCP), once due.
      while (toServer.length && toServer[0].at <= clock) m.message(conn, toServer.shift()!.msg);
      while (toClient.length && toClient[0].at <= clock) inbox.push(toClient.shift()!.msg);
    },
  };
}

function follow(k: KartState) {
  const a = track.at(k.s + Math.max(8, k.speed * 0.6));
  let dh = Math.atan2(a.z - k.z, a.x - k.x) - k.h;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  const turn = track.turnAhead(k.s, 4, 40);
  return { steer: Math.max(-1, Math.min(1, dh * 2.5)), throttle: 1, brake: 0, drift: Math.abs(turn) > 0.7 && k.speed > 16 };
}

describe('netcode', () => {
  for (const [ping, jitter] of [[40, 10], [90, 40]]) {
    it(`predicts the local kart closely with ${ping * 2} ms round trip and reaches the same result as the server`, () => {
      const m = new RoomManager();
      const L = link(m, ping, jitter);
      L.send({ t: 'create', pid: 'player-test1', name: 'Tester', look: DEFAULT_LOOK, assist: true, v: PROTOCOL });
      let now = 0;
      const dt = 1 / 60;
      let online: OnlineRace | null = null;
      let started = false;
      let sum = 0;
      let samples = 0;
      let lastCorr = 0;
      for (let f = 0; f < 60 * 120; f++) {
        now += dt * 1000;
        L.tick(now);
        m.advance(dt);
        for (const msg of L.inbox.splice(0)) {
          if (msg.t === 'room' && !started && msg.state === 'lobby') {
            started = true;
            // Items off: random hits from CPUs would make the correction numbers noisy.
            L.send({ t: 'settings', settings: { laps: 1, items: false } });
            L.send({ t: 'start' });
          }
          if (msg.t === 'start') {
            online = new OnlineRace(track, msg, 'player-test1', { assist: true, autoRecover: true }, L.send, now);
            L.send({ t: 'loaded' });
          }
          else online?.receive(msg, now);
        }
        if (!online) continue;
        online.step(dt, follow(online.mine.kart), now);
        if (online.corrections !== lastCorr) {
          lastCorr = online.corrections;
          const me = online.mine;
          sum += Math.hypot(me.ox, me.oz);
          samples++;
        }
        if (online.done) break;
      }
      expect(online).not.toBeNull();
      expect(online!.done).toBe(true);
      expect(samples).toBeGreaterThan(100);
      // Typical visual correction stays well under a kart length.
      expect(sum / samples).toBeLessThan(ping > 50 ? 1.2 : 0.7);
      const room = [...m.rooms.values()][0];
      const serverMe = room.race!.racers.find((r) => r.isPlayer)!;
      expect(online!.mine.place).toBe(serverMe.place);
      expect(online!.mine.lapTimes).toEqual(serverMe.lapTimes.map((t) => Math.round(t * 1000) / 1000));
    });
  }
});
