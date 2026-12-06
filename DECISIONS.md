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
| 10 | 2026-12-05 | CPU roster: Captain Capy, Sir Chillsworth, Coconut Carl, Princess Pebbles, Turbo Tina, Sleepy Steve and **Big Boy** (the heavy one, CD's name, replacing "Big Chungus" from the brief) | "Big Chungus" is an existing meme name tied to a Warner Bros. character |
| 11 | 2026-12-05 | Item boxes will float above the track, with an original design (not "?" blocks) | CD decision; to be designed with Phase 4 power-ups |
| 12 | 2026-12-05 | Multiplayer is server-authoritative: a Node.js room server runs `src/game/` at 120 Hz, sends 20 Hz snapshots; clients predict their own kart and interpolate others | Master prompt §13; cheat-resistant results; same code everywhere |
| 13 | 2026-12-05 | Online players pick one of eight capybara presets by number; the server never accepts free-form looks | Phase 3 brings the creator; keeps the protocol safe |
| 14 | 2026-12-05 | A dropped player's kart is driven by a CPU until they reconnect | Fair for everyone else; the race never stalls |
| 15 | 2026-12-05 | Guests must be ready before the host can start; the host doesn't need to ready up | Prevents starting while someone is still choosing |
| 16 | 2026-12-05 | The room server is hostable anywhere (Render Blueprint and Dockerfile included); the game stays on GitHub Pages | Static front end, one small always-on backend |
| 17 | 2026-12-05 | **Mobile first**: phones are the primary target (touch, performance, layouts), desktop supported | CD direction |
| 18 | 2026-12-05 | Races stay landscape on phones; held upright the game still plays with a wider camera and a hint to turn sideways | Master prompt asks for landscape; nobody gets stuck |
| 19 | 2026-12-05 | Draw-call budget for phones: under ~100 per frame. Static art is merged by material at load; plain colours are baked into vertex colours | Phones are draw-call bound; procedural art is many small parts |
| 20 | 2026-12-05 | Touch steering defaults to Buttons; Drag wheel and Tilt are options | Buttons are the most predictable first experience; tilt needs a permission prompt on iOS |
| 21 | 2026-12-05 | Main menu is centred on every screen (was the concept's right-hand column) | CD feedback: the menu looked off-centre on iPad |
| 22 | 2026-12-05 | Power-ups and Chill Mode built before customization (Phase 4 item work pulled ahead of Phase 3) | CD choice |
| 23 | 2026-12-05 | Item boxes are floating, spinning purple **Mana Crystals** with a glowing core | Original design (CD: floating, not "?" blocks); nods to Tiny Mana Studios |
| 24 | 2026-12-05 | Projectiles travel along the track (they follow the road), the Coconut bounces between the fences, the Pelican homes on the racer one place ahead | Readable, fair, cheap to sync |
| 25 | 2026-12-05 | Hits cause a 1.1 s spin-out and drain a quarter of the Chill meter; Chill Mode, the Hot Spring Shield and the Stampede block everything; the duck blocks one hit | Short penalties keep it "zero stress" |
| 26 | 2026-12-06 | CD-supplied music only for music; the Mario Kart Wii sound-effects recording is not used (copyrighted Nintendo audio, uploaded twice, the second time renamed) | Brief requires original or licensed audio |
| 27 | 2026-12-06 | Every kart has the same 21-point rating budget; ratings map to physics so a 3 everywhere is the Phase 1 Chillmobile | "Rare karts should not automatically outperform starter karts" |
| 28 | 2026-12-06 | Appearance, personality and the default outfit are free; hats, accessories, outfits, karts and parts cost Capy Coins; nothing can be bought with real money | No pay-to-win, no loot boxes |
| 29 | 2026-12-06 | Online, a player's look is sent as data and validated against the option lists and palettes; ownership is not checked online yet | Cosmetic only; checked once profiles live on the server |
| 30 | 2026-12-06 | Cloud profiles use racer name + 4-digit PIN (scrypt-hashed, 5-try lockout). Signing in on a new device signs the old one out. Coins are still counted on the device | Family-friendly accounts without email (brief §5, §13) |
| 31 | 2026-12-06 | Cloud save stays hidden until the server has permanent storage: Render's free disk is wiped whenever the server sleeps | Prevents lost progress |

## Open questions for the CD
1. Default CPU difficulty: Normal (current) or Easy for younger players?
2. Where cloud profiles should live: a table in an existing Supabase project (no extra cost) or a new Capy Kart project.
