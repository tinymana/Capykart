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
| 32 | 2026-12-06 | 20 courses in 5 cups of 4 (the brief's 16 plus a new Mana Cup). Coconut Coast stays hand-placed; the other 19 come from a layout generator (smooth closed loops that never cross, tuned per course) | CD asked for "like 20 different courses"; the generator guarantees every layout is drivable |
| 33 | 2026-12-06 | Course scenery is data (a theme per course: sky, light, ground, road, trees, landmarks); landmarks are PLACEHOLDER procedural art | One world builder for every course; art can be swapped per theme |
| 34 | 2026-12-06 | Grand Prix points 15/12/10/8/6/4/3/2; trophies and 300/200/100 bonus coins for the top three | Familiar arcade structure, generous for kids |
| 35 | 2026-12-06 | World records: one fastest lap and one fastest 3-lap race per course. Online times are trusted (the server ran the race); solo times are sent by the game, so they are only checked for being physically possible and rate-limited | Full replay checking would be needed to stop a determined cheater; not worth it yet |
| 36 | 2026-12-06 | Online racers show their full racer name (no arcade initials) | CD choice |
| 37 | 2026-12-06 | Cloud profiles and world records live in tables in the existing **tiny-mana-jams** Supabase project (no extra cost) | CD choice |
| 38 | 2026-12-06 | Speed classes scale everyone's top speed / acceleration: 50cc ×0.84/×0.88, 100cc ×1, 150cc ×1.14/×1.12. CPU skill stays on its own setting | Keeps the Family difficulty usable at any class |
| 39 | 2026-12-06 | Cups unlock in order by winning any trophy in the previous cup; online hosts can pick any course | Mario Kart-style progression without locking friends out online |
| 40 | 2026-12-06 | Boost pads: a 0.9 s kick at ×1.4 top speed; rocket start window 1.45 s to 0.35 s before GO | Readable, forgiving timing for kids |
| 41 | 2026-12-06 | Time Trials: 3 laps, no item boxes, three Golden Oranges; ghosts at 20 fps (~25 KB a run); one best run per racer name per course and class on the server, in Supabase table `capykart_tt` | Mario Kart-style, small enough for phones and the free database |
| 42 | 2026-12-06 | Uploaded ghosts are checked (frame count matches the time, no jumps faster than a boosted kart, full laps covered from the start line) | Stops easy cheating without replaying the whole race on the server |
| 43 | 2026-12-06 | A word filter swaps rude names and plates for defaults; short words only match as whole words so names like Dickens or Scunthorpe pass | Kids see each other's names online and on boards |
| 44 | 2026-12-06 | Public website at the root (www.capykart.com), game at /play/, like the studio's other game sites; every player-facing update gets an entry at the top of `site/devnotes.json` | CD bought capykart.com and asked for a site like the other games |
| 45 | 2026-12-06 | Balloon Battle arenas are wide rings (track generator, 32–34 m road) so the race physics, walls, items and CPU drivers all carry over; 3 balloons, 2:30 limit, any power-up hit pops one; solo vs 5 CPUs first, online next | Ships quickly and reuses tested systems |
| 46 | 2026-12-06 | Hazards are pure functions of the race clock (no randomness): three kinds (roller, burst, crossing) themed per course, two sites a lap, never on the start straight, jumps, bridges, boost pads or shortcut mouths | Fair, learnable, and free to sync online |
| 47 | 2026-12-06 | Shortcuts: one per course where the layout has a suitable bend (15 of 20), auto-found and driven in tests; dirt at 82% speed so a boost makes them shine | Mario Kart feel without hand-editing 19 layouts |
| 48 | 2026-12-06 | Respawns use a **Rescue Pelican** (CD's choice over a UFO or balloon) that holds the kart for 1.4 s | Readable, funny, and a small cost for leaving the road |
| 49 | 2026-12-06 | Quick emotes are four fixed bubbles (squeak, thumbs up, sleepy, party horn), no typing or chat; one per 1.2 s per player online, relayed by the server | CD: "quick emotes are a must"; kid-safe with no text to filter |
| 50 | 2026-12-06 | Mirror mode is a fourth speed class (150cc speed, course flipped left-to-right), unlocked by any 150cc trophy; records keyed `course@mirror` | Mario Kart-style reward for finishing 150cc |
| 51 | 2026-12-06 | Track coins: 30 per course, each held adds 0.8% top speed (max 10 = +8%), drop 2 when hit or rescued, worth 2 Capy Coins each (max 60) at the finish; none in Time Trials or Battle | A small, readable bonus that also feeds the shop |
| 52 | 2026-12-06 | The announcer talks one line at a time by priority (finish and records beat item hits), skips the 3-2-1 when it opened with a welcome line, rations repeat lines (gotcha, boost pad) with cooldowns and odds, ducks the music while talking, and can be turned off in Options | Fun, not chatty |
| 53 | 2026-12-06 | Weather (day, sunset, night, rain) is cosmetic only, so records and ghosts stay comparable; Surprise (default) is 50% day; indoor courses ignore it, night courses stay at night, rain is snow on snowy courses; online the server rolls it in the lobby so every device preloads the same sky | Variety without changing the racing |
| 54 | 2026-12-06 | Replays record what was on screen at 20 Hz (all karts, projectiles, boxes, coins; solo and online), keep only the last race, and play back with Auto/Chase/TV/Heli cameras; photo mode and BRAG certificates share through the phone's share sheet (download on desktop), with nothing uploaded | No server cost, no accounts, kid-safe sharing the parent controls |
| 55 | 2026-12-06 | Economy rebalance: every shop price ×2 (one `PRICE_SCALE` constant) and race pay cut to about ⅔ (place 65→7, finish 15, clean 15, online 15, track coins max 40, GP trophies 200/130/70); achievements unchanged. The whole shop (58,500) now takes about three times as many races. Existing savings and owned items are kept as they are | CD: "I want it to be a bit of a grind" |
| 56 | 2026-12-06 | Daily challenges: three a day (easy 60, medium 100, hard 160, +120 for all three = 440/day), picked from the local date so everyone gets the same ones, checked at the end of any race mode, stored in the profile (cloud-synced) | A steady reason to come back that suits the slower economy |
| 57 | 2026-12-06 | Practice lap: Coconut Coast, 2 laps, 50cc, 3 Family CPUs, a coach bubble that waits for each skill (go, steer, drift, mini-turbo, item box, use item); offered on the very first START RACE and always under Practice lap on the hub; 150 coins once | Teach by doing, one thing at a time |
| 58 | 2026-12-06 | Unlockable characters are species built on the capybara's low-poly body (otter, red panda, axolotl, koala, frog, penguin, duck), cosmetic only; each cup's friend races as a rival in its Grand Prix and unlocks when you win that cup (any speed); Pip the Penguin races in Mirror Grand Prix; Puddles the Duck unlocks at 15 daily challenges; any friend can also be bought for 6,000 | Mario Kart-style unlocks without stat imbalance; CD likes the low-poly look; Meshy models can replace them later |

## Open questions for the CD
1. Default CPU difficulty: Normal (current) or Easy for younger players?
