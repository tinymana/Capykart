# CAPY KART

*Zero stress. Maximum chaos.* — Tiny Mana Studios' browser-based 3D kart racer where every racer is a very relaxed capybara.

**Website:** [www.capykart.com](https://www.capykart.com) (the game is at `/play/`). Player-facing dev notes live in `site/devnotes.json`; add an entry at the top for every update.

**Status: Phase 3 done, plus 20 courses** (on top of online multiplayer, power-ups, music and customization). 20 courses in 5 cups, Quick Race or a 4-race Grand Prix against four CPU capybaras, world records per course, or a private online room for up to eight friends with a 4-letter code (CPUs fill empty seats, the host picks the course). The full brief is in [`MASTER_PROMPT.md`](MASTER_PROMPT.md); how online play works and how to host it is in [`MULTIPLAYER.md`](MULTIPLAYER.md).

## Customize

Tap **CUSTOMIZE** for the capybara creator and kart garage, on a turntable you can spin with a finger:
- **Capybara:** fur colour, pattern, size, chubbiness, ears, nose; eyes and expression; hats (cap, racing helmet, cowboy, viking, straw, flower crown, crown, top hat), glasses, gold chain, bow tie, scarf, headphones; outfits (T-shirt, Hawaiian shirt, racing suit, tuxedo, pajamas, pirate, superhero cape, dinosaur costume, holiday sweater); and a **personality** (Extremely Chill, Sleepy, Overconfident, Competitive, Goofy, Fancy, Chaotic) that changes animations and victory celebrations, never speed.
- **Garage:** ten karts (The Chillmobile, Coconut Cruiser, Hot Tub Express, Banana Rocket, Duckmobile, Capy Camper, The Big Chill, Turbo Tater, Bamboo Bandit, The Golden Capy), each spending the same stat budget differently; paint, trim, livery, wheels, spoiler, exhaust, underglow, boost trail, horn (H to honk) and number plate.
- **Capy Coins** from every race (finishing, position, clean racing, pink mini-turbos, online races, best laps, achievements) buy the extras; racing licenses run Rookie → Bronze → Silver → Gold → Platinum → Diamond → Grand Capy. Tap your player card for stats and 12 achievements.

## iPad first

Most players are kids on an iPad, so that is the main target. Phones come next, and desktop is supported too.

- **Install it like an app:** on iPhone or iPad, open the game in Safari, tap Share → **Add to Home Screen**. It then opens full screen, sideways, with no browser bars. (Android Chrome: menu → Install app.)
- **Steering for thumbs** (Options → Touch steering): **Buttons** (big left/right pads, slide between them), **Drag wheel** (put a thumb down anywhere on the left and drag), or **Tilt** (turn the phone like a wheel; iOS asks permission the first time). Auto-accelerate is on by default on touch devices.
- **Runs smoothly on phones:** the scene is batched to about 70 draw calls (from about 300), and **Auto** graphics lowers the resolution if the frame rate drops, then raises it again when there's headroom. Shadows are desktop-only on Auto.
- **Phone details:** vibration on bumps, boosts and the finish (Android; iPhones don't allow web vibration), the screen stays awake during races, menus are laid out for a phone held sideways (down to a 568×320 iPhone SE), and held upright the camera widens with a hint to turn sideways.

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev        # open the URL it prints (it listens on your network, so phones on the same Wi-Fi can join)
npm run server     # the multiplayer room server on port 8787 (the game finds it automatically on localhost)
```

Other commands:

```bash
npm test           # racing-core tests, including a full simulated 5-kart race
npm run build      # type-check and build the static site into dist/
npm run preview    # serve dist/ locally
npm run build:server && npm start   # production room server
```

The build is a static site with relative paths. Pushing to `main` builds and deploys it through `.github/workflows/pages.yml` (repo Settings → Pages → Source: **GitHub Actions**).

## Controls

| | Keyboard | Controller | Touch |
|---|---|---|---|
| Steer | ← → or A D | Left stick / D-pad | ◀ ▶ buttons (slide between them) |
| Accelerate | ↑ or W | A or RT | Automatic (or GAS with auto-accelerate off) |
| Brake / reverse | ↓ or S | B or LT | BRAKE |
| Hop, drift, trick | Space or Shift | RB, LB or X | DRIFT |
| Recover | R | Select | Automatic |
| Use item | E or X | LB or X | ITEM |
| Chill Mode | Q or C | Y | CHILL (when full) |
| Pause | Esc or P | Start | ⏸ |

**Items:** drive through the floating purple Mana Crystals to spin up a power-up, then press **Item** (E, LB/X, or the round ITEM button). The 12 power-ups are the Orange Bomb, Coconut Cannon, Watermelon Slick, Emotional Support Duck, Hot Spring Shield, Golden Orange, Pelican Patrol, Capy Stampede, Banana Bunch, Sleepy Cloud, Bamboo Barrage and Chill Freeze. Racers further back get the comeback items. **Chill Mode:** drifting, boosting, tricks, slipstreaming and near misses fill the Chill meter; when it's full press **Chill** (Q, Y, or the golden CHILL button) for 5 seconds of extra speed and grip, immune to everything, glowing gold and very, very relaxed.

**Drifting:** hold drift while steering to hop into a power slide. Steer into the corner to charge faster, countersteer to widen the line. Sparks go blue, then orange, then pink; let go for a bigger mini-turbo each time. **Tricks:** tap drift while airborne off the jump for a landing boost. **Slipstream:** tuck in behind another kart for a second to gain a little top speed.

Options (from the main menu) cover auto-accelerate, steering assist, auto recovery, CPU difficulty (Family, Easy, Normal, Hard, Championship), graphics (High or Battery saver) and sound.

## How it's built

TypeScript, Three.js, Vite, Web Audio. No paid services and no external assets beyond the CD's logo and portrait.

```
src/game/      Pure simulation, no rendering (runs in tests and, later, on the server)
  tracks.ts      Data-driven track definitions (control points, bridge spans, ramps, scenery anchors)
  track.ts       Spline road, evenly spaced samples, nearest-point queries, jump-ramp wedges
  kart.ts        Arcade kart physics: speed-sensitive steering, hop-drift, 3-tier mini-turbos,
                 jumps, tricks, landing boosts, sand slowdown, barriers, automatic recovery
  ai.ts          CPU drivers: racing line with lanes, inside-corner bias, drifting, difficulty
  race.ts        Grid, countdown, ordered checkpoints, laps, places, collisions, slipstream, results
  items.ts       Power-up catalogue, place-weighted odds, item box placement, world objects
  powerups.ts    Boxes, roulette, using items, projectiles/hazards, hits and shields, Chill Mode, CPU item sense
src/render/    Three.js presentation (world, procedural capybara karts, chase/attract cameras, particles)
src/ui/        Title, menu, HUD, options, styles
src/net/       Wire protocol, WebSocket client with reconnection, online race (prediction/interpolation)
server/        Room server: lobby, codes, server-authoritative race, reconnection, host hand-over
src/input/     Keyboard, multi-touch and gamepad
src/audio/     Synthesized engine and sound effects with a named registry
tests/         Vitest
```

Gameplay never reads from the renderer: the race steps at a fixed 120 Hz and the scene is posed from its state each frame.

## What was tested

**Phase 2 (multiplayer)**
- `npm test` is now 20 tests. New ones cover: room codes; joining; errors for wrong codes, old clients and a ninth racer; host-only settings; name cleaning; a full 8-kart race run by the server with CPU fill and validated results; a dropped player's kart driven by a CPU then handed back on reconnect; host hand-over; stale and garbage input; empty-room cleanup. There's also a prediction test against the real server over a simulated laggy link (80 ms and 180 ms round trip), which ends with the client's result matching the server's.
- Two headless browsers against a local server (a desktop host and a touch "phone" guest): create a room, join by code, pick a capybara, ready up, host sets laps, start. Both drove with the real controls, the guest reloaded mid-race and rejoined with its kart, both reached the same results, and the host took everyone back to the lobby. No console errors.

**Phase 1**

- `npm test`: 10 tests covering the track spline, acceleration and top speed, hop-drift through all three tiers into a boost, ramp airtime and trick boost, sand and barriers, a full 3-lap CPU race (all finish, sensible lap times, few recoveries), a centre-line driver beating Family CPUs, and checkpoint/teleport protection.
- Headless Chrome with software WebGL at 1280×720: title, menu, countdown and two and a half laps driven through the real keyboard input by a scripted driver (took the lead), no console errors.
- Phone sizes (844×390 landscape and 390×844 portrait, touch emulation): title, menu, touch controls, finish and results screens.

Not tested yet: a real iPhone, iPad or GPU (the headless browser renders in software, so frame rate there means nothing), Bluetooth controllers on real hardware, and Safari.

## Known limitations

- Not yet tried on a real phone: the frame rate, tilt direction and feel, and touch layout need a check on your iPhone and iPad. If tilt steers the wrong way, that's a one-line fix.
- iPhone Safari can't go full screen from a web page; add the game to the Home Screen for the full-screen app experience.

- All models and scenery are procedural placeholders (see `ASSETS.md`). The capybaras read best from the side; from directly behind they are mostly hat and back of head.
- Collisions with scenery are track-based: karts are held in by the fence line, but palm trees, arch posts and huts are not solid.
- Only one camera (chase). No rear view, no replays.
- No music yet; sound effects are synthesized placeholders.
- Results for CPUs still racing when the grace period ends are estimated from their pace (shown with ~).
- Coins and Customize are visible on the menu but arrive in Phase 3. Online players choose from eight capybara presets until then.
- Online races need the room server hosted somewhere (see `MULTIPLAYER.md`). Until `CAPYKART_SERVER_URL` is set, the Multiplayer screen says online races aren't switched on.
- The room server keeps rooms in memory: restarting it ends any race in progress.
- Online multiplayer hasn't been tested on real phones over mobile data yet.

See [`ROADMAP.md`](ROADMAP.md), [`CHANGELOG.md`](CHANGELOG.md) and [`DECISIONS.md`](DECISIONS.md).

© 2026 Tiny Mana Studios
