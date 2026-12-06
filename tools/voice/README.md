# Announcer voice

- `script.py` writes `announcer-script.md` (what the CD records) and `manifest.json` (clip names in recording order).
- The CD generates the script in one voice (ElevenLabs v4, mood tags in brackets) and sends the long file(s).
- Cutting: find the pauses with `ffmpeg -af silencedetect=noise=-38dB:d=0.05`, cut at the middle of every pause of 0.14 s
  or more, and transcribe each piece offline with pocketsphinx (`pip install pocketsphinx`) to check it against the
  script. Lines with a pause inside them ("Nice try! Go again?") come out as two pieces: join those. Then trim each clip's
  silence and encode mono 64 kbps MP3 into `public/voice/<clip>.mp3`.
- The game (`Sound.say`) plays a random take of a line (`go` → `go_1`/`go_2`), one line at a time by priority, and
  ducks the music while it talks. A missing clip just stays quiet.
- Re-recording one line: generate just that line in the same voice and replace its file.
