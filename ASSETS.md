# Assets

| Asset | Status | Source |
|---|---|---|
| CAPY KART logo (`public/assets/logo.webp`) | **Final** | CD-supplied |
| Player 1 portrait (`public/assets/avatar.webp`) | **Final** (cut from the menu concept) | CD-supplied |
| Capybara (modular, all cosmetics) | PLACEHOLDER | Procedural, `src/render/capy.ts` |
| Ten karts and parts | PLACEHOLDER | Procedural, `src/render/kartModels.ts` |
| Coconut Coast scenery (palms, huts, cliffs, waterfall, statue, volcano) | PLACEHOLDER | Procedural, `src/render/world.ts` |
| Road, kerb, sand, planks, chevron textures | PLACEHOLDER | Canvas-drawn, `src/render/textures.ts` |
| Sound effects and engine | PLACEHOLDER | Synthesized, `src/audio/sound.ts` (registry ready for a sound pack; 48-sound list sent to the CD for ElevenLabs) |
| Intro song (`public/music/intro.mp3`) | **Final** | CD-supplied, re-encoded to 128 kbps for phones |
| Race music (`public/music/race-1..3.mp3`) | **Final** | CD-supplied, re-encoded to 128 kbps; tracks take turns race by race |

Swapping in Meshy models: the racer model exposes `body`, `wheels`, `steerPivots`, `head` and `flames`, and cosmetics attach to the head group, so a GLB can replace `buildRacer`/`buildCapybara` without touching the simulation.
