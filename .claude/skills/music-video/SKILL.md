---
name: music-video
description: Make a Brief Kit music video from the user's own song: lyrics aligned to the audio, a shot plan cut to sung words and beats, licensed footage and creative-mode explainers, subtitles, check, preview and render. Use when the user asks for a music video, a video for their song or track, or hands over a song file (WAV/MP3), with or without its lyrics.
---

# Music video

A music video is an episode with `"format": "music-video"`. The song replaces the voiceover, the lyric sheet replaces the script, and shots replace the news template. You write **data and media only**, as with any episode (CLAUDE.md rule 1). Keep a running log in `episodes/<slug>/notes.md`.

There are three stops where you wait for the user: **the lyrics differences**, **the shot plan**, and **preview approval**. Explainer storyboards wait for approval as usual, unless the user waives that.

## 1. Intake

1. Get the song file and the lyric sheet, if they have one. A Suno export is fine; keep only the lyrics and the `[Section]` tags.
2. Ask, **every time**:
   - **subtitles on or off**
   - the theme (fonts and colors for subtitles, title card and credits; default `threat-brief`)
   - the title card wording (song title, mix name, artist)
   
   The artist defaults to the last music video's (the user's band: Paranormal Threat Reduction Agency, credited `OWN WORK`).
3. Pick a slug, `<YYYY-MM-DD>-<song>`, and scaffold:
   ```
   npm run new -- <slug> --format music-video --song "<path>" [--title "…"] [--subtitle "…"] [--artist "…"] [--theme id]
   ```
   This copies the song to `public/episodes/<slug>/song.<ext>`, credits it `OWN WORK`, and takes the title from the file name ("Artist - Title (Mix).wav"). Set `"subtitles"` in `episode.json` to what the user chose.

## 2. Lyrics

1. Paste the sheet into `episodes/<slug>/lyrics.txt`:
   - one line = one subtitle line
   - a blank line between stanzas
   - `[Tags]` on their own lines (never sung or shown)
   - choruses written out each time they're sung
   - echoes in (parentheses)
   
   Fix obvious spelling for display ("hallowed" → "hollowed", "it's bite" → "its bite") and log each fix in `notes.md`. An empty file gets Whisper's transcription as a draft for the user to correct.
2. Run:
   ```
   npm run lyrics -- <slug>
   ```
   (one-time setup: `npm run setup:lyrics`)
   - Demucs splits the vocals.
   - Whisper (multilingual `medium`) transcribes them and is matched to the sheet.
   - MMS forced alignment places every word, including the ones Whisper missed.
   - librosa finds the beats.
   
   It prints the **song map** (sections, plus instrumentals with their beat ranges) and writes `lyrics-diff.txt`.
3. **Stop.** Show the user the places where the singing differs from the sheet. Whisper also mishears sung words, so tell them which differences look like real departures (a repeated line, an ad-lib, a cut line) and which look like mishearings. Captions show what was sung (CLAUDE.md rule 5): correct `lyrics.txt` to the audio as they decide, re-run `npm run lyrics`, and log it.

A low "heard" rate is normal for heavy or operatic vocals; forced alignment places the rest. What matters is that the preview shows each line on its words. Before showing the diff, list each line's start and duration from `timing.json`: repeated choruses should take about the same time, and no short line should run 5 s or more. A line that's off goes to the user as a timing problem, not a lyric difference.

## 3. Shot plan

Read the lyrics and the song map, then write the plan as a table:

| time | lyric line (or "instrumental, beats N–M") | on screen | source idea |

- **Pacing: a new shot every 3–4 seconds, for the whole song** (the user's standing rule; a 6-minute song is about 100 shots):
  - cut on each lyric line's first word
  - split lines longer than ~4 s on a beat
  - cut every instrumental, including the intro and outro, every ~6 beats (about 3.6 s at 100 BPM)
  
  `check` warns on shots over 5 s. Never show the user a preview with long holds, even as a timing check.
- **Archive and news footage** illustrates the lyric: the literal subject ("Jekyll Island", "income taxes"), or a juxtaposition (a politician laughing against a war clip). Historical subjects are mostly public domain:
  - National Archives
  - Library of Congress
  - Prelinger and Internet Archive PD films
  - DVIDS
  - White House and Congressional video
  - NASA
  
  The same clip can come back at a different in-point.
- **Pick 2–4 lines for illustrated explainers in creative mode** (the **explainer** skill): the abstract ones footage can't show, such as a mechanism, a cycle, or a number. You choose which lines and the medium.
- **Singing shots: close-ups only** (the user's rule, 2026-11-21). A shot where the mouth follows the words (lip-sync, or a Grok lyric blurb) is a **close-up on the face**: head and shoulders or tighter, front or three-quarter, the mouth clear of the mic, a hand or hair. Plan its source that way too: a close-up still or Grok clip, not a wide shot cropped in. Mark each in the plan with its lip-sync model (`config.yaml` `lipsync.default` unless there's a reason).
- **Wider shots don't focus on the singing.** In medium and wide shots of the singer or the band, the mouth is too small to read and mouthing that's off reads as wrong, so these show the performance another way: playing, moving, the stage, the crowd, the scenery. No lip-sync on them, and no "sings the line" in a wide Grok prompt.
- **Stop.** The user approves the plan, then sourcing starts.

## 4. Sourcing

**Stock sites first.** When `config.yaml` has `licensing.stock_media: music-video`, search Pixabay, Pexels and Coverr before anything else for each shot, with `npm run stock` and the **stock-media** skill. That works best for generic and atmospheric shots (weather, cities, crowds, money, machines, abstract motion). Coverr, and Pexels while it issues no API keys, need the user's browser downloads: collect their page URLs in one list for the user. Then fill the rest:

Use the find-media subagents with the prompts in `.claude/skills/new-episode/asset-prompts.md` and the **find-media** skill, driven by the plan, with the usual license gate (CLAUDE.md rule 3) and a `credits.json` entry for every file. Then explainers, and AI stills last; an AI still can be brought to life, or two joined, as a Grok clip (the **grok-imagine** skill, `"note": "AI-GENERATED FOOTAGE"`). On a few strong lines, a Grok clip can show a made-up character singing the line, placed so the mouthing lands on it (that skill's "lyric blurbs" section); mark those shots in the shot plan. For mouthing that lands on the song's own vocals, `npm run lipsync` redraws a clip's mouth (`--model sync` or `kling`) or makes the singing shot from one still (`--model kling-avatar` or `omnihuman`); use the **lipsync** skill to pick the model per shot and plan the takes against the budget. These are paid calls: name them in the shot plan. Differences from news episodes:
- **YouTube.** The **youtube** skill can supply facts for an explainer and CC BY clips (`npm run youtube -- <slug> clip`). The channel tag shows on those clips.
- **No FILE FOOTAGE notes.** A music video doesn't claim a clip shows a specific event; the credits roll and the description carry the sourcing.
- **Stock clips** the site marks as AI need `"note": "AI-GENERATED FOOTAGE"`. A stock file can't be the thumbnail.
- **AI stills** (`npm run generate`, last resort) still need `"note": "AI-GENERATED ILLUSTRATION"`. Never make an AI image of a real, identifiable person, and never arrange footage to look like a real record of something that didn't happen. Juxtaposition is fine; putting words in someone's mouth is not.

## 5. Explainers

Use creative mode, per the explainer skill: storyboard, **stop** for approval (unless waived), build, then render silent as b-roll:
```
npm run explainer -- new <name> --style freeform --episode <slug>
npm run infographic -- <slug> <name> --seconds <slot + 2>
```
The song is the only audio, so the explainer's score isn't used.

**Facts on screen.** The lyrics are the artist's words and aren't fact-checked. Anything the video *adds* on screen (an explainer's dates and figures, a caption, a year) must be true and sourced in `notes.md` and `episode.json` `sources`, for example "1913: Sixteenth Amendment ratified". A lyric's own number stays the lyric's: an explainer for "Gold at forty thousand" shows it as the song's projection, never as a price.

## 6. `episode.json`

```jsonc
{
  "format": "music-video",
  "song": { "file": "song.wav", "title": "Empires", "subtitle": "Plata o Plomo Power Mix", "artist": "Paranormal Threat Reduction Agency" },
  "subtitles": true,
  "titleCard": { "seconds": 4 },                 // or false
  "shots": [
    { "visual": "jekyll_island_club" },                       // the first shot starts at 0
    { "visual": "ww1_trenches", "cue": "First European" },    // cuts on a sung phrase
    { "visual": "irs_form", "cue": "Income", "in": 2.5 },     // in: seconds into the clip
    { "visual": "factory", "beat": 412 },                     // instrumental: cuts on beat 412 (song map)
    { "visual": "cycle_explainer", "cue": "The ancient", "subtitles": false, "transition": "glitch" }
  ],
  "credits": { "seconds": 8, "cue": "Empires Go" },   // optional cue/beat: roll over the song's tail instead of after it
  "thumbnail": { "visual": "…", "frame": 3.2 },
  "summary": "1–2 sentences for the description.",
  "sources": []
}
```

- **Cues.** Cues follow the usual rules (case- and accent-insensitive; the last word may be a prefix). They are searched **in order**, after the previous shot's word and time, so a chorus cue finds the next chorus.
- **Beats.** Beats are indexes into the beat list. The song map prints the range for each instrumental.
- **Transitions.** `transition` is `cut` (default), `flash` or `glitch`; use glitch and flash sparingly, on hits.
- **Camera moves.** `motion` sets a move for the whole shot: `zoom-in`, `zoom-out`, `push-in`, `pull-out` (the fast ones), `pan-left`, `pan-right`, `tilt-up`, `tilt-down`, `roll`, `shake`, `whip-left`, `whip-right`, `rack-focus`. `focus` (`[x, y]`, 0–1) is the point a zoom heads for, and `crop` (1–2.5) tightens the framing around it, so one still can serve several shots as different framings. Without `motion`, a still gets the kit's slow drift and a clip plays as shot. No edge ever shows, whatever the move (`src/kit/lib/shotMotion.ts`).
- **Subtitles.** `"subtitles": false` on a shot hides them over an explainer's own text.
- **Credits roll.** The roll pages itself (14 rows a column). If the song ends in a long instrumental, start it on a cue or beat so the video doesn't end in silence.

Then:
```
npm run assets -- <slug>
npm run check -- <slug>    # 0 errors
```

## 7. Preview, render, hand off

As for episodes (new-episode skill, section 6):
1. Run `npm run preview -- <slug>` in the background. **Stop** for approval: ask the user to watch with sound and to check that the subtitles sit on the words.
2. Stop the preview (don't ask about AC power; the user is always plugged in).
3. Run `npm run render -- <slug>` and `npm run credits -- <slug>`. `DESCRIPTION.md` carries the summary, the song credit, the full lyrics and the media credits. No thumbnail (`npm run thumb`) and no thumbnail prompt unless the user asks: they make their own.

Hand off:
- the paths
- loudness and true peak
- the lyric changes the user approved
- every AI-generated still (remind them about YouTube's "altered or synthetic content" box if any look realistic)
- the facts added on screen with their sources
