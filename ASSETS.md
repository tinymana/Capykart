# Assets

| Asset | Status | Source |
|---|---|---|
| CAPY KART logo (`public/assets/logo.webp`) | **Final** | CD-supplied |
| Player 1 portrait (`public/assets/avatar.webp`) | **Final** (cut from the menu concept) | CD-supplied |
| Capybara driver and kart | PLACEHOLDER | Procedural, `src/render/models.ts` |
| Coconut Coast scenery (palms, huts, cliffs, waterfall, statue, volcano) | PLACEHOLDER | Procedural, `src/render/world.ts` |
| Road, kerb, sand, planks, chevron textures | PLACEHOLDER | Canvas-drawn, `src/render/textures.ts` |
| Sound effects and engine | PLACEHOLDER | Synthesized, `src/audio/sound.ts` (registry ready for a sound pack) |
| Music | Missing | Phase 5 |

Swapping in Meshy models: the racer model exposes `body`, `wheels`, `steerPivots`, `head` and `flames`, and cosmetics attach to the head group, so a GLB can replace `buildRacer`/`buildCapybara` without touching the simulation.
