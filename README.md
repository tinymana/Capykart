# CAPY KART

*Zero stress. Maximum chaos.* — Tiny Mana Studios' browser-based 3D kart racer where every racer is a very relaxed capybara.

**Status: Phase 1, playable racing prototype.** One track (Coconut Coast), one kart (The Chillmobile), you against four CPU capybaras over three laps. The full brief is in [`MASTER_PROMPT.md`](MASTER_PROMPT.md).

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev        # open the URL it prints; add --host to test on a phone on the same Wi-Fi
```

Other commands:

```bash
npm test           # racing-core tests, including a full simulated 5-kart race
npm run build      # type-check and build the static site into dist/
npm run preview    # serve dist/ locally
```

The build is a static site with relative paths. Pushing to `main` builds and deploys it through `.github/workflows/pages.yml` (repo Settings → Pages → Source: **GitHub Actions**).

## Controls

| | Keyboard | Controller | Touch |
|---|---|---|---|
| Steer | ← → or A D | Left stick / D-pad | ◀ ▶ buttons (slide between them) |
| Accelerate | ↑ or W | A or RT | Automatic (or GAS with auto-accelerate off) |
| Brake / reverse | ↓ or S | B or LT | BRAKE |
| Hop, drift, trick | Space or Shift | RB, LB or X | DRIFT |
| Recover | R | Y | Automatic |
| Pause | Esc or P | Start | ⏸ |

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
src/render/    Three.js presentation (world, procedural capybara karts, chase/attract cameras, particles)
src/ui/        Title, menu, HUD, options, styles
src/input/     Keyboard, multi-touch and gamepad
src/audio/     Synthesized engine and sound effects with a named registry
tests/         Vitest
```

Gameplay never reads from the renderer: the race steps at a fixed 120 Hz and the scene is posed from its state each frame.

## What was tested

- `npm test`: 10 tests covering the track spline, acceleration and top speed, hop-drift through all three tiers into a boost, ramp airtime and trick boost, sand and barriers, a full 3-lap CPU race (all finish, sensible lap times, few recoveries), a centre-line driver beating Family CPUs, and checkpoint/teleport protection.
- Headless Chrome with software WebGL at 1280×720: title, menu, countdown and two and a half laps driven through the real keyboard input by a scripted driver (took the lead), no console errors.
- Phone sizes (844×390 landscape and 390×844 portrait, touch emulation): title, menu, touch controls, finish and results screens.

Not tested yet: a real iPhone, iPad or GPU (the headless browser renders in software, so frame rate there means nothing), Bluetooth controllers on real hardware, and Safari.

## Known limitations

- All models and scenery are procedural placeholders (see `ASSETS.md`). The capybaras read best from the side; from directly behind they are mostly hat and back of head.
- Collisions with scenery are track-based: karts are held in by the fence line, but palm trees, arch posts and huts are not solid.
- Only one camera (chase). No rear view, no replays.
- No music yet; sound effects are synthesized placeholders.
- Results for CPUs still racing when the grace period ends are estimated from their pace (shown with ~).
- Coins, Customize and Multiplayer are visible on the menu but arrive in Phases 2 and 3.

See [`ROADMAP.md`](ROADMAP.md), [`CHANGELOG.md`](CHANGELOG.md) and [`DECISIONS.md`](DECISIONS.md).

© 2026 Tiny Mana Studios
