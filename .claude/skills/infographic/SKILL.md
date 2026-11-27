---
name: infographic
description: Make an animated infographic (bar comparison, big number, timeline, ranked list, versus card, proportion grid, range/route map, globe with orbits, scale comparison) as b-roll for a Brief Kit episode, in the episode's theme. Use when a segment's point is a number or a comparison that footage can't show, when licensed footage is missing for a data-heavy beat, or when the user asks for an infographic, chart or data graphic.
---

# Infographic

You write one self-contained HTML page per graphic, and `npm run infographic` renders it frame by frame into a clip (or a still) in the episode's theme. The output is ordinary b-roll: a file in `clips/` or `images/` with a `credits.json` entry, used by name in `visuals`. Nothing in the kit's code changes, so it's allowed under CLAUDE.md rule 1.

## When to use one

- The beat is a number, a comparison, a trend or a sequence (ranges, costs, counts, dates), and a chart shows it better than file footage.
- Licensed footage is missing or a poor stand-in for a data-heavy beat. Prefer an infographic to an AI still when the point is a figure.
- Don't repeat the segment's on-screen stats one-for-one. The stats panel already shows those; the infographic should *compare* (this system vs others, then vs now, share of a total).

## Rules

1. **Facts:** every number, label and date must be in the script or the fact-check log in `notes.md` (CLAUDE.md rule 2). Round the same way the narration does. Put the sources in `<meta name="sources" content="…">` and in a small source line on the graphic.
2. **Theme, not hard-coded style:** use the injected CSS variables for every color and font. Never name a font or write a hex color in the page. The variables carry the episode's lane `tint` when it has one (`--tint <lane>` or `--tint none` overrides), so a graphic made before the tint was set needs re-rendering.
3. **Safe area:** keep everything inside `left/right 200px, top/bottom 120px` of the 1920×1080 page. The kit zooms b-roll up to 1.18× and drifts it 30px.
4. **Legible at half size:** in split-layout themes (`military-comparisons`, `erotic`) and in `frontier` (a floating window) the clip plays in a frame about 1040–1060px wide. Body text ≥ 40px, values ≥ 64px, at most ~6 rows or items, one idea per graphic.
5. **Long Shorts:** render with `--size 1200x850` (the page gets `window.BK.width/height`); lay the graphic out for that canvas (labels ≥ 30px, key numbers ≥ 80px), not for 1920×1080.
6. **Animate early, then hold:** finish the motion by ~3 s, then hold the finished state. Make the clip **longer than its slot** (default `--seconds 12`). A shorter clip gets slowed to as little as half speed and then loops, which replays the animation.
7. **Frame-accurate motion only:** use CSS animations/transitions or the Web Animations API (the renderer pauses and seeks them), and/or define `window.bkSeek(ms)` to draw from the time directly (counters, bar widths, SVG line drawing). No `requestAnimationFrame`, `setTimeout`, `setInterval` or `Date.now()` for motion.
8. **Self-contained:** no external scripts, and no images unless they're licensed media already credited for this episode. Local files next to the HTML resolve relative to `episodes/<slug>/infographics/`. The one exception is map data: `<meta name="bk-geo" content="countries-50m">` (or `countries-110m`, `land-50m`, `land-110m`) makes the renderer inline the repo's own d3-geo, topojson-client and Natural Earth outlines (world-atlas, public domain) as `window.d3`, `window.topojson` and `window.BK_GEO["countries-50m"]`. No network is needed; country names are spelled as in world-atlas, like the kit's maps.

## Theme variables (injected)

| Variable | Use |
|---|---|
| `--bg` `--panel` `--line` | page background, cards/tracks, hairlines |
| `--text` `--dim` | main text, secondary text and source lines |
| `--accent` | the one thing to look at: the top item, the key bar, kicker rules |
| `--highlight` | values and normal bars |
| `--on-accent` | text on an accent fill |
| `--hostile` `--ally` `--land` | map-style categories (opposing side / own side / neutral) |
| `--accent-deep` | dark tint for large fills |
| `--land-edge` `--graticule` `--ally-fill` `--hostile-fill` `--pin` `--map-label` `--map-halo` | the rest of the theme's map palette: country borders, grid lines, the translucent fills for marked countries, pins, map text and its halo |
| `--series-1` … `--series-8` | categorical colors (car-comparisons: one per trim, matching the segment `chip`); themes without their own fall back to accent, highlight, hostile, ally, text… |
| `--font-display` | big numbers and headings |
| `--font-mono` | kickers, labels, source lines (tracked uppercase) |
| `--font-body` | row labels, short text |
| `--text-shadow` `--accent-glow` | the theme's shadow and glow (`text-shadow` / `box-shadow`) |

`window.BK` holds `{ theme, brand, seconds, fps, width, height }`.

## Steps

1. Decide the graphic and its data from the script, and pick the segment and cue where it plays.
2. Copy the template:
   ```
   episodes/<slug>/infographics/<name>.html   ← .claude/skills/infographic/template.html
   ```
   Replace the EXAMPLE DATA, `<title>`, `<meta name="sources">` and the source line. Adapt the layout using the patterns below.
3. Render:
   ```
   npm run infographic -- <slug> <name>                 # clips/<name>.mp4, 12 s
   npm run infographic -- <slug> <name> --seconds 16    # for a long slot
   npm run infographic -- <slug> <name> --still         # images/<name>.png (gets the kit's Ken Burns drift)
   npm run infographic -- <slug> <name> --open          # only build the page, to open it in a browser
   ```
   Re-render with `--force`. The credit (`OWN WORK`, with the data sources in the notes) and `assets.json` are written for you.
4. **Look at it.** For a still, Read the PNG. For a clip, pull frames: `ffmpeg -v error -ss 1 -i public/episodes/<slug>/clips/<name>.mp4 -frames:v 1 episodes/<slug>/work/stills/<name>-1s.png`, plus one near the end. Check the numbers against the script, clipping at the safe area, wrapping, and contrast.
5. Use it: `{ "name": "<name>", "cue": "<spoken phrase>" }` in the segment's `visuals`. It needs no `note`. In overlay layouts (numbered segments and text sections) the kit shows infographics and explainers ungraded in a framed panel beside the text, not full-bleed (`npm run assets` marks them from their credit); `"panel": false` on the visual forces full-bleed. In a text section, put footage first and the infographic second: in themes with `textSectionAutoExit` (threat-brief) the heading fades out up and to the right on the second visual and the panel moves to the centre.
6. Log it in `notes.md` (which beat, which figures, which sources).

## Patterns

Each is a small change to the template. Keep the template's `.safe`, `.kicker`, `h1` and `.source`.

- **Bar comparison** (the template): 2–6 rows, the subject as `top: true`. Sort by value unless the order means something (chronology).
- **Big number:** one huge value in `--font-display` at 260–360px in `--accent`, a one-line label under it in `--font-mono`. Count it up in `bkSeek` with the template's `ease`. Good for "1.5 MILLION" or "$193,000".
- **Versus card:** two columns split by a hairline (`--line`), each with a name, then 3–4 matching spec rows (label `--dim` / value `--highlight`). Highlight the winning value of each row in `--accent`. Reveal the rows with a staggered `rise`.
- **Timeline:** a horizontal rule across the safe area with 3–6 dots. Draw the rule in `bkSeek` (width 0→100%), then pop each dot and its date (`--font-display`) and a two-to-four-word caption (`--font-body`) as the line reaches it.
- **Ranked list:** 3–6 rows with a big rank number (`--font-display`, `--accent` for #1), a name and one value. Stagger the rows 150–200 ms apart.
- **Proportion grid:** a 10×10 grid of squares (`--panel`), filling N of them with `--highlight` in sequence for "N in 100" or "N percent". Fill in `bkSeek`: `i < Math.round(ease(t) * N)`.
- **Line trend:** an inline SVG `<path>` with `stroke-dasharray`/`stroke-dashoffset` set from `bkSeek`, axis labels in `--font-mono`, the last point labelled with its value. At most 8 points; label the start and end values and skip the gridlines.

### Maps, globe and scale (templates of their own)

These three break up the bar, timeline and versus cards (`new-episode` 2b item 9). Each is a full template in this folder: copy it to `episodes/<slug>/infographics/<name>.html`, replace everything in its **EXAMPLE DATA** block plus `<title>`, `<meta name="sources">` and the source line, and render as usual (`--size 1200x850` for long Shorts). They fit themselves to the canvas and the theme's fonts, and they warn (as `page:` lines in the render output) when the data doesn't add up. Read the still: a crowded map still needs fewer pins.

- **Range map** (`range-map.html`): a region with range rings and/or route lines, labelled pins, a scale bar. Use it when the point is where something can reach or how far apart two places are.
  - `MAP.bounds` is the area that must show (`[[west, south], [east, north]]`); the map fills out around it. `projection` is `"mercator"` (default) or `"azimuthal"` (true distances from the bounds' centre). `ally` / `hostile` colour countries in the theme's two map colours.
  - `PINS` (name, `[lon, lat]`, kind), at most ~6 on a long Short. `RINGS` take a pin name or coordinates, a `km` radius and a `label`; `key: true` makes the label the big number. `ROUTES` go from/to pins, `style: "geodesic"` (great circle) or `"arc"` (a raised flight-path curve).
  - **To scale:** each ring is the set of points exactly `km` away along the Earth's surface (`d3.geoCircle`, 6,371 km sphere, then projected), so it's true in any projection, at any latitude, even when Mercator draws it as an oval. The page warns if a ring's label isn't its `km` (2%), or a route's label is more than 15% off the great-circle distance (`check: false` for a road or sea-lane distance). The scale bar is measured at the map's centre.
  - Labels place themselves away from pins, lines and each other; place names (`areas`) are dropped when there's no clear spot for them.
- **Globe** (`globe.html`): an orthographic globe that turns from `from` to `to` (`[lon, lat]`) over about 4 s and stops, with pins, optional `ally`/`hostile` countries, orbit shells and 1–3 key numbers (`STATS`) beside it. Use it for space stories and for "where in the world" openers.
  - `ORBITS`: `altKm`, `inclination`, `planes` × `perPlane` dots, `lapSeconds`. Altitude is to scale (ring radius = Earth radius + altitude). A GEO ring (35,786 km) shrinks the Earth to a speck, which is true; to show LEO and GEO together, set `ALT_SCALE` > 1 and the source line says "ALTITUDE NOT TO SCALE" by itself.
  - The dots are illustrative, not one per satellite, and they don't move at real speed. The real count goes in `STATS` and the narration.
- **Scale comparison** (`scale-compare.html`): a huge ratio made visible ("UP TO 1,000,000 AUTHORIZED" vs "ABOUT 11,000 IN ORBIT TODAY"). The big value fills the field, the small one is a highlighted block in its corner, both count up, then a magnifier grows out of the small block (the zoom-in moment) with its zoom factor on screen.
  - `mode: "dots"`: every dot is worth `unit` ("EACH DOT = 1,000" is shown); both values must be whole numbers of dots (the page warns at 2% off) and at most ~3,000 dots. Use it when the small value is part of the big one.
  - `mode: "area"`: square areas proportional to the values (side = √value, never side ∝ value), for any two values; the small square may be under a pixel and is still drawn to scale, the magnifier shows it. During the count-up the area grows with the number on screen, so every frame is to scale.
  - `display` is the text exactly as narrated ("~11,000"); a plain number counts up, anything else ("1 MILLION") just appears. A `ratio` line only if the narration says it.

## Signature: the headline check

"WHAT THE HEADLINES GOT WRONG" is the channel's recurring card for debunk stories (the user's list, 2026-11-27). Its layout, kicker ("HEADLINE CHECK · <brand>") and title never change, so viewers learn to recognise it. Only the claims change. Colours and fonts follow the episode's theme.

- **When:** whenever the fact-check corrected the premise of viral headlines or videos about the story (it went viral as X, the record says Y). Use it in the chapter where the narration walks through the corrections, or as the last chapter's visual.
- **Make it:** copy `.claude/skills/infographic/headline-check.html` to `episodes/<slug>/infographics/headline_check.html` and edit `CLAIMS`, `<meta name="sources">` and the source line. Render with `npm run infographic -- <slug> headline_check` (add `--size 1200x850` for long Shorts, and `--seconds` ≥ 2.5 + 1.6 × the number of claims + 4 for a hold). Don't restyle it: the sameness is the point.
- **Claims:** 1–3. Each is a paraphrase of what the viral headlines or videos said, in neutral words, about 12 words at most, never an outlet's or a channel's headline quoted word for word.
- **Verdict:** one of `WRONG`, `MISLEADING`, `UNPROVEN` or `MIXED UP`.
- **Fact (the "record"):** from the fact-check in `notes.md`, in plain words (memory: plain language for technical topics), and also said in the narration.
- **One standard (rule 9):** any side's viral claim can be checked (a US or allied claim as readily as an adversary's), and the same verdict words apply to all.
- **Fit:** the card fits itself. It sizes the verdict column to the widest stamp, and if a wide theme font overflows, it steps the type down, never below 30px for claims or 80px for the title. Tested in military, clean-light, blackout (1200x850) and frontier (1920x1080). Still, Read the still: three long claims in a wide font get tight.
- **Log it** in `notes.md` like any infographic, with each claim's fact-check row.

For an illustrated, styled piece (manga, tactical HUD) that explains a mechanism rather than charting a number, use the **explainer** skill instead. It renders through the same `npm run infographic`.

For chart-design judgement (which form fits the data, how to label, and keeping one accent per graphic), the `dataviz` skill applies too. Ignore its palette and use the theme variables.
