# Assets

| Asset | Status | Source |
|---|---|---|
| CAPY KART logo (`public/assets/logo.webp`) | **Final** | CD-supplied |
| Player 1 portrait (`public/assets/avatar.webp`) | **Final** (cut from the menu concept) | CD-supplied |
| Capybara (modular, all cosmetics) | PLACEHOLDER | Procedural, `src/render/capy.ts` |
| Ten karts and parts | PLACEHOLDER | Procedural, `src/render/kartModels.ts` |
| Coconut Coast scenery (palms, huts, cliffs, waterfall, statue, volcano) | PLACEHOLDER | Procedural, `src/render/world.ts` |
| Road, kerb, sand, planks, chevron textures | PLACEHOLDER | Canvas-drawn, `src/render/textures.ts` |
| Sound effects (`public/sfx/`) | **Final** for: menus, coins, countdown, engine loop, drift squeal loop, hop, drift sparks (3 tiers), boost, trick, landing, fence and kart bumps, capybara squeaks, item box, roulette, item reveal, throw, drops, spin-out, slip, orange burst, coconut, bamboo, duck, bubble shield, blocked, sleepy yawn, pelican, stampede, Golden Orange, final lap, finish fanfare, crowd, wrong way, horns (beep, toot, quack, squeak, fanfare) | CD-supplied (ElevenLabs), trimmed and re-encoded to mono 96 kbps; engine and drift turned into seamless loops |
| Chill Mode chord, ukulele loop, Chill ready harp, lap chime, Chill Freeze | **Final** | CD-supplied; the ukulele loop is crossfaded to repeat seamlessly |
| Remaining synthesized sounds | PLACEHOLDER | Menu ticks and a few minor cues; `src/audio/sound.ts` falls back automatically |
| Intro song (`public/music/intro.mp3`) | **Final** | CD-supplied, re-encoded to 128 kbps for phones |
| Race music (`public/music/race-1..3.mp3`) | **Final** | CD-supplied, re-encoded to 128 kbps; take turns in Quick Race and online |
| Cup themes (`tropical`, `chill`, `neon`, `chaos`, `mana`.mp3) | **Final** | CD-supplied (Island Speedster, Snowbound Sprint, Neon Night Drive, Carnival Kitchen Chaos, Cup of the Crystal Caves), 128 kbps; Grand Prix |
| Battle and Time Trial music (`battle-1/2`, `timetrial`.mp3) | **Final** | CD-supplied (Sneaky Silly Chase ×2, Lap Timer), 128 kbps |
| Jingles (`trophy`, `results`.mp3) | **Final** | CD-supplied (Trophy Ceremony; Nice Try, Go Again), play once then hand back to the intro song |
| Announcer voice (`public/voice/*.mp3`, 78 clips) | **Final** | CD-supplied ElevenLabs v4 recording (two files), cut by silence and checked with offline speech recognition; mono 64 kbps. See `tools/voice/README.md` |

Swapping in Meshy models: the racer model exposes `body`, `wheels`, `steerPivots`, `head` and `flames`, and cosmetics attach to the head group, so a GLB can replace `buildRacer`/`buildCapybara` without touching the simulation.

## Studio logo
- `public/assets/tinymana.webp`: the official Tiny Mana Studios logo supplied by the CD (6 Dec 2026), with the black background made transparent. Use it everywhere the studio name appears as a logo.
