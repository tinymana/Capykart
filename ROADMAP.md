# Roadmap

Follows the phases in `MASTER_PROMPT.md`. Each phase stops for the creative director's sign-off.

## Phase 1 — Playable racing prototype ✅
- [x] One capybara model, one kart (The Chillmobile), one tropical track (Coconut Coast)
- [x] Third-person chase camera
- [x] Arcade driving: speed-sensitive steering, hop-drift, countersteer, three-stage mini-turbos
- [x] Jump ramp, airborne tricks, landing boosts, slipstream, sand slowdown, barriers, recovery
- [x] Checkpoints and lap counting, places, race results
- [x] Four CPU opponents with five difficulty levels
- [x] Desktop (keyboard, controller) and mobile (multi-touch) controls
- [x] Title screen and main menu from the CD's concept, over a live CPU race

## Phase 2 — Multiplayer ✅ (hosted on Render; real-device testing pending)
- [x] Private rooms for up to eight players with 4-letter room codes
- [x] Node.js + WebSocket server running the shared race code, server-authoritative
- [x] Client prediction with reconciliation, remote interpolation
- [x] Lobby: names, capybara presets, ready, host settings (laps, CPU fill, difficulty), synchronized countdown
- [x] CPU fill, validated laps and results, reconnection with a CPU stand-in, host hand-over
- [ ] Hosted server and cross-device testing on real phones (needs the CD)

## Phase 3 — Customization ✅ (you are here)
- [x] Capybara creator with modular cosmetics and personalities
- [x] Kart garage: ten karts, balanced, with parts
- [x] Profiles on the device, Capy Coins, shop, licenses, achievements
- [x] Cloud profiles with name + PIN (server side done)
- [ ] Switch cloud profiles on: permanent storage (Supabase) for the room server

## Phase 4 — Arcade features (power-ups pulled forward)
- [x] Power-ups (all 12) and floating item boxes
- [x] Chill Mode
- [x] Grand Prix (4 races per cup) and 20 courses in 5 cups
- [x] World records per course (fastest lap and 3-lap race)
- [ ] Time trials with ghosts
- [ ] Final art pass for the scenery of the 19 new courses (currently placeholder)

## Phase 5 — Commercial polish
- Final models and animation, lighting, music, celebrations, performance tuning, accessibility, device testing
