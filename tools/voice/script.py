"""CAPY KART announcer: the recording script and the clip manifest.

The CD records every line in one paste (one voice), I split the long file at the silences and
name each clip from MANIFEST order. Two or three takes of busy lines so they don't repeat.
Run: python3 tools/voice/script.py  -> tools/voice/announcer-script.md + manifest.json
"""
import json, os

# (clip name, line). Order is the recording order: never reorder after recording.
LINES = [
    # Title and menus
    ("title_1", "Capy Kart!"),
    ("title_2", "Let's go racing, capybaras!"),
    ("welcome_back", "Welcome back, racer!"),
    # Countdown
    ("count_3", "Three!"),
    ("count_2", "Two!"),
    ("count_1", "One!"),
    ("go_1", "Go!"),
    ("go_2", "Let's go!"),
    ("rocket_1", "Rocket start!"),
    ("rocket_2", "What a launch!"),
    ("too_early", "Whoa, too early!"),
    # Racing
    ("lead_1", "Into the lead!"),
    ("lead_2", "You're in first!"),
    ("final_lap_1", "Final lap!"),
    ("final_lap_2", "Last lap, give it everything!"),
    ("gotcha_1", "Gotcha!"),
    ("gotcha_2", "Direct hit!"),
    ("gotcha_3", "Bullseye!"),
    ("got_hit_1", "Oof, that's gotta sting!"),
    ("got_hit_2", "Shake it off!"),
    ("pelican_1", "Pelican to the rescue!"),
    ("pelican_2", "Hold on tight!"),
    ("chill", "Chill mode. Ahhh."),
    ("shortcut", "Ooh, a shortcut!"),
    ("coins_max", "Max coins!"),
    ("hazard", "Watch out!"),
    ("boost_pad", "Zoom!"),
    # Finishing
    ("finish_1st_1", "You win!"),
    ("finish_1st_2", "Number one capybara!"),
    ("finish_2nd", "Second place, so close!"),
    ("finish_3rd", "Third place, on the podium!"),
    ("finish_other_1", "Nice try! Go again?"),
    ("finish_other_2", "Not bad! You'll get them next time."),
    ("best_lap", "New best lap!"),
    ("world_record", "A new world record!"),
    # Time Trials
    ("tt_start", "Time trial. Beat the ghost!"),
    ("tt_pb", "New personal best!"),
    # Balloon Battle
    ("battle_start", "Balloon battle! Keep your balloons safe!"),
    ("battle_pop", "Pop!"),
    ("battle_out", "You're out!"),
    ("battle_win", "Last capy standing!"),
    ("battle_time", "Time's up!"),
    # Grand Prix
    ("gp_start", "Grand Prix! Four races, one trophy."),
    ("gp_next", "On to the next race!"),
    ("gp_champion", "Champion! The trophy is yours!"),
    ("gp_podium", "Trophy time!"),
    ("mirror", "Mirror mode! Everything's backwards!"),
    # Cups
    ("cup_tropical", "The Tropical Cup!"),
    ("cup_chill", "The Chill Cup!"),
    ("cup_neon", "The Neon Cup!"),
    ("cup_chaos", "The Chaos Cup!"),
    ("cup_mana", "The Mana Cup!"),
    # Online
    ("online_join", "A new racer has joined!"),
    ("online_ready", "Everybody ready? Here we go!"),
]

# Courses and arenas, in the game's order (id with underscores, name).
COURSE_NAMES = [
    ('coconut_coast', 'Coconut Coast'),
    ('amazon_mayhem', 'Amazon Mayhem'),
    ('banana_bay', 'Banana Bay'),
    ('watermelon_falls', 'Watermelon Falls'),
    ('hot_spring_speedway', 'Hot Spring Speedway'),
    ('snowy_capy_village', 'Snowy Capy Village'),
    ('bamboo_gardens', 'Bamboo Gardens'),
    ('lazy_river_raceway', 'Lazy River Raceway'),
    ('tokyo_driftwood', 'Tokyo Driftwood'),
    ('capy_city', 'Capy City'),
    ('disco_speedway', 'Disco Speedway'),
    ('midnight_market', 'Midnight Market'),
    ('volcano_vacation', 'Volcano Vacation'),
    ('capy_carnival', 'Capy Carnival'),
    ('kitchen_catastrophe', 'Kitchen Catastrophe'),
    ('rainbow_rapids', 'Rainbow Rapids'),
    ('crystal_caverns', 'Crystal Caverns'),
    ('desert_drift', 'Desert Drift'),
    ('cloud_nine', 'Cloud Nine'),
    ('capy_castle', 'Capy Castle'),
    ('coconut_cove', 'Coconut Cove'),
    ('snow_globe', 'Snow Globe'),
    ('neon_plaza', 'Neon Plaza'),
    ('crystal_bowl', 'Crystal Bowl'),
]

LINES += [(f"course_{cid}", f"Welcome to {name}!") for cid, name in COURSE_NAMES]

if __name__ == "__main__":
    here = os.path.dirname(__file__)
    assert len({c for c, _ in LINES}) == len(LINES)
    json.dump([{"clip": c, "text": t} for c, t in LINES], open(os.path.join(here, "manifest.json"), "w"), indent=1)
    body = "\n\n".join(t for _, t in LINES)
    md = f"""# CAPY KART: announcer script

{len(LINES)} short lines, about {len(body):,} characters. One voice, one paste, one long file.

## What to do

1. **Pick one voice and keep it** for every line (and for any re-records later).
   Ask for: *a bright, playful arcade announcer for a family kart racing game. Warm, excited
   and a little goofy, like a Saturday-morning cartoon game show host. Big energy on wins and
   "Go!", never shouty or scary.* No music, crowd or echo in the file.
2. **Copy everything inside the box** below and generate it as one file. Keep the blank lines:
   they give the pauses I cut at. If the tool makes you split it, cut at any blank line and send
   the pieces in order.
3. **Don't add, remove or reorder lines.** I count the clips against this list and name each
   one from it, so the order is how I know which is which.
4. **Send me the file(s).** If a line comes out wrong, just tell me which; I can drop or swap
   a single clip without you recording everything again.

## How they're used

The announcer calls the countdown, rocket starts, taking the lead, the final lap, your item
hits, pelican rescues, the finish, records, the start of each Grand Prix, cup, battle and Time
Trial, and welcomes you to each course. Lines with two or three takes rotate so they don't get
repetitive. Every voice line can be turned off in Options.

## The script

```text
{body}
```
"""
    open(os.path.join(here, "announcer-script.md"), "w").write(md)
    print(len(LINES), "lines,", len(body), "characters")
