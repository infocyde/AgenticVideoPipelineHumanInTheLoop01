# To-do: make the videos look less templated

The user's list, 2026-11-27. The goal is to make episodes, long Shorts and Shorts look less like one template stamped out. Recent videos mostly used `dispatch`, and the long Shorts mostly said "These are the four things to know…". This also lowers the risk under YouTube's "inauthentic content" (formerly "repetitious content") monetization policy.

Items 1–5 are producer practices, written into the skills. Items 6–10 and the bigger ideas are kit (code) changes.

## Now (items 1–6)

- [x] **1. Vary the script shape.** Rotate shapes (things to know, myth vs fact, countdown of numbers, timeline, one big question, said vs document) instead of always using "N things to know". Vary the title line, the chapter count (2–6) and the closing/CTA line. Check the last few long Shorts and don't repeat their shape.
- [x] **2. Rotate themes by lane.** Military goes to `military`, AI/tech to `frontier`, cyber to `threat-brief` or `blackout`, space to `frontier`, and `dispatch` only for general news and politics. Don't use the same theme for 3 long Shorts in a row.
- [x] **3. Show the actual documents.** When the story rests on a public-domain or CC primary document (an FCC order, an Army release, a court filing, a Wikipedia infobox), screenshot it with `npm run shot` and show it on its beat.
- [x] **4. One illustrated explainer per long Short** on its "how it works" beat, when it has one.
- [x] **5. Custom sounds per episode.** One `npm run sfx` sound per video that fits the subject (a radar ping for missiles, a data chirp for space), instead of only library sounds.
- [x] **6. Camera moves for news videos (kit).** Bring the music-video shot motions (zoom-in/out, push-in, pull-out, pan, tilt, whip, rack-focus, plus focus/crop) and transitions (cut, flash, glitch) to episode, Short and long-Short visuals as optional fields. Faces must stay in frame as cropped (the face rule), checked with a still.

Done 2026-11-27: items 1–5 are in `new-episode` section 2b (and auto-long-shorts step 6). Item 6 is in the kit: `motion`, `focus`, `crop` and `transition` on any episode visual, tested on a long Short and a 16:9 episode.

**Pause here for the user's review before 7.**

## Later (kit changes)

- [x] **7. Long-Short chapter layouts.**
  - A full-height photo moment, with text kept outside the footage (cold-open-in-panel rule).
  - A split comparison (two photos side by side).
  - A quote card for named people (big quote text plus their photo; adversary quotes attributed, rule 10).
  - A document card with a highlighted line.
  - **Done 2026-11-27:** `"layout": "photo" | "split" | "quote" | "document"` on a long Short's segment or text section (default `card`, unchanged), with `quote`, `highlight` (box, cue, caption, zoom) and a visual's `label`; `check` limits and errors; tested on estonia-border and huawei-convicted copies (`episodes/2026-11-24-estonia-border/work/kit-tests/layouts-*`); `new-episode` 2b item 11.
- [x] **8. Colors per lane.** Keep `dispatch`'s layout but tint it per lane: olive and amber for military, deep blue and cyan for space, green for cyber.
  - **Done 2026-11-27:** `"tint": "military" | "space" | "cyber" | "ai" | "danger"` on any episode or Short (`src/kit/themes/tint.ts`), re-colouring the accent family wherever the theme uses it, with darker shades on light themes (contrast tested for every theme × tint); `npm run infographic` and `npm run short` carry it; stills in `episodes/2026-11-24-estonia-border/work/kit-tests/tints-*`; `new-episode` 2b item 12.
- [x] **9. Caption styles.** Two or three looks (word-pop vs full line), with the key number or name highlighted in the accent color.
  - **Done 2026-11-27:** `"captions": { "style": "classic" | "pop" | "line", "numbers": true, "keywords": [...] }` on any episode or Short (`src/kit/lib/captionStyle.ts`, `components/Chrome.tsx`); default unchanged (pixel-identical stills); `check` warns about unspoken keywords; tested on estonia-border (long Short) and us-drones (16:9) in `episodes/2026-11-24-estonia-border/work/kit-tests/captions-*`; `new-episode` 2b item 13.
- [x] **10. New infographic types.** Animated route and range maps, a globe for space stories, scale comparisons (for example, a million satellites next to Starlink's 11,000).
  - **Done 2026-11-27:** `range-map.html`, `globe.html` and `scale-compare.html` in `.claude/skills/infographic/` (real Natural Earth outlines inlined by `npm run infographic` via `<meta name="bk-geo">`, rings and areas to scale), tested in military, dispatch, frontier and clean-light at both sizes; the skill's "Patterns" and `new-episode` 2b item 9.

## Bigger ideas

- [x] **Grok Imagine or Blender flyovers** for scenes no photo exists of (terrain, satellites in orbit). They carry an "AI-GENERATED FOOTAGE" note and follow the AI rules in CLAUDE.md rule 3.
  - **Built 2026-11-27:** `config.yaml` `flyovers:` (`blender.enabled`, `grok_imagine.enabled`, both on at the user's request; `max_per_video: 2`), and `npm run flyover-check`, which is run before every flyover: it checks the switches, that Blender runs (5.2.3 found) and that the blender-previz skill is installed. Grok's sign-in is checked at grok.com/imagine (signed in, prompt box present). Procedure: `new-episode` 2b item 10, plus the CLAUDE.md commands list.
  - **Tested:** a 6 s 1280x720 low-poly EEVEE snowy-forest flyby rendered in 3 min 8 s (`episodes/2026-11-27-japan-india-hypersonic/work/previz/snow-hills-test/`, test only, not in the video). The camera brushes a tree mid-path, so real scenes need `clear` lanes. Not yet run end to end: the Grok leg (Blender frame -> finished still -> clip).
- [x] **A recurring signature segment** viewers recognize, such as a closing "What the headlines got wrong" card on debunk stories.
  - **Done 2026-11-27:** `.claude/skills/infographic/headline-check.html`, "WHAT THE HEADLINES GOT WRONG" (claim struck through, verdict stamp, the record), in every theme and at both sizes. Rules are in the infographic skill ("Signature: the headline check") and `new-episode` 2b item 8.
  - **Fixed 2026-11-27:** the card now refits each time a font face finishes loading, not once (fonts could read "loaded" before the theme's fonts were requested). Re-tested in military, clean-light and frontier at 1200x850.
