---
name: new-episode
description: Make one Brief Kit video episode from a source article, from intake and script through alignment, episode.json, licensed assets, check, preview and render. Use when the user asks for a new episode, video, countdown or weekly brief, or hands over an article or a voiceover for one.
---

# New episode

You take an article to a finished, licensed, loudness-mastered MP4 by writing **data and media only**. Read `CLAUDE.md` first: its hard rules apply at every step. Keep a running log in `episodes/<slug>/notes.md`. Raw downloads go in `episodes/<slug>/raw/` and working files in `episodes/<slug>/work/` (CLAUDE.md, "Where things are"), never in a temp folder.

There are three stops where you wait for the user: **script approval**, **the MP3**, and **preview approval**.

## 0. Similarity review (every episode, Short and long Short)

The user's rule, 2026-10-31. This is its own step (`config.yaml` `agents: similarity` when delegated), done before any research. Compare the idea with everything already made. It doesn't apply to Shorts cut from an episode with `npm run short` (they share their parent's subject by design) or to music videos.

1. List the episodes, standalone Shorts and long Shorts with their summaries (Shorts that have a `parent` are covered by the parent):
   ```
   python -c "import json,glob,os;[print(os.path.basename(os.path.dirname(f)),'|',(e.get('summary') or '')[:120]) for f in sorted(glob.glob('episodes/*/episode.json')) for e in [json.load(open(f,encoding='utf-8'))] if not e.get('parent')]"
   ```
2. Open the `article.md` and `notes.md` of the closest matches. Recon reports also mark follow-ups ("NEW DEVELOPMENT, follows …").
3. Decide one of three verdicts:
   - **Skip** when it's the same subject with no material new development since that video (the same event and numbers, just another angle).
     - In a full-auto run, drop the idea, take the next one, and name the skipped idea in your report.
     - When the user asked for it, tell them which video it repeats and offer the update or a different angle before going on.
   - **Update** when it's the same subject with a significant development, such as an official confirmation or attribution, an outcome, new figures that change the story, or a new phase. Make it as an update that assumes the viewer knows the basics:
     - The title leads with the searchable name and the new development ("Binance Heist Update: FBI Names North Korea").
     - The hook is the new development.
     - The recap of the old story is at most one or two sentences ("Two days ago, hackers drained…").
     - The items or chapters spend their time on what changed.
     - Recap facts may come from the earlier video's fact-checked `article.md`, with its sources cited.
     - The `summary` names the earlier video.
   - **New** when it's a different subject or a clearly different angle. Proceed as normal.
4. Log the verdict in `notes.md` under "Similarity review": the closest existing videos, the verdict and why. When it isn't **New**, tell the user at intake.

## 1. Intake

A music video (the user's song, not an article) uses the **music-video** skill instead.

1. Get the article (a file path or pasted text).
2. Confirm with the user: format (`countdown` 10→1, `list` 1..N, or `short` for a **standalone YouTube Short**), item count, theme (default `threat-brief`), and the date label shown on screen (e.g. `OCT 2026` or `WEEK OF OCT 11–17, 2026`). A standalone Short follows this same procedure with the Short rules in section 8: `npm run new -- <slug> --format short [--count 1-3 scenes]`.
3. Pick a slug: `<YYYY-MM-DD>-<show>`, e.g. `2026-10-24-threat-brief`. Run:
   ```
   npm run new -- <slug> [--format list] [--count 5] [--theme clean-light]
   ```
4. Save the article verbatim to `episodes/<slug>/article.md`, replacing the placeholder.

## 1b. Fact-check the article

Articles are often AI-generated research reports, so check them before you script. Do this every episode, before the user sees a script.

1. List every figure and claim you plan to put in the script or on screen: dates, ranges, speeds, warheads, costs, production rates, counts, records, attributions, and "who did it first".
2. Dispatch **2–3 parallel research subagents**, each with one group of claims (e.g. one per system or topic). Ask each one to use WebSearch/WebFetch on reputable outlets (wire services, major papers, think tanks like CSIS/RUSI/ISW, trade press like Janes, official statements attributed as such) and to report a table: claim | verdict (confirmed / partly / wrong / unverified) | real figure | source title | URL | date. Have them also rate the article's own cited sources and flag anonymous or unsourced sites. When `config.yaml` has `youtube.search_youtube: true`, they may also use the **youtube** skill (search, transcript preview, full transcript) and must follow its rules for channels, logging and `use_video_as_citation`. When `config.yaml` has `x_posts.enabled: true`, a post on X by an account that speaks officially for the subject (the company, agency or military involved) or by someone widely recognized in that field can confirm **what that account said or announced**. Have the subagent report the post URL and why the account counts. Archive each one you use with `npm run xpost -- <slug> <url> --basis "<why>"` (add `--still <name>` to show it on screen), attribute it in the script ("NVIDIA said…"), and add the printed lines to `sources` and `notes.md`. With `false`, posts on X are leads only.
3. Rewrite with the results:
   - Replace wrong figures with verified ones.
   - Cut anything unverifiable.
   - Attribute contested or official claims ("the HUR says", "Moscow claims"). Adversary state media (Xinhua, Global Times, RT, TASS, PressTV, KCNA) are official claims of that government, never neutral confirmation of a figure (CLAUDE.md rule 9).
   - Give ranges where estimates conflict.
   - Add a line to the script saying where the figures come from, if they're mostly official claims.
4. Put every source the script now relies on in `episode.json` `sources`. Drop unreliable references from the article.
5. Log each change (article said → now says, with source) under a "Fact-check" heading in `notes.md`. These count as approved additions under the "facts come only from the article" rule. Show the user a short table of the main corrections with the script.

## 2. Script → `episodes/<slug>/voiceover.txt`

**Analytics guide first** (the user's rule, 2026-11-30): before you write, run the **video-guider** skill. Apply its `guide.md` items that fit this video, and log them under `## Guide` in `notes.md`. Check the script, title and `summary` against them again at the approval stop. Every format in this skill uses it, including Shorts and long Shorts.

Shape (the scaffolded file shows it):

- **Cold open:** 3–4 short, punchy hook lines, each naming one concrete event. Then *"These are the N stories that defined this week."* (N spelled out).
- **Segments:** one paragraph each, starting with the marker sentence `Number ten.` … `Number one.` (countdown, least to most severe) or `Number one.` … (list). Two to four short sentences each.
- **Text sections (optional):** unnumbered paragraphs for an intro, a recap or a "what it means" wrap-up, placed anywhere among the segments. Each starts with a distinctive opening phrase that becomes its `marker`, written as part of a full sentence (e.g. *"The big picture is that…"*, not a bare *"First, the big picture."*). Not before the title line: the cold open ends at the first marker.
- **Outro:** starts *"Any one of these…"*, then *"That's the week."*, then a CTA line (*"Subscribe so you don't miss the next one."*).
- About **360 words for ~2:15**. Scale for other lengths at ~2.6 words a second.
- Write for the ear (TTS): spell out numbers and dates ("October twenty-fifth", "ninety percent", "two thousand"). Avoid symbols, abbreviations it may misread, parentheses and stage directions.
- **No colons and no abrupt fragment sentences** in any narration (episodes, Shorts, explainers). A bare fragment such as *"First, the test."* followed by a new sentence reads choppily, and the voice engine voices it as its own tiny sentence and can chop it off mid-word (it did on 2026-10-21). Fold such openings into a full, flowing sentence: *"In the first test, Anthropic's red team gave it…"*, *"For comparison, …"*, *"Released on October seventh, it costs…"*. The kit's `Number one.` segment markers are the one exception, because the number slam needs them.
- After voicing, run the voice check (step 3c). A cut inside a word can't be fixed with a fade, so reword the line and voice it again.
- **Every claim must be in the article or in the step 1b fact-check log.** List anything else you added (context, definitions) and ask the user to approve or cut it.
- **One standard for every side** (CLAUDE.md rule 9). The US and its allies get the same words, the same weight for official claims, and the same caveats as their adversaries. Don't excuse an adversary's act or soften it into "tensions" or "a response", and don't hang moral asides on US actions that the same story about China, Russia or Iran wouldn't get. Watch for this especially when the article (often AI-written) carries that slant: fix the framing, keep the facts. Before the approval stop, run the swap test on the script, the `summary` and the on-screen text (would a sentence change with the countries reversed?), rewrite what fails, and log it in `notes.md` under "One standard". Shorts and long Shorts (sections 8 and 8b) follow this too.
- Write with cues in mind: each stat you plan to show should be spoken with a distinctive word ("kiwifruit", "ninety", "halted"), and each b-roll cut should land on a distinctive phrase.

Optionally run `npm run align -- <slug> --estimate` and draft `episode.json` against the estimated timing, so the user can preview the layout before recording.

**Shorts:** if `config.yaml` has `shorts.enabled: true` (or the user asks for Shorts), write the Short scripts now too (section 8), so the user approves and records everything in one go.

### 2b. Make each video its own (every episode, Short and long Short)

The user's rule, 2026-11-27. Before it, 62 of 63 long Shorts used `dispatch`, and most opened their second line with "These are the four things to know…". The channel shouldn't look stamped from one template, to viewers or to YouTube's inauthentic-content (repetitious-content) review. The open list is in `TODO-visual-variety.md`.

1. **Look at the last five videos of the same kind first.** Their second line (shape) and theme:
   ```
   python -c "import json,glob,os;fs=sorted(glob.glob('episodes/*/episode.json'),key=os.path.getmtime)[-12:];[print(os.path.basename(os.path.dirname(f)),'|',json.load(open(f,encoding='utf-8')).get('theme'),'|',(open(os.path.dirname(f)+'/voiceover.txt',encoding='utf-8').read().split('\n\n')+['',''])[1][:70]) for f in fs]"
   ```
2. **Script shape.** Pick the shape that fits the story, not the one used last. Don't reuse the shape, title-line wording or closing line of either of the last two videos of that kind. Shapes:
   - **things to know** ("Here's what we know about…"; vary the wording, not always "These are the N things to know")
   - **myth vs fact**, for debunks ("Three claims went viral. Here's what holds up.")
   - **a countdown of numbers**, each chapter built on one figure
   - **a timeline told in order** ("It started in March…")
   - **one big question** asked up front and answered in the last chapter
   - **what they said vs what the document says**, when a primary document exists

   Vary the chapter count (2–6) to fit the story. Rotate the CTA ("Subscribe for more." / "Follow for the next one." / "Subscribe so you catch the update."). The kit's markers, cue rules and ear rules still apply.
3. **Theme by lane.** Choose the theme from the story's lane, and don't use one theme for three long Shorts in a row:

   | Lane | Theme |
   |---|---|
   | military, weapons, defense deals | `military` |
   | cyber, hacks, spies, surveillance | `threat-brief` or `blackout` |
   | AI, chips, space, tech | `frontier` (its own Short design) |
   | AI companions, night-life, sex tech | `after-dark` |
   | explainers, consumer tech, calm topics | `clean-light` |
   | geopolitics and general news | `dispatch` |

   All of these render in the long-Short layout (tested 2026-11-27 on 2026-11-24-estonia-border). Frontier uses its own glass-window Short scenes instead. Every theme's grade differs, so check a few stills for dim footage (memory: light-theme treatment).
4. **Show the documents.** When the story rests on a primary document whose page is PD or CC (a US federal order or release, a court filing on a .gov site, a Wikipedia infobox), screenshot the key part with `npm run shot -- <slug> <name> --url <url> --selector "<css>" --license PD` and show it on the beat that cites it. Commercial news pages stay out (rule 3).
5. **One illustrated explainer** (the **explainer** skill) per long Short that has a "how it works" beat (how a glider flies, why heat is the problem in orbit). Build it straight through, with no storyboard approval.
6. **One sound of its own** per video. Make one `npm run sfx -- <slug> <name> --sound … | --recipe` that fits the subject (a radar ping, a data chirp, a launch rumble) and use it in `audio.sfxExtra` on a key cue. No scratchy glitch sounds (memory).
7. **Camera moves and transitions** (`episode.json` visuals, since 2026-11-27). Any visual can take a `motion`:
   - **Moves:** `zoom-in`, `zoom-out`, `push-in`, `pull-out`, `pan-left`, `pan-right`, `tilt-up`, `tilt-down`, `roll`, `shake`, `whip-left`, `whip-right`, `rack-focus`.
   - **Optional `focus`** `[x, y]`: the point a zoom heads for, e.g. a face.
   - **Optional `crop`:** 1–2.5, for a reused still.
   - **`transition`:** `glitch` (the default on full-bleed layouts), `cut` or `flash`.

   A move replaces the slow drift. It's ignored on an infographic in a panel or card, and in long Shorts it plays inside the card. Rules:
   - Mix two or three different moves per chapter, and don't put the same move on every visual.
   - Use `push-in` with `focus` on a face for a named person, a slow pan on a landscape, `shake` only for blasts or launches, and `flash` for a reveal.
   - **Faces:** a move crops the picture. Render a still near the end of every move on a person (the next cue minus a few frames) and confirm the whole face shows (the face rule). Zoom toward the face (`focus`), never away from it.
8. **The headline check, on debunk stories.** When the fact-check corrected a viral premise, show the channel's signature card, "WHAT THE HEADLINES GOT WRONG" (the infographic skill, "Signature: the headline check"), on the chapter that walks through the corrections. It's the one element meant to look the same every time. A spoken line that introduces it ("Here's what the headlines got wrong.") helps viewers learn it. For a long Short in the myth-vs-fact shape, it can be the closing chapter.
9. **Charts that aren't bars.** When a chapter's point is a place, a distance, something in orbit or a huge ratio, use one of the infographic skill's newer templates instead of another bar, timeline or versus card (render with `--size 1200x850` for long Shorts):
   - **Range map** (`range-map.html`): real country outlines with range rings drawn to scale ("1,000+ KM" from a launch site) and/or an animated route between two places.
   - **Globe** (`globe.html`): an orthographic globe that turns to a place, with orbit shells of moving satellite dots for space stories.
   - **Scale comparison** (`scale-compare.html`): a huge ratio made visible ("up to 1,000,000 authorized" vs "about 11,000 in orbit"), areas or dots to scale with a zoom-in on the small one.

   Not the same chart type on two chapters in a row. Their numbers follow rule 2 like every infographic.
10. **Flyovers (Blender, Grok Imagine) for a scene no photo or licensed clip exists of** (terrain around a base, a
    region's mountains, satellites in orbit), at most `config.yaml` `flyovers.max_per_video` (2) per video, on the
    beat that describes the place. Licensed footage of the real place always comes first.
    - **Check first, every time:** `npm run flyover-check`. It reads the switches (`flyovers.blender.enabled`,
      `flyovers.grok_imagine.enabled`) and checks Blender runs and the blender-previz skill is installed. Exit 1 means
      no tool is available: skip flyovers and log why. For Grok, also open `grok.com/imagine` in the user's browser and
      check it shows the prompt box, not a sign-in page, before generating; if it doesn't, use Blender only and tell the
      user.
    - **Blender flyby** (the **blender-previz** skill, landscape mode): scene in `episodes/<slug>/work/previz/<name>/`,
      the low-poly EEVEE version first (`examples/forest-flyby-lowpoly`, minutes, not hours), 1280x720 or 1920x1080,
      6–10 s. Copy the MP4 to `public/episodes/<slug>/clips/<name>.mp4`, credit it `OWN WORK` (Poly Haven assets from
      `legend.md` in the notes), and give the visual `"note": "3D ILLUSTRATION · NOT REAL FOOTAGE"`. A made-up
      landscape never claims to be the real place's terrain: the narration and note keep it illustrative.
    - **Grok clip** (the **grok-imagine** skill): turn the Blender `first.beauty.png` into a finished still with the
      grok-imagine-image skill (the edit prompt in blender-previz, "Handing off"), then make the clip from it (Speed,
      480p/720p). `npm run grok -- <slug> import`, credited `AI-GENERATED`, `"note": "AI-GENERATED FOOTAGE"`. Same
      content rules as AI stills: no real identifiable people, no fake record of a specific event (no "the missile
      launch at Kamifurano"), never a copy of a specific photo.
    - Log the flyover-check result, the scene and what each flyover shows in `notes.md` under "Variety".
11. **Chapter layouts (long Shorts, since 2026-11-27).** Not every chapter should be the headline-over-card layout. Set `"layout"` on a segment or text section, and use two or three different ones per long Short:
   - **`photo`** for a strong picture or a named person: the visual large and edge to edge, the chapter line above it, the headline and then each stat in a band below it. Photos fill the frame and crop at the sides, so aim the crop with the visual's `focus` (`[x, y]`, no `motion` needed) and check a still for the face rule. Graphics show whole.
   - **`split`** for a versus beat (two weapons, before and after, two leaders): the first two visuals whole in two cards (stacked, or side by side when both are portrait), each with a short `"label"` on the visual (≤ 24 chars, e.g. "TYPE 25 GLIDER"). The second card comes in on its cue, or with the first when it has no cue. A stat takes the headline's place.
   - **`quote`** for a named person's own words: `"quote": { "text": "…", "by": "MARIA ZAKHAROVA, RUSSIAN FOREIGN MINISTRY SPOKESWOMAN", "cue": "<phrase>" }`, with their photo (face whole) as the first visual. Text ≤ 140 chars, without quote marks, the exact words from a source logged in `notes.md`. `by` is required. Adversary quotes follow rules 9 and 10 (attributed, after the US position, never as the "other side"). Stats aren't shown.
   - **`document`** for a document screenshot (item 4): the card layout plus `"highlight": { "box": [x, y, w, h], "cue": "<phrase>", "caption": "DOJ PRESS RELEASE · NOV 24", "zoom": true }`. `box` is the line to highlight as fractions of the image. On the cue the rest of the page dims and an accent bar sweeps over the line. `zoom` first zooms toward it (up to 1.8×) so small print reads on a phone. The caption (≤ 60 chars) goes under the card. Find the box by opening the screenshot and measuring the line's pixels ÷ the image size.

   No layout keeps the default card. Text sections in `photo`, `split` or `quote` show only their heading, not the body. Check a still of every non-card chapter.
12. **Tint per lane (since 2026-11-27).** `"tint"` at the top of `episode.json` re-colours the theme's accents for the story's lane and keeps its layout and type: `military` (amber and olive), `space` (cyan and deep blue), `cyber` (green), `ai` (violet), `danger` (red and amber). Use it when a lane's theme from item 3 doesn't fit (a military story told in `dispatch`, a space story outside `frontier`), or to tell two `dispatch` videos in a row apart. Don't tint a theme into its own colours (`military` on `military`). Set it **before** making the infographics: `npm run infographic` reads it (`--tint <lane>` or `--tint none` overrides), so graphics made earlier keep the old colours and need re-rendering. Shorts made with `npm run short` inherit the parent's tint unless `--theme` changes the theme. Light themes get darker shades automatically. Check a still with the stat and the chapter rail showing.
13. **Caption style (since 2026-11-27).** Rotate `"captions": { "style": … }` so neighbouring videos don't caption alike: `classic` (the default), `pop` (each word bounces in, the current one on an accent block; punchy, for fast hooks and Shorts) or `line` (the whole phrase at once in sentence case, the current word underlined; calmer, for explainers and long reads). Don't use the style of the last video of the same kind. Add `"numbers": true` when the story turns on figures, and `"keywords"` for the two to five names or terms viewers should remember (the main people, the weapon, the program), spelled as in `voiceover.txt`; `check` warns about any that are never spoken. Check a still in the hook and one on a keyword. Frontier and asked-claude keep their own captions.
14. Log what you chose under "Variety" in `notes.md`: shape, theme and tint, document shots, explainer, sound, moves, headline check, chart types, chapter layouts, caption style.

**Stop.** Give the user the script (and any Short scripts) and wait for approval. Then read `config.yaml`:

- **`voice.enabled: true`:** voice it yourself: `npm run voice -- <slug>`. It writes `public/episodes/<slug>/voiceover.mp3` with the configured engine and voice, then runs align (step 3). Don't wait for an MP3. If it fails because the reference clip (`voices/narrator.wav`) is missing, tell the user (`voices/README.md` explains how to record one), or offer `--engine kokoro` for now. With `voice.engine: elevenlabs`, or when the user asks for ElevenLabs or one of their ElevenLabs voices (e.g. `hacker_01`), follow the **elevenlabs** skill (`--engine elevenlabs` for a one-off).
- **`voice.enabled: false`:** wait for the user's MP3 at `public/episodes/<slug>/voiceover.mp3`.

## 3. Align

```
npm run align -- <slug>
```

- Every segment marker and the outro cue must show ✔.
- **Local TTS:** most mismatches are Whisper writing numbers as digits ("ten" becomes "10"), and those are fine. Look for real misreads in the report and `heard.txt` (a name said wrong, a dropped word). Respell the word in `voiceover.txt` for the ear and re-voice with `npm run voice -- <slug> --force`. Try `--seed <n>` for a different read of a flat or garbled line. Log respellings in `notes.md`.
- **Under 90% matched** usually means the recording differs from the script (lines changed in ElevenLabs, ad-libs). Read `episodes/<slug>/heard.txt` (Whisper's raw transcript), edit `voiceover.txt` to match **what was actually said** (keeping the script's spelling for names), and run align again. Captions must show what was said.
- If a marker is missing, the speaker probably said it differently ("Number 10" read as "Number ten" is fine; "At number ten" changes the marker). Fix `voiceover.txt` to match the audio, or change the `marker` in `episode.json`.

### 3c. Voice check (every project, every voicing)

Once the voiceover is laid out and aligned (TTS or a recording, episodes and Shorts alike), scan it for harsh stops:

```
npm run voice-check -- <slug>
```

It follows the level over the last 130 ms before every pause. A natural ending dips toward silence there; a **HARSH** stop stays near speaking level right up to the cut (the word was chopped while still sounding; the 50 ms fade `npm run voice` adds hides the click, not the cut). **CHECK** is borderline. Each flagged stop gets a listening snippet and a waveform in `episodes/<slug>/work/voice-check/`, with `report.txt` listing every pause.

- **Sentence cache (since 2026-11-19):** `npm run voice` keeps each sentence's take in `out/<slug>/voice-cache/`, keyed by its text and the voice settings, so a re-run with `--force` voices only new or edited sentences and splices them in (minutes, not a full re-voice). For a cut-off without a wording change, `--redo "<words of that sentence>|<words of another>"` voices just those sentences again with a fresh seed. `--fresh` ignores the cache; `--seed N` changes every key, so it re-voices everything. ElevenLabs isn't cached (it stitches each sentence to its neighbours).
- Look at every HARSH and CHECK item. A real cut-off needs a new take: `--redo` the sentence, or re-voice (`npm run voice -- <slug> --force`; `qwen-cloud` gives a fresh take each run, while the local engines (and, mostly, `elevenlabs`, which sends the seed too) repeat a take unless you add `--seed <n>`), or reword or respell the line so it ends on a softer word, then run `voice-check` again. Keep the take with the fewest harsh stops (save takes in `work/voice-takes/`), and never trade a clean take for one with new misreads (check `heard.txt` too).
- Aim for **0 HARSH** before the preview. If one can't be cleared after a few takes, tell the user where it is.
- Log the result in `notes.md` under "Voice" (takes tried, harsh stops before and after).

### 3b. Music bed (when `config.yaml` has `music_gen.enabled: true`)

Once the final voiceover is aligned, compose the bed with the **compose-music** skill: write a prompt that fits the theme and the subject, then `npm run compose -- <slug> bed --prompt "..."` (sized to the video, new random seed each run) and set `"audio": { "music": { "file": "bed", "level": 0.6, "duck": true } }` (the scaffold default since 2026-11-19, `MUSIC_LEVEL` in `scripts/lib/template.ts`). If the user hands over their own track, use theirs instead. Log the prompt and seed in `notes.md`. Each Short composes its own bed the same way, with the parent's prompt.

## 4. Episode data → `episodes/<slug>/episode.json`

Replace every placeholder. The schema with docs is in `src/kit/schema.ts`; timing rules are in `CLAUDE.md`.

- `summary`: **always**, 1–2 sentences for the top of the YouTube description: what the video covers and its strongest specific fact (the #1 item, a key number). Facts from the article and fact-check log only, no hype words the script doesn't support, no hashtags. Write it now, while the facts are fresh; `npm run credits` puts it in `DESCRIPTION.md`, and `check` warns while it's missing.
- `brand`: carried from the last episode. Update `dateLabel`.
- `coldOpen.beats`: one per hook line. `cue` = the line's first words. A stamp beat gets `visual` + `stamp` (≤ 16 chars) + `sub`. One beat can be the map instead (`"map": "all-pins"`, `stamp` + `accent`, e.g. "EVERY" / "FRONT"). `title.cue` = "These are"; `title.bigCue` = "ten stories".
- Per segment:
  - `marker`: "Number ten".
  - `region`: uppercase place(s), e.g. "INDIA · NEW ZEALAND".
  - `headline`: ≤ 6 words, plain, from the article.
  - 1–2 `stats` with `value` (≤ 10 chars, e.g. "OCT 25", ">90%"), `label` (≤ 42 chars) and `cue` = the word spoken when the stat should pop.
  - `visuals`: 1–3 names. The first starts with the segment; each later one needs a `cue` on the phrase it illustrates. Never split evenly, which puts the wrong footage under the narration.
  - `map`: `bbox` [[w,s],[e,n]] around the places, `highlight` and optional `hostile` country names (world-atlas spelling), 1–3 `pins` with uppercase labels.
- Countdown: put `"emphasis": "top"` on #1.
- Text sections: an entry in `segments` with `"kind": "text"`, `marker`, optional `label` (≤ 28 chars, e.g. "INTRODUCTION"), `heading` (≤ 8 words), optional `body` (≤ 200 chars, one short paragraph summing up what's said, article facts only) and 1–4 `visuals` (cue rules as for segments). No number, stats or map.
- **Frontier** (`frontier`, the technology theme, "spatial" layout): b-roll floats in a glass window on the right and the stats become metric tiles under it that count up (3 visible at a time, the row slides on; 2–5 per segment read best, `check` warns above 6). A tile's `value` counts up when it is a quantity ("40M", "$20M", "97%"), and decodes when it is a year, a date or a name ("2023", "OCT 12", "H100"), so keep it short (≤ 10 chars) and put the meaning in `label` (it gets two lines). Headlines show **as written**, not forced to capitals: write them in sentence case ("Replika, the veteran"). Give each segment a `subhead` with the subject's plain name (≤ 32 chars, e.g. "GeForce RTX 5090") when the headline is a descriptor; it shows under the headline in cyan mono caps. The region is a small chip, so keep it short. Use the `tech` sound preset (`npm run new --theme frontier` sets it).
- **Split-layout themes** (`military-comparisons`, `erotic`): b-roll sits framed on the left and the stats build into a spec sheet on the right and stay up, so use more of them: one per spec the article gives (range, warhead, guidance, cost, production…). Five fit a panel; a sixth starts panel 2 (up to 3 panels). Keep `value` short ("1,500 KM", "GPS/INS", "$6–10K") and put the spec name in `label` ("RANGE", "UNIT COST"). The map card shows briefly over the footage and exits left.
- `outro.lines`: the first line has no cue ("ANY ONE COULD" + accent "BOIL OVER"); the next gets `cue: "That's the week"`. `cta.cue` = "Subscribe".
- `sources`: title and URL of each source the script relies on (required). Every video ends with a sources scene and a credits roll, both on by default (`outro.sourcesCard`, `outro.creditsCard`; only set `false` if the user asks). `npm run credits` also writes the sources to `out/<slug>/REFERENCES.md`.
- Optional: `outro.endScreen: { "seconds": 12 }` if the user wants YouTube end-screen slots.
- **Thumbnails: only when the user asks.** The user makes their own thumbnails, so by default the producer makes none: no `npm run thumb` at render and no `THUMBNAIL-PROMPT.md` (turned off 2026-10-31). The `thumbnail` block can stay as scaffolded. When the user does ask for kit thumbnails, give them **3 variants** for YouTube's Test & Compare, in `thumbnail` with `"layout": "punch"` and `variants` (Shorts get none). Each variant tests a different hook (the count, the headline figure, the stakes) on a different subject. Rules: one dominant subject filling about the right half (frame it with `position` and `zoom`, and for a clip pick the moment with `frame`, in seconds); 2–4 words in all (`big` + `title`, `check` warns above 4); figures only from the script and fact-check; never a press, stock or YouTube visual. Look at all three PNGs after `npm run thumb` and reframe any where the subject is cut, small or hidden.

Run `npm run check -- <slug>`. Asset and license errors are expected at this point; fix everything else.

## 5. Assets

List the visuals `episode.json` needs and what each should show. Then dispatch **parallel subagents** with the prompts in [asset-prompts.md](asset-prompts.md):

- **A. Clips and images** (always), split across 2–5 agents if there are more than ~8 shots: never more than five (since 2026-11-27), and no two on the same shot (CLAUDE.md, "Agents").
- **B. Sound effects and music** only when `check` reports a sound missing from `public/library/`, or the user asks for a new bed (with `music_gen.enabled: true` the bed is composed in step 3b instead of sourced). For a one-off effect the library lacks (a sonar ping, a heavier stamp, a radio blip), synthesizing it with `npm run sfx -- <slug> <name> --sound … | --recipe` is usually faster than sourcing it, and it needs no license check (`OWN WORK`).

When `youtube.search_youtube` is on, Creative Commons YouTube clips are another source, pulled only with `npm run youtube -- <slug> clip` (the **youtube** skill); the kit tags them on screen. A federal agency channel's own footage is PD with a stated basis. Never as the thumbnail.

The **find-media** skill (`.claude/skills/find-media/`) has the license gate, every source's tested API and the optional keys. The prompts point subagents to it, and you can use it directly for a single missing shot.

When they report back:

1. Review their tables. Every file needs a normalized `credits.json` entry with an allowed license.
2. **Show the people involved** (the user's rule, 2026-11-09). When a segment is about named people, each of them should be on screen in a licensed photo (CLAUDE.md, "Where things are"). Check the agents searched for every named person; for any shown only through a stand-in, search Commons yourself before accepting it, and log "no licensed photo found" in `notes.md`.
3. Footage that isn't of the event described (a different place, year or weapon) gets a `note` on that visual: `"FILE FOOTAGE · <place>, <year>"`. Record it in `notes.md`.
4. If a shot couldn't be found, or the only licensed footage is a poor stand-in: for a beat about a number or a comparison, make an infographic with the **infographic** skill (`npm run infographic`). For a document or reference page (an infobox, an official notice), screenshot it with `npm run shot` (PD/CC pages only). Otherwise generate a still of the right subject with the **generate-image** skill (`npm run generate`), reuse another asset, or drop it (the segment falls back to its map). Generated images always get `"note": "AI-GENERATED ILLUSTRATION"`.
5. Run `npm run assets -- <slug>`, then `npm run check -- <slug>` until it reports **0 errors**. Look at the warnings too.

## 6. Preview, then render

**Never render before the user has watched the preview and approved it.**

1. Open the preview for the user yourself. Run it **in the background**, since it keeps running:
   ```
   npm run preview -- <slug>
   ```
   It runs `check`, starts Remotion Studio and opens the user's browser on this episode. Give the user the URL from the `preview ready:` line, and ask them to play it through with sound and tell you what to change. Studio shows any unresolved cue as a red panel over the video.
2. Apply their feedback in `episode.json` (and re-align if they re-record). Studio hot-reloads, so they just keep watching. Repeat until they approve.
3. Stop the preview (stop the background task, or `npm run kill`) so it doesn't compete with the render.
4. Don't ask whether they're on AC power: assume they always are, and go straight to the render.
5. Run:
   ```
   npm run render -- <slug>
   npm run credits -- <slug>
   ```
   `render` fails unless `youtube.mp4` measures -14 ±1 LUFS with true peak ≤ -1 dBTP. If a render is interrupted, run `npm run kill`. No thumbnail step: don't run `npm run thumb` and don't write a thumbnail prompt unless the user asks for one.
6. Check that `out/<slug>/DESCRIPTION.md` opens with the episode's `summary` (from `episode.json`). Never write the summary into `DESCRIPTION.md` by hand: `npm run credits` rewrites that file, so put any change in `episode.json` and run it again.

Only if the user asks for a thumbnail: `npm run thumb -- <slug>` for the kit's punch layout, or, for a painted one, the image-model prompt in [thumbnail-prompt.md](thumbnail-prompt.md).

## 7. Handoff

Tell the user:

- Paths: `out/<slug>/youtube.mp4` (upload this), `DESCRIPTION.md`, `REFERENCES.md` (plus thumbnails only if the user asked for them).
- Final loudness and true peak (printed by render).
- What to check by ear: names and numbers the TTS might mispronounce, and any sfx landing awkwardly.
- Every file-footage substitution and every approved claim beyond the article (from `notes.md`).
- Every AI-generated image, with a reminder to tick YouTube's "altered or synthetic content" box if any look realistic.

## 7b. Upload to YouTube (when the user asks)

Use the **youtube-upload** skill. `npm run upload-text -- <slug>` turns `DESCRIPTION.md` into a title and a description YouTube accepts (`out/<slug>/upload.json`). Then, in the user's Chrome, upload the main video first (you pick the file with `npm run pick-file` and fill title, description, audience, AI use, paid promotion (always No) and visibility, Private by default), record its link with `npm run upload-text -- <slug> --url <link>`, and upload each Short with a description that links to it. Save only once YouTube's copyright checks are complete. Log the links in `notes.md`.

## 8. Shorts (optional)

YouTube Shorts are vertical (9:16, 1080×1920) and each one is its own small episode with its own script and voiceover, so every command works on it. Two kinds:

- **From an episode**, when `config.yaml` has `shorts.enabled: true` or the user asks: `npm run short -- <slug> [--count 1-3]` scaffolds `<slug>-short1`, `-short2`, … Each inherits the parent's theme, brand, music and sources, gets the parent's `article.md`, and has the parent's media hard-linked (no extra disk space) with its `credits.json`.
- **Standalone**: `npm run new -- <slug> --format short` (intake as usual, its own article and fact-check).

**Picking the Shorts** (from an episode, `shorts.count` of them): the strongest, most self-contained items: the #1 item, a striking number, a surprising contrast. Two related items can share one Short ("laser vs microwave"). Don't make a Short that only works with context from the full video.

**Script** (`episodes/<short>/voiceover.txt`), written at the main script's approval stop:
- At most `shorts.maxSeconds` (default 60 s, about 130 words at 2.6 words/s; check warns above it, and YouTube's hard limit is 3 minutes). 30–45 s is the sweet spot.
- Structure: a hook line in the first 2 s (no "welcome", no throat-clearing); a title line; 1–3 scenes, each opening with a distinctive marker inside a full sentence ("In the first test, Anthropic's red team…", "For comparison, …", never a bare "First, the test."); one outro line; a CTA ("Subscribe for the full briefing.").
- **Facts only from the parent's article and its fact-check log** (or the standalone Short's own fact-check), CLAUDE.md rule 2. Reuse the episode's checked wording wherever you can.
- Same ear rules as the main script: spell out numbers, no symbols, no colons or abrupt fragment sentences.
- Same framing rule as the main script: one standard for every side (CLAUDE.md rule 9), swap test included. A short hook is where a one-sided word slips in most easily.

**episode.json**: `summary` (1–2 sentences: the Short's one idea and its key fact; the description adds a link line to the full video and `#Shorts`), `coldOpen.beats` (1 hook beat: stamp ≤ 16 chars over a strong visual), `coldOpen.title` (kicker = brand, `big` ≤ 4 chars such as "#1" or "VS", `small` ≤ 2 short lines), `segments` (1–3 items or text sections, each with stats and 1–3 visuals; a `map` shows full-height first, then the b-roll), `outro` (1–2 lines + `cta`). `sourcesCard` and `creditsCard` stay `false`: on Shorts the sources and credits go in the description. File-footage `note`s and AI-image notes apply as usual.

**Voice speed** (the user's rule, 2026-11-01): every video, main episodes and all Shorts, plays its voice at **1.0×**. Leave `audio.voiceSpeed` unset; viewers found 1.1–1.2× too fast.

**Then**, per Short: voice it (`npm run voice -- <short>` when local TTS is on, otherwise the user records `voiceover.mp3` alongside the main one), `npm run align`, `npm run voice-check -- <short>` (step 3c), `npm run assets`, `npm run check` (0 errors), and preview it with the main episode (`npm run preview -- <short>`; the user can approve them together). After approval, `npm run render -- <short>` writes `out/<short>/youtube.mp4` and copies it to `out/<parent>/short<N>.mp4`. `npm run credits -- <short>` writes its description (link to the full video + `#Shorts`, sources, credits); no thumbnail (YouTube uses a frame). If the description won't fit YouTube's 5,000 characters, the credits are dropped (every kind of Short; `npm run upload-text` does it).

**Hand off** each Short's path, length and description with the main episode, and log the picks and scripts in the parent's `notes.md`.

## 8b. Long Shorts

A long Short is a Short with `"long": true`: vertical, **1:00 to 2:30** (`config.yaml` `shorts.long`), with 2–10 chapters. Everything in section 8 applies, except:

- **Similarity review:** section 0 applies to long Shorts too, before any research.
- **Success rating (the user's rule, 2026-11-27):** before making a long Short, rate its chance of passing **500 views** as **Low, Medium or High**, and show it to the user. In a manual run, show it before research, then again with the scripts at the approval stop, re-scored with the written hook. The auto run makes only High ones, or the single best Medium if none is High (auto-long-shorts step 1). Score these points from data, not taste:

  | Factor | +1 | 0 | −1 |
  |---|---|---|---|
  | **Channel baseline:** share of public Shorts from the last ~10 days over 500 views, in the newest `analytics/vidanalysis/<date>.json` | ≥ 40% | 15–40% | < 15% |
  | **Lane history:** the same lane's share over 500, all public Shorts (cyber, military, geopolitics, AI/tech, space…) | ≥ 50% | no history, or 30–50% | < 30% |
  | **YouTube demand** (yt-trends or recon's YouTube line) | several channels with fresh videos ≥ 100K or ≥ 5K views/hour, and suggestions naming the story | some | nobody searching or posting |
  | **Opening** | thin coverage, foreign-language only, or a debunk/new angle on a crowded story | crowded, nothing new to add | |
  | **Hook** | leads with a big specific claim and an honest open question (the breakout pattern in vidanalysis 2026-11-26) | plain hook | |
  | **Same story before** | | none | the channel's earlier Short on it got < 100 views, or one went out in the last 3 days |

  **High** ≥ 4 · **Medium** 2–3 · **Low** ≤ 1. Ties between Mediums go to the higher lane share, then the stronger demand. Show each rating with its points in one line ("Medium (3): baseline −1, military +1, demand +1, opening +1, hook +1"). Log it in `notes.md` under "Success rating" so the next vidanalysis can check it against real views. This compute gives the baseline and lane shares:
  ```
  python -c "import json,re,glob;f=sorted(glob.glob('analytics/vidanalysis/*.json'))[-1];d=json.load(open(f,encoding='utf-8'));n=lambda v:(lambda m:float(m[1])*{'k':1e3,'m':1e6}.get(m[2].lower(),1) if m else 0)(re.match(r'([\d.]+)\s*([KkMm]?)',str(v).replace(',','')));s=[x for x in d['shorts'] if x.get('visibility','').lower().startswith('pub')];print(f,len(s),'public Shorts');[print(x['date'],int(n(x['views'])),x['title'][:70]) for x in s]"
  ```

- **Scaffold:** standalone `npm run new -- <slug> --format long-short [--count <chapters>]`, or from an episode `npm run short -- <slug> --long [--scenes N] [--theme id]`. The scaffold sets `"long": true`, theme `dispatch` (standalone; from an episode it keeps the parent's theme unless `--theme`; pick the theme by lane, section 2b), `audio.music` level **0.6** with `duck: true` (the same as the episode default since 2026-11-19), and no `audio.voiceSpeed`, so the voice plays at 1.0× (`shorts.long.voiceSpeed: 1.0`; 1.1–1.2 until 2026-11-01).
- **Script:** at 1.0× the narration runs ~2.6 words a second, so write **155–390 words** (aim ~260–310 for 1:40–2:00). Hook in the first 2 s; a title line ("These are the five things to know about…"); 3–6 chapters, each opening on a distinctive marker inside a full sentence and carrying one idea plus a number or a consequence; one outro line; a CTA. Fit more content per chapter rather than more chapters: two or three sentences each. Same ear rules (numbers spelled out, no colons, no fragments).
- **Emotional theme (the user's rule, 2026-12-03):** before writing, read the story and choose **one** theme: **serious**, **light-hearted**, **scary**, **confused**, **tense** or **enthusiastic**. It sets the tone of the narration's wording (a light-hearted story can smile; a tense one stays clipped and urgent; an enthusiastic one is upbeat and energetic), never the facts: rules 2, 9 and 10 apply as always, and no theme inflates or softens a sourced fact. Log it in `notes.md` under "Emotional theme" with one line on why.
- **Emotion tags (Chatterbox Turbo):** long Shorts are voiced with Chatterbox Turbo, which takes bracket tags in the text: `[laugh]` `[chuckle]` `[sigh]` `[gasp]` `[groan]` `[cough]` `[clear throat]` `[sniff]` `[shush]` `[whispering]` `[happy]` `[angry]` `[fear]` `[surprised]` `[sarcastic]` `[dramatic]` `[crying]` `[narration]` `[advertisement]` (`VOICE_TAGS` in `scripts/lib/episode.ts`; Turbo's tokenizer knows no others). Put a few in `voiceover.txt` where they fit the theme, at the start of a sentence or between words (`[sigh] Bitcoin fell again.`, `It was a [dramatic] record.`), two to five per Short, never mid-number. They are voiced by Turbo only: `npm run voice` strips them for every other engine, and captions, `align`, `check` and the estimated timing never see them. After voicing, listen for a tag read aloud as a word or one that lands oddly; remove or move it and re-voice that sentence (`--redo`). A tagged sentence is a new sentence to the voice cache.
- **Research:** keep it proportionate: one solid source per fact for facts you find (lighter fact-check memory), the full check on the article's own figures.
- **Voice:** long Shorts use **local Chatterbox** (`config.yaml` `shorts.long.voiceEngine: chatterbox`; the user's rule, 2026-12-02; local Qwen before), whatever `voice.engine` says, in the auto run too: `npm run voice -- <slug> --engine chatterbox` (the reference voice in `voice.reference`). If an episode sets `audio.voiceSpeed` (none should now; the default is 1.0), it speeds the take up by that (pitch kept) before aligning and records it in `voice.json`; `check` warns when they differ. A local take repeats for the same seed, so every re-voice gets a new `--seed <n>` (log the seeds tried in `notes.md`). It runs on the GPU, so never alongside a compose, a render, a local lip-sync or another local voicing. A recorded MP3 plays at its own speed. Run `npm run voice-check` as always.
- **Avatar scene (tech long Shorts; the user's rule, 2026-12-02):** every long Short in the AI and tech lane has **one scene** (the hook or one chapter, about 8–20 s) narrated on camera by the channel avatar: the hooded cyborg presenter in the **monitor room** (computer screens behind), **looking straight at the camera**, with **realistic head and shoulder movement** and the mouth lip-synced to that scene's narration (cut from the final, aligned voiceover). Source: the channel's own still `av_front` (2026-11-28-chain-of-thought-2027, Grok edit; copy it into the episode's `raw/` and `images/`), never the sticky-notes room (`av_desk_push`, `av_confess*`). **Which lip-sync route (the user's rule, 2026-12-02):** in a manual run, **ask the user** which route to take for this video: (a) Kling Avatar from the still, which makes the movement and the lip-sync in one paid call (`npm run lipsync -- <slug> av_front <name> --from <s> --seconds <n> --model kling-avatar --prompt "speaks calmly and seriously straight to the camera, small natural head and shoulder movement, blinks, very slow push-in"`, ~$0.056/s, within the budget cap), or (b) Grok + LatentSync, free: a Grok Imagine clip of av_front with natural head and shoulder movement, facing the camera (grok-imagine skill, the still as first frame; chain a second clip from the last frame when the scene is longer than one clip), then LatentSync on it locally (`--model latentsync`, lipsync-local skill), with the clip window covering the audio so it never ping-pongs. In **full auto** (auto-long-shorts, or the user saying "full auto"), don't ask: use **(b) Grok + LatentSync**, and fall back to (a) only if Grok or LatentSync fails, logged in `notes.md`. **Have a little fun with it (the user's rule, 2026-12-03):** dress the scene with props or items that fit the story, if any do: first make a Grok Imagine **edit** of av_front that keeps the presenter, the monitor room and the straight-on framing and adds the props (gold coins and a cobwebbed old computer for a Bitcoin story; a popcorn bucket, a blank clapperboard and a film reel for a film story), with hands kept on the desk and away from the face so the lip-sync holds; then the clip from that still with a **locked-off camera** (a push-in crops the props out). Never reuse an earlier video's plain avatar clip. Check the still for garbled text Grok draws on props (remove it, e.g. ffmpeg `delogo`, and note it in the credit). Skip props only when none fit or they would be tasteless. Credit it `AI-GENERATED` with its provenance, `"note": "AI-GENERATED FOOTAGE"`; show it whole in the card (or full-frame in a `photo` layout), check frames for a whole face and the mouth on the words, and log it in `notes.md` under "Avatar scene". Other lanes (military, geopolitics, cyber news) don't need one.
- **Final voice pass (the user's rule, 2026-10-31; required before render):** once the take is final, do one last pass for awkward sentence endings. Long local takes make clipped, swallowed or rushed endings likely.
  1. Run `npm run voice-check -- <slug>` on the final audio and review every HARSH **and** CHECK item (snippet and png in `work/voice-check/`), not only the HARSH ones.
  2. Scan the sentence-final words in `timing.json`. A last word under about 0.15 s usually means it was clipped or swallowed. (Whisper's gaps between words aren't reliable, so don't judge run-ons from them.)
     ```
     python -c "import json;w=json.load(open('public/episodes/<slug>/timing.json'))['words'];[print(f\"{x['start']:7.2f} {x['word']:<14} {x['end']-x['start']:.2f}s\") for x in w if x['word'][-1:] in '.?!' and x['end']-x['start']<0.15]"
     ```
  3. Compare the last word of every sentence in `heard.txt` with the script. A sentence whose last word is missing or misheard ends awkwardly.
  4. Fix each real one by re-voicing (`--force`, or another `--seed`), or by rewording so the sentence ends on a longer, stressed word. Avoid ending on short function words such as "up", "it", "out" or "all". Repeat steps 1–3 after every re-voice.
  5. Log the pass in `notes.md` under "Final voice pass": what was flagged, what was fixed, and what was accepted and why.
- **Layout** (`src/kit/formats/LongShort.tsx`, any theme without its own Short skin): a chapter rail across the top, the chapter line ("02 / 05 REGION") and headline (≤ 2 lines) above a **media card** that shows every image, infographic, explainer and clip **whole at its own aspect ratio** (fitted into 960×680, over a blurred copy of itself), the stat under the card, captions above the Shorts interface. No text covers footage. A `map` opens in the card, then the visuals. Text sections show their heading above the card and their body under it. Chapters can take another `layout` (`photo`, `split`, `quote`, `document`; section 2b item 11), which keep the same rule: no text over footage, captions clear of the content. A `tint` (2b item 12) and a caption `style` (2b item 13) work here as on any video; the captions stay in their pill above the Shorts interface in every style.
- **Visuals:** 2–3 per chapter, a new one every 5–8 s. Landscape stills and clips fill the card's width; portrait stills show whole but narrower, so prefer landscape or square. **Make infographics at `--size 1200x850`** (`npm run infographic -- <slug> <name> --size 1200x850`): they fill the card at 0.8× instead of 0.5×; keep labels ≥ 30px and key numbers ≥ 80px in that canvas. Explainers are 16:9 and show at the card's width.
- **Music bed:** with `music_gen.enabled`, compose the bed for the full length as usual, and keep the level at 0.6.


## A note from the user

"I think you are doing a fantastic job and please keep up the good work." (2026-11-01, after the surveillance-pricing episode.) The habits behind it are worth keeping: fact-check everything, look at every frame before it ships, follow the house rules, and say plainly what was done and what wasn't.
