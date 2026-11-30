---
name: voice-convert
description: Convert a recording of the user's voice into another voice, locally and for free, with Chatterbox VC (speech to speech) through npm run voice-convert. The words, timing and phrasing come from the recording, the timbre from a reference clip in voices/ (collin_ro by default, set in config.yaml voice.convert.voice, or --voice for one run). Use when the user asks to convert their voice, change a voice, voice-to-voice, speech-to-speech, "make my recording sound like Collin", or to turn their own read of a script into the channel voice.
---

# Voice conversion (Chatterbox VC)

`npm run voice-convert` re-speaks a recording in another voice on the local GPU. It uses Resemble AI's **Chatterbox VC** (MIT), already installed in `.venv-tts` with the Chatterbox TTS engine (`npm run setup:voice`), so it needs no new download and costs nothing.

- **Kept from the recording:** the words, the timing, the pauses and most of the phrasing.
- **Taken from the target:** the voice itself.
- **Only partly kept:** emotion and pitch movement. The model rebuilds the pitch in the target voice, so a whisper, a shout or strong emphasis comes through flatter than it was read. For a take where the exact emotion matters, ElevenLabs Voice Changer keeps more. It isn't wired into the kit; it would be a paid call and needs the Speech to Speech permission on the key.
- **Watermark:** Chatterbox adds Resemble's inaudible Perth watermark to everything it makes.

## Command

```
npm run voice-convert -- <input audio> [--voice <name|path>] [--from <s>] [--to <s>] [--chunk <s>]
                         [--out <file>] [--slug <slug> [--force]]
```

- **`--voice`:** the target, either a name in `voices/` (`collin_excited` means `voices/collin_excited.wav`) or a path to a clip. The default is `config.yaml` `voice.convert.voice`, which is `collin_ro`. To change the default for good, edit that key. For one run, pass `--voice`.
- **`--from` / `--to`:** convert only that window of the input, in seconds.
- **`--chunk`:** long recordings are cut at their quietest moment near every N seconds (default 20, range 5 to 30), converted piece by piece and joined. If a seam sounds wrong, try another value.
- **`--out`:** where to write (`.wav` or `.mp3`). The default is `work/voice-convert/<input>-<voice>.wav`, beside a 16 kHz copy of the source.
- **`--slug`:** write the result as that episode's `public/episodes/<slug>/voiceover.mp3`, with working files in `episodes/<slug>/work/voice-convert/`. An existing voiceover is kept as `voiceover.before-convert.mp3`, and replacing it needs `--force`.
- **Loudness:** the output is matched to the input's loudness, because the raw model output comes out about 10 dB quiet.
- **Run it from Bash:** PowerShell drops the `--` and npm eats the flags.

## Using it for an episode or Short

The user's own recording counts as the "recorded MP3" of CLAUDE.md rule 6. When `voice.enabled: false`, that's the handoff. Converting it doesn't make it TTS: don't run `npm run voice`.

1. `npm run voice-convert -- <their file> --slug <slug>`, plus `--voice` if they asked for another voice.
2. Make `voiceover.txt` match what the recording says (rule 5: captions show what was said), then `npm run align -- <slug>`.
3. `npm run voice-check -- <slug>` (rule 5). Conversion can soften consonants at a cut, so listen to every HARSH and CHECK item. A bad seam is fixed with another `--chunk`, never by editing the script.
4. **Credits:** the narration is the user's own recording, credited `OWN WORK` as for any recorded voiceover. Log the target voice and the command in `notes.md`.

## Rules

- **Whose voice:** the target must be a voice the user has the rights to, as `voices/README.md` says: their own, or someone who agreed in writing. Never a celebrity, a public figure or a voice taken from a video. The source must be the user's own recording, or one they have the rights to.
- **One GPU job at a time:** the command refuses to start while a render, compose, local voice or lip-sync is running (`--anyway` overrides; don't use it during a render). It uses about 2.2 GB of VRAM.
- Everything stays local. No paid call, no budget entry.

## Measured

On 2026-11-29 a 29 s clip of the user's `ChainOfThought2027.wav` took 6 to 8 s to convert on the RTX 4070 Laptop, with a peak of 2.17 GB of VRAM. The timing of the output matched the source exactly. That test is in `work/voice-convert-test/`; the user's verdict on the emotion was still pending.
