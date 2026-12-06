# Roadmap

Follows the phases in `MASTER_PROMPT.md`. Each phase stops for the creative director's sign-off.

## Phase 1 — Playable racing prototype ✅ (you are here)
- [x] One capybara model, one kart (The Chillmobile), one tropical track (Coconut Coast)
- [x] Third-person chase camera
- [x] Arcade driving: speed-sensitive steering, hop-drift, countersteer, three-stage mini-turbos
- [x] Jump ramp, airborne tricks, landing boosts, slipstream, sand slowdown, barriers, recovery
- [x] Checkpoints and lap counting, places, race results
- [x] Four CPU opponents with five difficulty levels
- [x] Desktop (keyboard, controller) and mobile (multi-touch) controls
- [x] Title screen and main menu from the CD's concept, over a live CPU race

## Phase 2 — Multiplayer (next)
- Private rooms for up to eight players with short room codes
- Node.js + WebSocket server, server-authoritative race state built on `src/game/` (already renderer-free)
- Client prediction and interpolation, CPU fill, reconnection, cross-device testing

## Phase 3 — Customization
- Capybara creator with modular cosmetics, kart garage, persistent profiles with PIN, Capy Coins, unlocks

## Phase 4 — Arcade features
- Power-ups, Chill Mode, Grand Prix, more tracks, time trials

## Phase 5 — Commercial polish
- Final models and animation, lighting, music, celebrations, performance tuning, accessibility, device testing
