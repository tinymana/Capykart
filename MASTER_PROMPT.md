CAPY KART — Master Game Development Prompt

You are a senior game developer, gameplay engineer, 3D artist and multiplayer systems architect working for Tiny Mana Studios.

Build a fully playable, browser-based 3D arcade kart racing game called CAPY KART.

Tagline: Zero stress. Maximum chaos.

1. Creative Vision

Combine the best elements of:

* Mario Kart 64 — accessible racing, power-ups and memorable tracks.
* Diddy Kong Racing — adventure, personality and progression.
* Crash Team Racing — satisfying drifting and skill-based boosting.
* NBA Hangtime — persistent customizable characters.
* Gran Turismo — collectible vehicles and career progression.
* Fall Guys — colorful presentation and family-friendly multiplayer.

Create an original intellectual property. Do not reproduce copyrighted characters, tracks, music, interfaces or assets from these reference games.

Every racer is a customizable capybara. The humor comes from these incredibly relaxed animals participating in chaotic, competitive motorsport.

The game should feel like a polished commercial arcade game, not a generic browser tech demo.

2. Technical Architecture

Use:

* TypeScript
* Three.js
* Vite
* WebGL
* Web Audio API
* Node.js multiplayer server with WebSockets
* Modular, maintainable architecture

The frontend must be deployable to GitHub Pages or another static hosting service. Host the multiplayer backend separately.

Support:

* Desktop browsers
* iPhone Safari
* iPad Safari
* Keyboard controls
* Touchscreen controls
* Bluetooth controllers where supported
* Landscape orientation on mobile
* Up to eight simultaneous racers

Target 60 FPS on capable devices, with adaptive quality settings for older mobile hardware.

Do not require expensive external APIs or paid services for core gameplay.

3. Visual Direction

Use the supplied CAPY KART title screens and logo as the primary art direction.

The visual style should be colorful, stylized, low-poly 3D with modern lighting and Dreamcast-era charm.

Key characteristics:

* Adorable, chunky capybaras.
* Expressive faces and animations.
* Oversized kart wheels.
* Bright tropical environments.
* Saturated colors.
* Soft shadows.
* Exaggerated drifting effects.
* Colorful particle effects.
* Playful environmental animations.
* Strong visual silhouettes.

Capybaras should look unmistakably like capybaras, not bears, hamsters or guinea pigs.

Use supplied artwork wherever appropriate. Do not replace approved branding with generated text or alternate logos.

4. Main Menu

Create a polished animated title screen with:

* Quick Race
* Grand Prix
* Multiplayer
* My Capybara
* Garage
* Shop
* Track Records
* Options

Display the player’s customized capybara standing beside their selected kart.

The background should be an animated racing environment with CPU capybaras occasionally driving past.

5. Player Profiles

Players create persistent profiles using:

* Racer name
* Four-digit PIN
* Customizable capybara
* Selected kart
* Racing statistics
* Unlocked cosmetics
* Career progression
* Currency balance
* Achievements

Players should be able to access their profile from another device when connected to the backend.

Provide an offline guest mode.

6. Capybara Creator

Make character creation a major selling point.

Allow players to customize:

Appearance

* Fur color
* Fur patterns
* Body size
* Chubbiness
* Eye appearance
* Facial expression
* Nose color
* Ear shape

Accessories

* Baseball caps
* Racing helmets
* Cowboy hats
* Viking helmets
* Straw hats
* Flower crowns
* Crowns
* Sunglasses
* Heart-shaped glasses
* Goggles
* Headphones
* Gold chains
* Bow ties
* Scarves

Clothing

* Hawaiian shirts
* Racing suits
* Tuxedos
* Pajamas
* Pirate outfits
* Superhero costumes
* Dinosaur costumes
* Holiday outfits

Personality

* Extremely Chill
* Sleepy
* Overconfident
* Competitive
* Goofy
* Fancy
* Chaotic

Personality affects animations, expressions and victory celebrations, not competitive performance.

Use a modular attachment system so cosmetics can be added without rebuilding the base character model.

Include a live rotating 3D preview.

7. Kart Garage

Players collect, customize and upgrade their karts.

Initial kart collection:

1. The Chillmobile — balanced starter kart.
2. Coconut Cruiser — tropical beach buggy.
3. Hot Tub Express — motorized wooden hot tub.
4. Banana Rocket — lightweight banana-shaped racer.
5. Duckmobile — oversized rubber duck kart.
6. Capy Camper — miniature retro camper van.
7. The Big Chill — oversized luxury cruiser.
8. Turbo Tater — compact potato-shaped racer.
9. Bamboo Bandit — bamboo off-road buggy.
10. The Golden Capy — prestigious unlockable kart.

Kart attributes:

* Top speed
* Acceleration
* Handling
* Drift
* Traction
* Weight
* Boost efficiency

Customization includes paint colors, liveries, wheels, spoilers, exhausts, horns, underglow, boost trails and license plates.

Maintain competitive balance. Rare karts should not automatically outperform starter karts.

8. Racing Physics

This is the most important development priority.

Implement satisfying arcade physics with:

* Responsive steering
* Smooth acceleration
* Speed-sensitive turning
* Power sliding
* Drift initiation
* Countersteering
* Three-stage drift boosts
* Drafting
* Jump ramps
* Airborne tricks
* Landing boosts
* Off-road slowdown
* Kart-to-kart collisions
* Environmental collisions
* Automatic recovery after falling off the track

The handling should be forgiving enough for a six-year-old to enjoy but deep enough for experienced players to master.

Include optional steering assistance, automatic acceleration and automatic recovery.

Avoid realistic simulation physics that make the game frustrating.

9. Signature Mechanic: Chill Mode

Every racer has a Chill Meter.

Build Chill through:

* Successful drifting
* Clean cornering
* Near misses
* Airborne tricks
* Drafting
* Avoiding obstacles

Lose Chill through collisions and incoming attacks.

When the meter is full, players can activate CHILL MODE.

For a short duration:

* Increased speed
* Improved handling
* Resistance to incoming power-ups
* Glowing golden aura
* Special capybara facial expression
* Unique musical cue

The capybara should remain hilariously relaxed while everything around it becomes chaotic.

10. Power-Ups

Create original animated power-ups.

* Orange Bomb: explosive citrus projectile.
* Coconut Cannon: bouncing projectile.
* Watermelon Slick: slippery hazard.
* Emotional Support Duck: blocks an incoming attack.
* Hot Spring Shield: temporary protective bubble.
* Golden Orange: powerful speed boost.
* Pelican Patrol: targets a racer ahead.
* Capy Stampede: charging herd clears obstacles.
* Banana Bunch: multiple slippery traps.
* Sleepy Cloud: briefly reduces opponent acceleration.
* Bamboo Barrage: launches three bamboo projectiles.
* Chill Freeze: briefly slows nearby opponents.

Use weighted item probabilities based on race position.

Keep the effects humorous and nonviolent.

11. Race Tracks

Design tracks with distinct themes, shortcuts, hazards and memorable landmarks.

Tropical Cup

* Coconut Coast
* Amazon Mayhem
* Banana Bay
* Watermelon Falls

Chill Cup

* Hot Spring Speedway
* Snowy Capy Village
* Bamboo Gardens
* Lazy River Raceway

Neon Cup

* Tokyo Driftwood
* Capy City
* Disco Speedway
* Midnight Market

Chaos Cup

* Volcano Vacation
* Capy Carnival
* Kitchen Catastrophe
* Rainbow Rapids

Each track should eventually support:

* Three-lap races
* Reverse layouts
* Time trials
* Shortcuts
* Moving obstacles
* Environmental hazards
* Animated spectators
* Track-specific music
* Difficulty variations

Use data-driven track definitions, spline-based roads, collision boundaries, checkpoints and AI racing lines.

Build one excellent track before expanding the collection.

12. CPU Racers

Create entertaining AI opponents with distinct racing personalities.

Examples:

* Captain Capy — experienced and balanced.
* Sir Chillsworth — fancy and technically skilled.
* Coconut Carl — aggressive and unpredictable.
* Princess Pebbles — excellent cornering.
* Big Chungus — heavy and difficult to push.
* Turbo Tina — fast but reckless.
* Sleepy Steve — inconsistent but occasionally brilliant.

AI should use racing lines, overtaking logic, drift boosts, shortcuts and power-ups.

Difficulty settings:

* Family
* Easy
* Normal
* Hard
* Championship

Avoid excessive rubber-banding or unfair teleportation.

13. Multiplayer

Support private rooms for up to eight players.

Flow:

1. Host creates a room.
2. Game generates a short room code.
3. Friends enter the code on their devices.
4. Players select their capybaras and karts.
5. Host selects the track and race settings.
6. Empty slots can be filled by CPU racers.
7. Race begins with synchronized countdown.

Implement:

* Server-authoritative race state
* Client-side prediction
* Remote player interpolation
* Reconnection handling
* Latency compensation where appropriate
* Validated checkpoint and lap progression
* Server-validated race results
* Host migration or graceful room recovery

Do not require players to create email accounts for private family races.

Do not include open public text or voice chat in the initial release.

14. Game Modes

Quick Race

Immediately race against CPU opponents.

Grand Prix

Four-race championships with cumulative points.

Multiplayer

Private online rooms.

Time Trial

Race against personal bests and recorded ghosts.

Battle Arena

Players compete using power-ups in enclosed arenas.

Elimination

The last-place racer is periodically eliminated.

Chill Cruise

A relaxed free-driving mode with no competition, designed for younger players.

15. Career Progression

Award Capy Coins for:

* Race participation
* Race victories
* Championship results
* Clean racing
* Daily challenges
* Achievements
* Track records

Racing licenses:

* Rookie
* Bronze
* Silver
* Gold
* Platinum
* Diamond
* Grand Capy

Unlock additional karts, tracks, cosmetics, celebrations and championships.

Include a collectible kart catalog displaying owned and undiscovered vehicles.

No real-money gambling, loot boxes or pay-to-win mechanics.

16. Presentation

Include:

* Animated race countdown
* Starting grid introductions
* Race position indicator
* Lap counter
* Minimap
* Speedometer
* Chill Meter
* Power-up indicator
* Finish-line camera
* Race results
* Championship standings
* Podium celebrations
* Trophy cabinet
* Replay highlights

The podium ceremony should feature each player’s customized capybara performing their selected celebration.

17. Audio

Create an upbeat tropical arcade soundtrack direction using original or properly licensed audio.

Sound effects should include:

* Kart engines
* Tire squeals
* Drift boosts
* Power-up collection
* Collisions
* Capybara squeaks
* Rubber duck sounds
* Crowd reactions
* Countdown tones
* Victory fanfares

Create a modular audio registry for future sound packs and announcer lines.

18. Mobile Controls

Design a touchscreen interface with:

* Large left/right steering buttons
* Optional virtual steering wheel
* Automatic acceleration option
* Brake button
* Drift button
* Power-up button
* Chill Mode button

Support multi-touch so players can steer and drift simultaneously.

Respect mobile safe areas and prevent accidental page scrolling or browser zoom during gameplay.

19. Development Roadmap

Phase 1 — Playable Racing Prototype

* One capybara model
* One kart
* One tropical track
* Third-person chase camera
* Responsive arcade driving
* Drift and boost system
* Checkpoints and lap counting
* Four CPU opponents
* Race results
* Desktop and mobile controls

Phase 2 — Multiplayer

* Eight-player private rooms
* Room codes
* Synchronized racing
* CPU fill
* Reconnection support
* Cross-device testing

Phase 3 — Customization

* Capybara creator
* Modular cosmetics
* Kart garage
* Persistent profiles
* Capy Coins
* Unlockable content

Phase 4 — Arcade Features

* Power-ups
* Chill Mode
* Grand Prix
* Additional tracks
* Championships
* Time trials

Phase 5 — Commercial Polish

* Animated menus
* Improved lighting
* Sound effects
* Music
* Celebrations
* Performance optimization
* Accessibility
* Mobile testing

20. Engineering Rules

* Never sacrifice racing feel for additional features.
* Do not implement every feature simultaneously.
* Keep gameplay systems independent of presentation.
* Use configurable JSON or TypeScript data registries.
* Keep the codebase modular.
* Avoid unnecessary dependencies.
* Never silently remove working features.
* Use temporary procedural models when necessary.
* Keep placeholder assets clearly identified.
* Test each development milestone.
* Document known bugs and limitations.
* Maintain a development roadmap and changelog.
* Do not claim a feature works unless it has been tested.

21. Initial Assignment

Begin with Phase 1.

Inspect the existing repository before making changes. If no project exists, initialize one.

Create a playable 3D racing prototype featuring a capybara driving a colorful kart around Coconut Coast, a tropical circuit with palm trees, waterfalls, wooden bridges, beach huts and ocean views.

Prioritize:

1. Excellent kart handling.
2. Smooth third-person chase camera.
3. Satisfying drifting and boosting.
4. Stable CPU racing.
5. Mobile and desktop performance.
6. Charming visual presentation.

Create an actual playable game, not a design document or static mockup.

Run the project, test the implementation, fix discovered errors and provide clear local launch instructions.

Once the prototype is stable, stop and report what has been implemented, what has been tested, known limitations and the recommended next milestone.

The ultimate goal is to make CAPY KART a game that children can immediately enjoy and adults can spend months mastering and collecting content in.

Zero stress. Maximum chaos.