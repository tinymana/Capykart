# Multiplayer

Private rooms for up to eight racers, with a 4-letter room code. No accounts, no chat.

## How it works

- **Server-authoritative.** `server/` runs the same race code as the game (`src/game/`) at 120 steps a second. Clients send only their steering input (30 times a second); the server decides positions, collisions, laps, places and results, and sends a snapshot of every kart 20 times a second.
- **Client prediction.** Your own kart moves the instant you steer. Each snapshot, the client rewinds your kart to the server's version, replays the input the server hasn't seen yet, and blends away any difference over a few frames (`src/net/online.ts`).
- **Interpolation.** Everyone else is drawn 120 ms in the past, blended between two snapshots, so they move smoothly even on a jittery connection.
- **Validated progress.** Laps only count through every checkpoint in order, distance can't jump, and inputs are clamped, rate-limited and checked for replays.
- **Reconnection.** Each device has an anonymous player id. If a phone drops (or the page reloads), a CPU drives that kart until the player rejoins (automatic, with back-off), then hands it straight back.
- **Host hand-over.** The host only runs the lobby. If they leave, the next player becomes host. After a race the host returns everyone to the lobby (or it happens on its own after 30 s).

Measured in `tests/netcode.test.ts` against the real server over a simulated laggy link: the average visual correction to your own kart is about 0.2 m at 80 ms round trip and 0.3 m at 180 ms.

## Running it locally

```bash
npm run server     # room server on ws://localhost:8787 (restarts on change)
npm run dev        # the game; on localhost it finds the server automatically
```

Phones on the same Wi-Fi: open the dev URL that Vite prints with `--host`; the game connects to port 8787 on the same address.

## Hosting the room server

**Live:** `wss://capykart-server.onrender.com` (Render, free plan; health check at https://capykart-server.onrender.com/health). The game uses it by default (`LIVE_SERVER` in `src/net/client.ts`); the `CAPYKART_SERVER_URL` repository variable overrides it.

The game itself stays on GitHub Pages. The room server is one small Node process holding rooms in memory.

1. **Deploy the server.**
   - Render: render.com → New → Blueprint → this repo (uses `render.yaml`).
   - Anywhere else: build the `Dockerfile`, or run `npm ci && npm run build:server && npm start`.
   - Optional `ALLOWED_ORIGINS` (comma-separated) limits which sites may connect.
2. **Point the game at it.** In GitHub: Settings → Secrets and variables → Actions → Variables → New variable `CAPYKART_SERVER_URL` = `wss://<your-server-host>` . Re-run the Pages workflow (or push to `main`).
3. Test without rebuilding: open the game with `?server=wss://<your-server-host>` once; the device remembers it.

Check the server is up at `https://<your-server-host>/health`.

## Protocol

JSON over one WebSocket; types in `src/net/protocol.ts`.

| Client → server | |
|---|---|
| `create` / `join` | player id, name, capybara preset, steering-assist preference, protocol version |
| `ready`, `look`, `settings` (host), `start` (host), `lobby` (host) | lobby actions |
| `input` | sequence number, steer, throttle, brake, drift |
| `leave`, `ping` | |

| Server → client | |
|---|---|
| `room` | code, state, players (name, preset, ready, connected, host), settings |
| `start` | seed, entrants, laps, difficulty, current race clock |
| `snap` | race clock, last input acknowledged, every kart's packed state, events |
| `results` | final places, times and lap times |
| `error` | `no-room`, `full`, `started`, `version`, `busy`, `bad` |

## Cloud profiles

`server/profiles.ts` adds `POST /api/register`, `/api/login` and `/api/save` to the room server: a racer name plus a 4-digit PIN, no email. PINs are salted and hashed (scrypt); five wrong PINs lock that name and address for five minutes; signing in on a new device signs older devices out.

Storage is chosen at start-up:
- `SUPABASE_URL` + `SUPABASE_SERVICE_KEY` set: the `capykart_profiles` table (create it with `server/supabase.sql`).
- Otherwise a JSON file (`PROFILE_FILE`, default `./data/profiles.json`). Render's free plan wipes this whenever the server sleeps, so the game hides cloud save until `/health` reports `"profiles":"supabase"`.
