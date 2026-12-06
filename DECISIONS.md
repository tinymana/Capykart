# Decisions

| # | Date | Decision | Why |
|---|---|---|---|
| 1 | 2026-12-05 | Logo, tagline ("Zero stress. Maximum chaos.") and main-menu layout follow the CD's supplied art | Approved branding |
| 2 | 2026-12-05 | The main menu keeps the CD's concept buttons (Start Race, Customize, Multiplayer). The master prompt's longer menu list (Quick Race, Grand Prix, My Capybara, Garage, Shop, Track Records) arrives as those features do | Don't show menu items that do nothing; concept art is the approved layout |
| 3 | 2026-12-05 | The title screen's background is now the real 3D track with CPUs racing (replacing the 2D canvas attract animation) | Master prompt §4; one world for menu and racing |
| 4 | 2026-12-05 | Simulation (`src/game/`) has no Three.js rendering or DOM; it steps at a fixed 120 Hz | Same code can run on the Phase 2 server; deterministic tests |
| 5 | 2026-12-05 | Collision is track-relative (fence line and bridge railings), not mesh physics | Forgiving, cheap on phones, no falling-off-the-world bugs |
| 6 | 2026-12-05 | Coconut Coast is about 1 km per lap (~32–40 s at race pace) | Short enough to learn, long enough for three distinct sections |
| 7 | 2026-12-05 | Lap counting needs every checkpoint in order, and any jump of more than 30 m in one step earns no distance | Cheat- and bug-proof progression, reusable for server validation |
| 8 | 2026-12-05 | Drift spark colours are blue, orange, pink | Readable tiers; avoids copying another series' exact scheme |
| 9 | 2026-12-05 | The player starts at the back of the grid | Gives a field to race through in a 5-kart race |
| 10 | 2026-12-05 | CPU roster for now: Captain Capy, Sir Chillsworth, Coconut Carl, Princess Pebbles, Turbo Tina. "Big Chungus" from the brief is left out | It's an existing meme name tied to a Warner Bros. character; needs an original replacement name (CD to choose) |

## Open questions for the CD
1. Replacement name for the heavy CPU racer ("Big Chungus" in the brief).
2. The menu concept shows "?" item boxes on the track. Before power-ups (Phase 4) we should design an original item-box look, since floating "?" blocks are strongly associated with another series.
3. Default CPU difficulty: Normal (current) or Easy for younger players?
