# Changelog

## 0.19.3 — Backward throws and visible glasses (7 Dec 2026)
- Hold back while using an orange, coconut or bamboo to throw it behind you (brake on touch and keyboard, stick or d-pad down on a controller, which doesn't brake). A new `back` input goes to the server as `bk`. CPUs throw backwards when someone is right behind and nobody's ahead. The practice lap and a one-off in-race tip explain it.
- Glasses were placed inside the snout (x 0.42 is inside the muzzle box), so most styles were invisible. All ten are rebuilt over the eyes on the sides of the head, with a bridge over the snout and arms back to the ears.

## 0.19.2 — Tilt steering fix (6 Dec 2026)
- Tilt steering read the raw sensor angle (beta in landscape, gamma in portrait). Near vertical the sensor's angles flip by 180°, so holding the phone upright like a wheel, or tipped slightly forward, made the kart lurch to full lock or steer backwards. It now measures how far gravity leans across the screen, which works in every holding position and screen rotation.
- Smoothing moved to once per frame (it was per sensor event, so it could stop short on phones that only report changes); full lock at 22° (was 23°), dead zone 2.5° (was 3°); a race starting while the phone is held at a strange angle centres on level instead.

## 0.19.1 — Website refresh (6 Dec 2026)
- capykart.com: new feature sections for Balloon Battle online, weather and night, daily challenges and the practice lap, and replays / photo mode / BRAG certificates, with fresh screenshots; a Friends gallery with every unlockable character and how to get them; updated meta description, hero text, stats, garage text and privacy note; announcer, cup music and emotes mentioned.
- Fixed: Puddles the Duck had no signature look, so the unlock card (and website art) showed a capybara.

## 0.19.0 — Balloon Battle online (6 Dec 2026)
- Hosts can switch a room to **🎈 Balloon Battle** and pick one of the four arenas. Everyone's balloons, pops and knock-outs are synced by the server; CPUs fill the empty seats as usual. Daily challenges such as "Win a Balloon Battle" count online too.
- Protocol 9: refresh both devices before playing online.
- Removed a stale course name from the lobby's room-code hint.

## 0.18.0 — The capybara's friends (6 Dec 2026)
- Seven unlockable characters: Ollie the Otter, Maple the Red Panda, Lottie the Axolotl, Kobi the Koala, Ribbit the Frog, Pip the Penguin and Puddles the Duck. They wear every hat, outfit and kart.
- Each cup's friend races against you in that Grand Prix; win the cup (at any speed) to unlock them. Pip races in Mirror Grand Prix and unlocks with a Mirror trophy win; Puddles unlocks after 15 daily challenges. Or buy any friend for 6,000 Capy Coins.
- A "New friend unlocked!" card with a TRY THEM ON button, and a Character row at the top of Customize (locked friends show how to get them).

## 0.17.0 — Daily challenges and the practice lap (6 Dec 2026)
- **Daily challenges:** three new ones every day (easy, medium, hard: 60, 100 and 160 Capy Coins, plus 120 for doing all three). Everyone gets the same three. Tap DAILY on the main menu to see them; they count in any mode.
- **Practice lap:** a friendly coach teaches driving, steering, drifting, mini-turbos and items on a gentle two-lap race at Coconut Coast, moving on as you do each thing. New players are offered it on their first race; anyone can take it from 🎓 Practice lap on the main menu. 150 Capy Coins the first time you finish.

## 0.16.1 — Shop rebalance (6 Dec 2026)
- Everything in the shop costs twice as much (hats, outfits, skins, karts, underglow), and races pay about two thirds of what they did: a win is 65 coins plus bonuses, a Grand Prix trophy 200 / 130 / 70. Filling the whole wardrobe now takes roughly three times as long.
- Achievements pay the same as before, and coins you've already saved and items you own are untouched.

## 0.16.0 — Replays, photo mode and BRAG certificates (6 Dec 2026)
- **Replays:** ▶ REPLAY on the results screen plays the race back from just before GO, with a TV director cutting between chase, trackside (zooming like a real camera operator), helicopter and head-on shots. Pause, restart, ½×/1×/2×, pick a camera, or follow any racer. Works after online races too.
- **Photo mode:** 📸 from the pause menu or a replay. Drag to orbit, pinch or scroll to zoom, switch racers, and snap a picture (with a CAPY KART mark) to share or save.
- **BRAG:** set a world record or a Time Trial personal best, or win a Grand Prix trophy, and a BRAG button makes a certificate with your own capybara, name, course, time, class and date, ready to text, email, AirDrop or save.

## 0.15.0 — Weather and night (6 Dec 2026)
- Every outdoor course now comes in **day, sunset, night and rain**: a low orange sun and long shadows at sunset; a starry sky, moonlight and glowing road edges at night; grey skies, falling rain, shiny wet roads and the sound of rain. Rain falls as snow on Snowy Capy Village. Kitchen Catastrophe and Crystal Caverns are indoors, and the night courses stay at night.
- Pick it in the course picker (Surprise, Day, Sunset, Night, Rain); Surprise rolls a new sky each race. Online hosts get the same choice in the lobby, and the server picks the surprise so everyone sees the same weather.
- Cosmetic only: no change to grip or speed, so records stay fair.
- The course picker is wider on tablets so its tabs don't squash.

## 0.14.0 — The announcer (6 Dec 2026)
- The CD's announcer (78 recorded lines) calls the race: a welcome to each of the 24 courses and arenas, the cup at the start of a Grand Prix, Mirror mode, Battle and Time Trials, the countdown (when there's no welcome line), GO, rocket starts and false starts, taking the lead, the final lap, item hits, pelican rescues, Chill Mode, shortcuts, max coins, the finish by place, records, personal bests, Battle outs and wins, the trophy ceremony, and a hello on the title screen and when friends join a lobby.
- One line at a time by priority; the music ducks under it. Options → Announcer turns it off.

## 0.13.1 — Music for every cup (6 Dec 2026)
- The CD's new soundtrack: a theme for each cup in Grand Prix (Island Speedster, Snowbound Sprint, Neon Night Drive, Carnival Kitchen Chaos, Cup of the Crystal Caves), Sneaky Silly Chase (two versions) for Balloon Battle and Lap Timer for Time Trials. Quick Race and online keep the original three tracks.
- Trophy Ceremony plays for a win and on the podium; Nice Try, Go Again plays when you don't win. Both play once, then the menu song comes back.
- The music speeds up a touch on the final lap.
- The music player now uses two audio "decks" that crossfade and swap files, instead of one element per song, so iPhones only need one tap to unlock all 14 tracks.
- Announcer recording script (`tools/voice/`), ready for the CD.

## 0.13.0 — Emotes, Mirror mode, coins, top 10 (6 Dec 2026)
- **Quick emotes:** tap 😀 (or press 1–4) for a squeak, thumbs up, sleepy or party horn bubble over your kart. Everyone in an online race sees them; CPUs pop the odd cheeky one when they hit you or win.
- **Mirror mode:** a new speed class (150cc speed, every course flipped left-to-right), unlocked by winning any 150cc trophy. Its own records, trophies and ghosts. Works online (host picks Mirror in the lobby).
- **Coins on the track:** six lines of five gold coins per course. Each one you hold adds a little top speed (up to 10); a hit or a pelican rescue drops two. Coins you pick up pay 2 Capy Coins each at the finish. None in Time Trials or Battle.
- **Top 10:** Time Trial → 🏆 TOP 10 shows the ten fastest times on each course, per class.
- Protocol 8 (coins in the kart state and a coin bit mask in snapshots; emote message).

## 0.12.1 — Online start fix (6 Dec 2026)
- **Fixed:** a guest on a slower device could miss the countdown and start mid-race while the host was on the line. Building a new course (and compiling its materials on the first frame) froze the guest for several seconds while the server's countdown ran on. Now the server holds the countdown until every connected player reports the course is loaded (10 s at most), clients compile all materials before reporting, and the lobby preloads the host's chosen course while everyone waits.
- If a player's connection drops mid-race, a CPU still drives their kart until they're back (they rejoin where their kart is).
- Protocol 7.

## 0.12.0 — Hazards, shortcuts, Rescue Pelican (6 Dec 2026)
- **A themed hazard on every course** (two sites per lap): rollers (snowballs, coconuts, barrels, melons, cabbages, beach balls, tumbleweeds) that you can jump over; bursts (lava, steam, geysers, falling pans and boulders, crystal spikes, lightning) with a flashing red warning, always one side clear; and crossings (capybara stampede, tram, bus, disco laser) with zebra stripes and flashing lights. A hit spins you out like an item (shields, the duck and Chill Mode protect you; in Battle it pops a balloon). Hazards run off the race clock, so online they're in sync without extra data.
- **Hidden shortcuts** on 15 of 20 courses: a packed-dirt path across the inside of a big bend, entered through a gap in the fence. Dirt is 82% of road speed (boosts ignore that), saving 30–80 m of road. Found automatically from each layout and tested by driving every one.
- **Rescue Pelican:** respawns (stuck, wrong way, R/Select) are now a pelican lowering your kart back onto the road over 1.4 seconds, then flying off.
- Protocol 6 (the kart's rescue timer and shortcut flag are synced online).

## 0.11.1 — Clearer connection messages (6 Dec 2026)
- **Fixed:** the lobby could say "Waking up the race server" forever. It now says when the server can't be reached after a while, and when the server refuses this web address (with the setting to change).
- The server forgives spaces, quotes, capitals and trailing slashes in `ALLOWED_ORIGINS`, and logs any address it refuses.

## 0.11.0 — Capy Balloon Battle (6 Dec 2026)
- **Balloon Battle** (Start Race → BATTLE): you and five CPU capybaras, three balloons each, in four arenas (Coconut Cove, Snow Globe, Neon Plaza, Crystal Bowl), wide rings round a themed island.
- Any power-up hit pops a balloon; lose all three and you're out. Last capy standing wins, or most balloons (then most pops) after 2:30. Results show balloons left and pops.
- 24 item boxes per arena; mid-pack odds, comeback odds on your last balloon; the Pelican chases the nearest rival; CPUs use items sooner.
- Balloons ride on strings behind every kart, trail in the wind and pop with a burst; HUD shows your balloons, the countdown and how many are left. Wins pay coins like a race.
- Solo for now; online battles are next.

## 0.10.1 — Menu logo fix (6 Dec 2026)
- **Fixed:** on shorter tablet screens (e.g. iPad in Chrome) the menu logo was squeezed to a sliver behind the tagline. The logo now keeps its size and the buttons shrink to fit.

## 0.10.0 — Website (6 Dec 2026)
- **capykart.com:** a public website with features, every course, the garage, the roadmap and player-facing dev notes (`site/`). The game moved to `/play/`.
- The room server accepts players from capykart.com.

## 0.9.0 — The big shop update (6 Dec 2026)
- **77 new things to buy with Capy Coins:**
  - **22 new hats:** a yuzu on your head, a duckling buddy, party hat, propeller beanie (it spins faster the quicker you go), chef hat, wizard hat, pirate hat, bunny ears, frog hat, traffic cone, pom-pom beanie, glowing halo, unicorn horn, antlers, mushroom cap, graduation cap, Santa hat, space helmet, bucket hat, bird nest (with bird), banana peel, slice of toast and a fish.
  - **7 new glasses:** monocle, big round glasses, star glasses, 3D glasses, pixel shades, eye patch and a glowing cyber visor.
  - **Face (new):** mustache, curly mustache, wizard beard, clown nose, rosy cheeks, bubble gum, silly tongue and cat whiskers.
  - **5 new neck items:** flower lei, gold medal, bandana, pearls and a jingling bell collar.
  - **On your back (new):** backpack, angel / bat / butterfly wings (they flap), jetpack (with flames), turtle shell, guitar, a balloon that trails in the wind, surfboard and a teddy bear.
  - **Capybara skins (new):** jungle, desert and snow camo, tiger, zebra, leopard, candy stripe, pixel, rainbow, lava, galaxy and solid gold.
  - **Kart wraps (new):** the same camo and animal prints plus carbon fibre, lava, galaxy and rainbow, over any paint colour.
- Customize has a new **EXTRAS** tab (face, neck, back, headphones); hats and glasses are on **HATS**; skins are on **CAPYBARA**; wraps are on **PARTS**.

## 0.8.0 — Time Trials with ghosts (6 Dec 2026)
- **Time Trials:** Start Race → Time Trial tab. Race alone with three Golden Oranges (the item button). Your best run per course and speed class is saved as a ghost and races beside you next time (white); the world record holder's ghost races too (gold).
- Every run is uploaded and ranked; the results show your world rank, new personal bests and new world records. The server checks each uploaded ghost actually drove the course (no skipped laps, no impossible speeds).
- **Scarves and capes blow in the wind:** they hang when parked, stream out behind and ripple at speed, flick sideways in turns, and flutter in a breeze in the garage.
- **Family-friendly names:** rude racer names and number plates are swapped for "CapyRacer" / "CAPY" (catches spaced-out and number-for-letter spellings).

## 0.7.0 — Trophy ceremony, speed classes, boost pads (6 Dec 2026)
- **Speed classes:** 50cc, 100cc and 150cc for Quick Race and Grand Prix (and online rooms). Everyone's top speed and acceleration change together. Records, best times and trophies are kept per class.
- **Trophy ceremony:** after the fourth Grand Prix race, the top three stand on a gold, silver and bronze podium and celebrate in their own style, with confetti and the crowd.
- **Cups unlock in order:** Tropical is open; winning any trophy in a cup opens the next. (Testing: add `?unlockall` to the address.)
- **Boost pads:** glowing arrow strips on every course: one before each jump, plus a few on the straights.
- **Rocket start:** press the gas just as "1" shows in the countdown for a boost off the line. Floor it far too early and the engine bogs down for a moment. CPUs get rocket starts too, more often on harder settings.

## 0.6.1 — Studio logo (6 Dec 2026)
- The official Tiny Mana Studios logo on the title screen and the main menu.

## 0.6.0 — 20 courses, Grand Prix and world records (6 Dec 2026)
- **20 courses in 5 cups:** Tropical (Coconut Coast, Amazon Mayhem, Banana Bay, Watermelon Falls), Chill (Hot Spring Speedway, Snowy Capy Village, Bamboo Gardens, Lazy River Raceway), Neon (Tokyo Driftwood, Capy City, Disco Speedway, Midnight Market), Chaos (Volcano Vacation, Capy Carnival, Kitchen Catastrophe, Rainbow Rapids) and the new Mana Cup (Crystal Caverns, Desert Drift, Cloud Nine, Capy Castle).
- Each course has its own layout, hills, jumps and bridge, plus its own sky, lighting, ground, road colours, trees and landmarks. Four courses race at night with glowing edge lines. Every course is raced to the finish by CPUs in the test suite.
- **Course select:** cup tabs and course cards with a track outline, the world record and your best lap.
- **Grand Prix:** four races per cup with points (15, 12, 10, 8…), standings after each race, and a trophy plus bonus coins (300 / 200 / 100) for a top-three finish. Trophies show on the cup tabs.
- **World records:** fastest lap and fastest 3-lap race on every course, with the racer's name, kept by the game server. New records get a banner on the results screen. Online races count automatically; solo times are checked against what a kart can physically do.
- **Online:** the host picks the course in the lobby.
- Your best 3-lap race time is now saved per course alongside your best lap.

## 0.5.2 — Chill Mode sounds (6 Dec 2026)
- The CD's Chill Mode chord, a seamless lo-fi ukulele loop that plays for as long as Chill Mode lasts (the race music dips under it), the harp when the meter fills, the lap chime and the Chill Freeze crackle.

## 0.5.1 — The CD's sound effects (6 Dec 2026)
- 57 recorded clips from the CD replace most of the synthesized sounds: menus, coins, countdown, a recorded engine that revs with speed, a recorded tyre squeal while drifting, spark tiers, boosts, tricks, landings, bumps (with the odd capybara squeak), every power-up, slips vs spin-outs, final lap, finish fanfare with a cheering crowd, and all five horns.
- Several takes of the same sound are picked at random, slightly pitch-varied, so repeats don't grate.
- Anything without a recording yet still plays its synthesized version.

## 0.5.0 — Phase 3: customization (6 Dec 2026)
- **Capybara creator** with a spinning turntable preview: appearance, face, hats and accessories, outfits and personality (all from the brief). Built from modular slots, so new cosmetics never touch the base model.
- **Personalities** change idle animations and finish-line celebrations (lean back, nap, chin-up, hops, donuts, a bow, flips); never performance.
- **Kart garage:** all ten karts from the brief with their own looks, on an equal 21-point stat budget (the Chillmobile keeps Phase 1's handling exactly). Parts: paint, trim, livery, wheels, spoilers, exhausts, underglow, boost trails, horns and number plates.
- **Capy Coins, shop, licenses and achievements:** race rewards on the results screen, prices on locked items with a buy button in Customize, seven license tiers (the Golden Capy needs Gold), twelve achievements, and a profile panel with stats.
- **CPU rivals** now wear signature looks and drive different karts (Sir Chillsworth's Big Chill, Big Boy's Capy Camper, Sleepy Steve's hot tub…).
- **Online:** your custom racer is sent to the room (validated by the server); the lobby shows your kart and personality with a Customize button.
- **Cloud profiles (ready, switched off):** racer name + 4-digit PIN accounts on the room server (hashed PINs, lockout after five wrong tries). Waiting on permanent storage; see `MULTIPLAYER.md`.

## 0.4.2 — Music (5 Dec 2026)
- The CD's intro song plays on the title and menus; the three race tracks take turns, one per race, fading in at the start line.
- Music sits back while paused, during Chill Mode (so its melody comes through) and on the results screen; it pauses when the game goes to the background.
- Options: Music and Sound effects can be switched off separately.

## 0.4.1 — Online switched on (5 Dec 2026)
- The live game now connects to the studio's room server at `capykart-server.onrender.com`. Multiplayer rooms work from any device.

## 0.4.0 — Power-ups and Chill Mode (5 Dec 2026)
- **Item boxes:** floating, spinning Mana Crystals (an original design) in four rows around Coconut Coast; they pop back three seconds after you take one.
- **All 12 power-ups from the brief:** Orange Bomb (rolls ahead and bursts), Coconut Cannon (bounces fence to fence), Watermelon Slick, Emotional Support Duck (takes one hit), Hot Spring Shield, Golden Orange (huge boost), Pelican Patrol (swoops on the racer ahead), Capy Stampede (charge with the herd, clearing hazards and bumping karts), Banana Bunch (×3), Sleepy Cloud (everyone ahead gets drowsy), Bamboo Barrage (×3), Chill Freeze (slows racers near you). Hits spin a kart out; nobody gets hurt.
- **Fair odds:** items are weighted by position, so the leader gets drops and shields and the back of the pack gets the comeback items.
- **Chill Mode:** a Chill meter fills from drifts, boosts, tricks, slipstreaming and dodging hazards (walls and hits drain it). Full meter: 5 seconds faster, grippier and immune to items, with a gold aura, rosy cheeks, a contented smile and its own music.
- **CPU racers use items** with some sense: attack when someone's in front, drop when chased, shield when something's incoming, boost on straights, and trigger Chill Mode.
- **HUD and controls:** item slot with a spinning roulette and uses left, Chill meter; touch ITEM and CHILL buttons; E/Q on keyboard; LB/X and Y on controllers (recover moved to Select). New sounds for every item.
- **Online:** items, hazards, shields and Chill Mode are run by the server and synced; hosts can switch items off in the lobby. Quick Race has an Items option too.

## 0.3.1 — Touch fixes (5 Dec 2026)
- **Fixed:** during a race on touch screens, no button could be tapped (pause menu, results). A CSS class meant for the on-screen controls was also applied to the whole page and switched off its taps.
- **Main menu centred** and sized to fit, so the logo is never cut off and nothing overlaps the Back/Options hints (seen on iPad in Chrome).

## 0.3.0 — Mobile first (5 Dec 2026)
- **Lighter scene for phones:** static scenery and kart parts are merged by material and plain colours baked into vertices: about 70 draw calls in a race instead of about 300, and 87k triangles instead of 150k (cheaper palm trunks).
- **Auto graphics** (new default): resolution adapts to hold the frame rate; shadows only on desktop. High and Battery saver remain.
- **Touch steering choices:** Buttons, Drag wheel or Tilt (with the iOS motion permission prompt), plus bigger thumb targets and the speedometer kept between the thumbs.
- **App feel:** Add to Home Screen manifest and icons (opens full screen and sideways), full screen and landscape lock where the browser allows, screen kept awake during races, no long-press pop-ups, vibration feedback where supported.
- **Phone layouts:** the menu uses the concept's right-hand column on phones held sideways and fits down to 568×320; Multiplayer, lobby and Options go two columns so nothing scrolls; held upright, the race camera widens.
- **Fixed:** tapping the title on a phone could also press START RACE in the same tap.

## 0.2.0 — Phase 2 multiplayer (5 Dec 2026)
- **Private online rooms** for up to eight racers: create a room, share the 4-letter code, friends join from any device. No accounts, no chat.
- **Lobby:** racer names, eight capybara presets, ready check, host settings for laps (1/3/5), CPU fill and CPU difficulty. Empty seats fill with CPUs.
- **Server-authoritative racing:** a Node.js room server runs the race; your own kart is predicted for instant response and corrected smoothly; other karts are interpolated.
- **Reconnection:** dropped or reloaded players rejoin automatically and get their kart back (a CPU drives it meanwhile). The host role passes on if the host leaves.
- **Results** come from the server; the host takes everyone back to the lobby for another race.
- **New CPU racers:** Sleepy Steve and Big Boy (heavy: he shoves).
- **Hosting:** `render.yaml` and `Dockerfile` for the room server; the Pages build reads `CAPYKART_SERVER_URL`.
- Fixed: panels no longer scroll their heading out of view when a button takes focus.

## 0.1.0 — Phase 1 racing prototype (5 Dec 2026)
- **Playable race:** you against four CPU capybaras, three laps of Coconut Coast, with countdown, places, lap times, minimap and results.
- **Handling:** speed-sensitive steering, hop into a power slide, countersteer, blue/orange/pink mini-turbos, a jump ramp with tricks and landing boosts, slipstreaming, sand slowdown, fences, kart-to-kart bumps, automatic recovery.
- **Coconut Coast:** beach straight with huts on stilts, palm-lined bends, a climb to a wooden bridge over a waterfall lagoon (with bathing capybaras), a giant stone capybara, a smoking volcano on the horizon, and the CD's logo on the start arch.
- **CPU racers:** Captain Capy, Sir Chillsworth, Coconut Carl and Princess Pebbles (Turbo Tina joins the attract race). Difficulty from Family to Championship; no rubber-banding.
- **Controls:** keyboard, controllers, and multi-touch buttons with auto-accelerate; options for steering assist, auto recovery, graphics and sound.
- **Title and menu:** the CD's logo, tagline and concept menu, now over a live 3D race instead of the earlier 2D attract animation.
- **Sound:** synthesized engine, drift squeal and effects (including a capybara squeak when bumped).
- **Deploy:** GitHub Pages workflow.
