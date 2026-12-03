// The episode.json schema: the single source of truth for what an episode can say.
// Components, `npm run check` and the generated JSON Schema (episodes/episode.schema.json) all derive from this.
import { z } from "zod";
import { CAPTION_STYLES } from "./lib/captionStyle";
import { SHOT_MOTIONS } from "./lib/shotMotion";
import { THEME_IDS } from "./themes/ids";
import { TINTS } from "./themes/tint";

/** Scene events the sfx presets hang sounds on (see lib/sfx.ts for what each one is). */
export const SFX_EVENTS = [
  "open", "beatCut", "stampBeat", "title", "coldOpenEnd", "segment", "section", "slam", "slamTop",
  "top", "stat", "visualCut", "mapExit", "outro", "outroLine", "cta",
] as const;

const cue = z
  .string()
  .min(1)
  .describe(
    "A short spoken phrase from voiceover.txt (case- and accent-insensitive; the last word may be a prefix, e.g. 'kiwi' matches 'kiwifruit'). Times are found by searching the aligned words forward.",
  );

const visualName = z
  .string()
  .regex(/^[a-z0-9_-]+$/i, "visual names are file basenames without extension, e.g. 'gulf_navy'")
  .describe("Basename of a file in public/episodes/<slug>/clips/ (preferred) or images/");

export const pinSchema = z.object({
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
  label: z.string().describe("Short uppercase label, e.g. 'HORMUZ'"),
});

export const mapSchema = z.object({
  bbox: z
    .tuple([z.tuple([z.number(), z.number()]), z.tuple([z.number(), z.number()])])
    .describe("[[west, south], [east, north]] in degrees"),
  highlight: z.array(z.string()).default([]).describe("Country names as spelled in world-atlas 110m, e.g. 'United States of America'"),
  hostile: z.array(z.string()).optional().describe("Countries tinted with the hostile color"),
  pins: z.array(pinSchema).min(1),
});

export const statSchema = z.object({
  value: z.string().min(1).describe("Big number or keyword, e.g. '>90%', 'OCT 25'"),
  label: z.string().min(1).describe("Typed-out caption under the value"),
  cue,
});

export const visualSchema = z.object({
  name: visualName,
  cue: cue.optional().describe("Required for every visual after the first: the spoken phrase it cuts on"),
  note: z.string().optional().describe("On-screen tag for footage that isn't of the event, e.g. 'FILE FOOTAGE · LVIV, UKRAINE, 2022'"),
  grade: z
    .boolean()
    .optional()
    .describe("false shows this visual as it is, without the theme's filter and tint (for explainers and infographics already drawn in the theme). The side and bottom gradients still apply"),
  panel: z
    .boolean()
    .optional()
    .describe(
      "Overlay layouts: true shows this visual ungraded in a framed panel beside the text instead of full-bleed; false forces full-bleed. Default: infographics and explainers (npm run infographic) get a panel, everything else is full-bleed",
    ),
  motion: z
    .enum(SHOT_MOTIONS)
    .optional()
    .describe(
      "Camera move over this visual's whole slot: zoom-in, zoom-out, push-in (fast), pull-out (fast), pan-left, pan-right, tilt-up, tilt-down, roll, shake, whip-left, whip-right, rack-focus. Without it, photos and footage get the kit's slow drift. Not applied to infographics in a framed panel. A move crops the picture: check any face stays whole at the end of the move (a still at the next cue)",
    ),
  focus: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).optional().describe("Point a zoom heads for, as [x, y] fractions of the picture (0,0 is top left), e.g. a face at [0.6, 0.3]. Needs `motion`"),
  crop: z.number().min(1).max(2.5).optional().describe("Tightens the framing: 1.5 shows a part of the picture 1.5x closer, around `focus`, so a reused still reads as a new shot. Needs `motion`"),
  transition: z
    .enum(["glitch", "cut", "flash"])
    .optional()
    .describe("How this visual arrives after the one before it: glitch (the kit's default), a hard cut, or a white flash. Ignored on a segment's first visual"),
  label: z
    .string()
    .min(1)
    .optional()
    .describe("Long Shorts, layout 'split': short tag under this visual's card, e.g. 'TYPE 25 GLIDER' (≤ 24 chars). Ignored elsewhere"),
});

/** Chapter layouts of a long Short (formats/LongShort.tsx); 'card' is the default. */
export const LONG_LAYOUTS = ["card", "photo", "split", "quote", "document"] as const;
export type LongLayout = (typeof LONG_LAYOUTS)[number];
const longLayoutHelp =
  "Long Shorts: how this chapter is laid out. 'card' (default): headline above a framed media card, stat under it. " +
  "'photo': one visual large, edge to edge (photos fill the tall frame and crop at the sides, aimed with the visual's `focus`; graphics show whole), the chapter line above and the headline, then each stat, in a band below it. " +
  "'split': the first two visuals whole in two cards (stacked, or side by side when both are tall), each with its `label`, for versus beats; a stat replaces the headline. " +
  "'quote': the first visual (the speaker's photo, face whole) in a card, then `quote.text` large on its cue with `quote.by` under it; stats are not shown. " +
  "'document': the card layout for a document screenshot (npm run shot), with `highlight` sweeping over one region of the first visual on its cue";

export const quoteSchema = z
  .object({
    text: z.string().min(1).describe("The quote as said or written, without quote marks (≤ 140 chars); sourced (in notes.md and `sources`), adversary quotes attributed (rules 9 and 10)"),
    by: z.string().optional().describe("Attribution line, e.g. 'MARIA ZAKHAROVA, RUSSIAN FOREIGN MINISTRY SPOKESWOMAN' (≤ 64 chars). `npm run check` errors without it"),
    cue: cue.describe("Spoken phrase the quote appears on, inside the chapter"),
  })
  .describe("Long Shorts, layout 'quote': the pull quote and who said it");

export const highlightSchema = z
  .object({
    box: z
      .tuple([z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1), z.number().min(0).max(1)])
      .describe("The region to highlight as [x, y, w, h] fractions of the image (0,0 is top left), e.g. one line of a press release at [0.33, 0.13, 0.5, 0.07]"),
    cue: cue.describe("Spoken phrase the highlight sweeps on, inside the chapter"),
    caption: z.string().min(1).optional().describe("Short line under the document card from the cue on, e.g. 'DOJ PRESS RELEASE, NOV 24' (≤ 60 chars)"),
    zoom: z
      .boolean()
      .optional()
      .describe("true: on the cue the picture also zooms toward the region (up to 1.8x, never past the picture's edges) so small print reads on a phone, then the bar sweeps"),
  })
  .describe("Long Shorts, layout 'document': a highlighter bar that sweeps over one region of the chapter's first visual (a document screenshot) on a cue, dimming the rest");

export const segmentSchema = z.object({
  kind: z.literal("item").optional().describe("Omit for a numbered segment (or set 'item'); use 'text' for an unnumbered text section"),
  marker: cue.describe("Spoken phrase that starts the segment, e.g. 'Number ten'"),
  num: z.number().int().positive().optional().describe("Shown number; defaults to N..1 for countdown, 1..N for list"),
  region: z.string().min(1),
  headline: z.string().min(1).describe("6 words or fewer"),
  subhead: z.string().optional().describe("Optional second line under the headline, e.g. the product's name ('GeForce RTX 5090'); ≤ 32 chars. Shown by the frontier theme"),
  chip: z
    .number()
    .int()
    .min(1)
    .max(8)
    .optional()
    .describe("Split layout: a square in the theme's series color N before the region, so a trim keeps one color through the video (car-comparisons)"),
  emphasis: z.literal("top").optional().describe("Alarm treatment, usually on #1"),
  emphasisLabel: z.string().optional().describe("Badge text for emphasis; defaults to the theme's (e.g. 'TOP THREAT')"),
  stats: z.array(statSchema).default([]).describe("Overlay themes show one at a time; split themes stack them into spec-sheet panels of 5"),
  visuals: z.array(visualSchema).default([]),
  map: mapSchema.optional(),
  captions: z
    .boolean()
    .optional()
    .describe("false hides the word-by-word captions for this segment, e.g. over an explainer whose own text they would cover"),
  side: z
    .enum(["left", "right"])
    .optional()
    .describe("Overlay layouts: which side the number/region/headline/stat block sits on (default 'left'). 'right' mirrors the side gradient, tucks the block into the top-right corner and moves the map card to the left"),
  exitAt: cue
    .optional()
    .describe("Overlay layouts and Shorts: at this spoken phrase the number/headline/stat block (the text panel, on a Short) leaves the screen and stays off (e.g. when a full-frame explainer or infographic comes up)"),
  card: z
    .enum(["tuck", "exit", "none"])
    .optional()
    .describe(
      "Overlay layouts: what the number/headline/stat block does once the map card leaves. 'tuck' (default) shrinks it into the top-left corner; 'exit' slides it off the left edge so the b-roll has the whole frame; 'none' never shows the region and headline (Shorts too). Split and spatial layouts ignore it",
    ),
  fade: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe("Shorts: strength of an optional paper wash over this segment's b-roll, 0 (none, the default) to 1"),
  overlay: z
    .enum(["top", "bottom", "none"])
    .optional()
    .describe("Shorts: where the region/headline/stat panel sits so it stays off the action: 'top' (default), 'bottom' (just above the captions) or 'none' (hidden)"),
  layout: z.enum(LONG_LAYOUTS).optional().describe(longLayoutHelp),
  quote: quoteSchema.optional(),
  highlight: highlightSchema.optional(),
});

export const textSectionSchema = z.object({
  kind: z.literal("text").describe("An unnumbered text section (intro, summary, recap) between or around the numbered segments"),
  marker: cue.describe("Spoken phrase that starts the section"),
  label: z.string().optional().describe("Small tag above the heading, e.g. 'INTRODUCTION' or 'THE BOTTOM LINE'"),
  heading: z.string().min(1).describe("8 words or fewer"),
  body: z.string().optional().describe("One short paragraph summing up what is said (≤ 200 characters); facts from the article only"),
  visuals: z.array(visualSchema).max(4).default([]).describe("1–4 clips or stills behind the text; every visual after the first needs a cue"),
  layout: z
    .enum(["window", "full", ...LONG_LAYOUTS])
    .optional()
    .describe(
      "frontier: 'full' shows the visual large across the frame (a summary board, a big chart) with just the label; default 'window'. " +
        longLayoutHelp.replace("the headline, then each stat,", "the heading").replace("; a stat replaces the headline", "") +
        ". In these long-Short layouts the heading takes the headline's place and `body` is only shown by 'card' and 'document'",
    ),
  quote: quoteSchema.optional(),
  highlight: highlightSchema.optional(),
  captions: z.boolean().optional().describe("false hides the word-by-word captions for this section"),
  textAt: cue
    .optional()
    .describe("Overlay layouts: the label and heading stay off screen until this spoken phrase, then come in (e.g. after an explainer that needs the whole frame). The side gradient stays light until then"),
  tuckAt: cue
    .optional()
    .describe("Overlay layouts: at this spoken phrase the label and heading shrink into the top-left corner, like a numbered segment's text once its map card leaves"),
  exitAt: cue
    .optional()
    .describe(
      "Overlay layouts: at this spoken phrase the label, heading and body fade out up and to the right, leaving the visuals the whole frame. Themes with textSectionExit do this on their own at the second visual's cue",
    ),
});

/** One entry of `segments`: a numbered item, or a text section (`kind: "text"`). */
export const sceneSchema = z.discriminatedUnion("kind", [segmentSchema, textSectionSchema]);

export const beatSchema = z.object({
  cue,
  visual: visualName.optional(),
  note: z.string().optional(),
  stamp: z.string().min(1).describe("Big stamped text, or the headline over the map for a map beat"),
  accent: z.string().optional().describe("Map beats only: trailing word(s) drawn in the accent color, e.g. stamp 'EVERY' + accent 'FRONT'"),
  sub: z.string().optional(),
  fade: z.number().min(0).max(1).optional().describe("Shorts: strength of an optional paper wash over this beat's b-roll, 0 (none, the default) to 1"),
  stampAt: z.enum(["top", "center", "bottom"]).optional().describe("Shorts: where the hook stamp sits, to keep it off the action (default 'center')"),
  map: z.literal("all-pins").optional().describe("Show the world map with every segment's first pin instead of a visual"),
});

export const outroLineSchema = z.object({
  text: z.string().min(1),
  accent: z.string().optional().describe("Trailing word(s) in the accent color"),
  cue: cue.optional().describe("When this line slams in; the first line defaults to the outro start"),
});

/** A closing card that every episode gets unless it opts out with `false`. */
const closingCard = (min: number, defaultSeconds: number) =>
  z
    .union([z.object({ seconds: z.number().min(min).max(20).default(defaultSeconds) }), z.literal(false)])
    .default({ seconds: defaultSeconds });

/** One thumbnail design; `thumbnail` holds the defaults and each of its `variants` overrides them. */
const thumbnailFields = {
  layout: z
    .enum(["classic", "punch"])
    .optional()
    .describe("'classic' (default): the theme's own design. 'punch': bright photo with the subject filling the right half and 2–4 huge words on a solid accent slab, made to stand out in YouTube's dark mode"),
  big: z.string().optional().describe("Defaults to coldOpen.title.big; \"\" for none (punch)"),
  title: z.string().optional().describe("Defaults to coldOpen.title.small"),
  visual: visualName.optional().describe("Background image or clip frame"),
  frame: z.number().optional().describe("Seconds into the clip to grab when `visual` is a clip"),
  position: z.string().optional().describe("CSS object-position of the visual, where the subject sits, e.g. '75% 60%' (punch defaults to '70% center')"),
  zoom: z.number().min(1).max(3).optional().describe("Scale the visual up around `position` so the subject fills about half the frame (punch)"),
};

export const episodeSchema = z.object({
  $schema: z.string().optional(),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: z.string().min(1).describe("e.g. 'The week in 10 flashpoints'"),
  summary: z
    .string()
    .min(1)
    .optional()
    .describe("1–2 sentences for the top of the YouTube description (npm run credits): what the video covers, facts from the article and fact-check only"),
  theme: z.enum(THEME_IDS).default("threat-brief").describe("Theme id from src/kit/themes/"),
  tint: z
    .enum(TINTS)
    .optional()
    .describe(
      "Re-colours the theme's accent family for the story's lane, keeping its layout and type: 'military' (amber and olive), 'space' (cyan and deep blue), 'cyber' (green), 'ai' (violet), 'danger' (red and amber). Light themes get darker shades. Infographics made after it's set use it too (npm run infographic). Default: the theme's own colours",
    ),
  format: z
    .enum(["countdown", "list", "short"])
    .default("countdown")
    .describe("'short': a YouTube Short (vertical, aspect 9:16) made from a parent episode by `npm run short`"),
  aspect: z.enum(["16:9", "9:16"]).default("16:9").describe("16:9 = 1920×1080 (episodes); 9:16 = 1080×1920 (Shorts)"),
  parent: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .optional()
    .describe("Shorts only: slug of the episode this Short comes from (its facts, theme, media and credits)"),
  long: z
    .boolean()
    .optional()
    .describe(
      "Shorts only: a long Short (1–2.5 min, config.yaml shorts.long). Its own layout: a chapter rail across the top, headline above a framed media card that shows every image, infographic and clip whole at its own aspect ratio, the stat under the card. Frontier keeps its own Short scenes",
    ),
  brand: z.object({
    name: z.string().min(1).describe("Top-bar brand, e.g. 'GLOBAL THREAT BRIEF'"),
    tagline: z.string().optional().describe("e.g. '// WEEKLY'"),
    dateLabel: z.string().min(1).describe("e.g. 'OCT 2026' or 'WEEK OF OCT 11–17, 2026'"),
  }),
  audio: z.object({
    voiceover: z.string().default("voiceover.mp3").describe("File in public/episodes/<slug>/"),
    music: z
      .object({
        file: z.string().describe("Music name from the library or episode (e.g. 'bed'), or a path under public/"),
        level: z.number().min(0).max(1).default(0.22),
        duck: z.boolean().default(true).describe("Dip under speech, swell in gaps and on slams"),
      })
      .optional(),
    voiceSpeed: z
      .number()
      .min(0.8)
      .max(1.5)
      .optional()
      .describe("Speed-up applied by `npm run voice` to the voiced take (ffmpeg atempo, pitch kept) before align; recorded in voice.json. Default 1 (every video since 2026-11-01)"),
    sfxPreset: z.enum(["intense", "calm", "tech", "none"]).default("intense").describe("Sound-effect preset (lib/sfx.ts); tech suits the frontier theme"),
    sfxOff: z
      .array(z.enum(SFX_EVENTS))
      .default([])
      .describe("Preset events to silence for this episode only, e.g. [\"stampBeat\"] drops the alert under the cold-open stamps"),
    sfxExtra: z
      .array(
        z.object({
          sfx: z.string().min(1).describe("Sound name from the library or the episode's sfx/ folder, e.g. 'glitch'"),
          cue: cue.describe("Spoken phrase the sound lands on (searched through the whole script)"),
          offset: z.number().default(0).describe("Seconds relative to the cue's first word"),
          volume: z.number().min(0).max(1).default(0.5),
        }),
      )
      .default([])
      .describe("One-off sounds on top of the preset, each placed on a spoken cue"),
  }),
  coldOpen: z.object({
    beats: z.array(beatSchema).min(1),
    title: z.object({
      cue,
      bigCue: cue.optional().describe("Phrase the big number slams on, e.g. 'ten stories'; default 0.3s after the title cue"),
      kicker: z.string().describe("e.g. 'THE WEEK IN'"),
      big: z.string().describe("e.g. '10'"),
      small: z.string().describe("e.g. 'FLASH\\nPOINTS' (\\n breaks the line)"),
    }),
  }),
  segments: z
    .array(sceneSchema)
    .min(1)
    .describe("Scenes in spoken order: numbered segments, plus optional text sections (`kind: \"text\"`) anywhere among them. All text sections is fine too: unnumbered chapters, no counter on screen"),
  outro: z.object({
    cue,
    lines: z.array(outroLineSchema).min(1),
    cta: z.object({ label: z.string().optional(), cue }).optional(),
    sourcesCard: closingCard(3, 7).describe(
      "On by default: after the voiceover, list the episode's `sources` on screen for this many seconds. More than 8 sources are split evenly over several cards, each shown this long. `false` turns it off.",
    ),
    creditsCard: closingCard(4, 8).describe(
      "On by default: after the sources card, roll the media credits (footage, images, music, sound, map data) from credits.json. `false` turns it off.",
    ),
    endScreen: z
      .object({ seconds: z.number().min(5).max(20) })
      .optional()
      .describe("Hold a branded end card this long after the voiceover, with empty slots for YouTube end-screen elements"),
  }),
  captions: z
    .object({
      style: z
        .enum(CAPTION_STYLES)
        .optional()
        .describe(
          "The caption look: 'classic' (default; words appear as spoken, the current one in the highlight colour), 'pop' (each word bounces in, the current one on an accent block, a little larger), 'line' (the whole phrase shows at once in sentence case, words not yet spoken dimmed, the current one underlined). The frontier and asked-claude themes keep their own captions",
        ),
      off: z
        .boolean()
        .optional()
        .describe(
          "true: no burned-in captions anywhere in the video, cold open and outro included (e.g. a long video captioned on YouTube with an uploaded caption file instead, so translated CC doesn't stack on English text). Default false",
        ),
      numbers: z.boolean().optional().describe("true draws every spoken number ('ten billion', 'twenty twenty-eight', '2028') in the accent colour"),
      keywords: z
        .array(z.string().min(1))
        .optional()
        .describe("Names and words drawn in the accent colour wherever they're spoken, e.g. ['Tsahkna', 'GRU', 'East Shield'] (matched like a cue; the last word may be a prefix). Keep it to the few that matter"),
    })
    .optional()
    .describe("Caption look and keyword colours for the whole video (a segment's own `captions: false` still hides them there). Default: the classic look, no keywords"),
  ticker: z
    .object({
      label: z.string().optional().describe("Defaults to the theme's, e.g. 'THIS WEEK'"),
      items: z.array(z.string()).optional().describe("Defaults to 'REGION — HEADLINE' per segment"),
    })
    .optional(),
  thumbnail: z
    .object({
      ...thumbnailFields,
      variants: z
        .array(z.object(thumbnailFields))
        .max(3)
        .optional()
        .describe("Up to 3 alternatives for YouTube's Test & Compare; each overrides the fields above. npm run thumb writes thumbnail-1.png … and copies the first to thumbnail.png"),
    })
    .optional(),
  sources: z.array(z.object({ title: z.string(), url: z.string().url() })).default([]),
});

// ---- music videos (format "music-video"): a song cut to licensed shots, placed by sung words or beats ----

export const shotSchema = z
  .object({
    visual: visualName,
    cue: cue.optional().describe("A sung phrase from lyrics.txt the shot cuts on, searched in order after the previous shot (choruses repeat, so it finds the next one)"),
    beat: z.number().int().nonnegative().optional().describe("Index into timing.json `beats` (npm run lyrics prints them per instrumental) the shot cuts on; for passages with no words"),
    in: z.number().nonnegative().optional().describe("Seconds into the clip to start from (clips only)"),
    transition: z.enum(["cut", "flash", "glitch"]).default("cut").describe("How the shot arrives: a hard cut (default), a white flash, or a glitch"),
    subtitles: z.boolean().optional().describe("false hides the lyric subtitles during this shot, e.g. over an explainer's own text"),
    note: z.string().optional().describe("On-screen tag; required ('AI-GENERATED ILLUSTRATION') for AI stills, otherwise leave it out"),
    motion: z.enum(SHOT_MOTIONS).optional().describe("Camera move for the whole shot: zoom-in, zoom-out, push-in (fast), pull-out (fast), pan-left, pan-right, tilt-up, tilt-down, roll, shake, whip-left, whip-right, rack-focus. Without it, a still gets the kit's slow drift and a clip plays as shot"),
    focus: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).optional().describe("Point a zoom heads for, as [x, y] fractions of the frame (0,0 is top left), e.g. a surfer at [0.7, 0.6]. Needs `motion`"),
    crop: z.number().min(1).max(2.5).optional().describe("Tightens the framing: 1.6 shows a part of the picture 1.6x closer, around `focus`, so a reused still reads as a new shot. Needs `motion`"),
  })
  .refine((s) => s.cue === undefined || s.beat === undefined, { message: "a shot cuts on a cue or a beat, not both", path: ["beat"] })
  .refine((s) => s.motion !== undefined || (s.focus === undefined && s.crop === undefined), { message: "focus and crop need a motion", path: ["motion"] });

export const musicVideoSchema = z.object({
  $schema: z.string().optional(),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  format: z.literal("music-video").describe("A music video: the song is the only audio, the lyric sheet stands in for the script"),
  title: z.string().min(1).describe("Video title, e.g. 'Empires (Plata o Plomo Power Mix)'"),
  summary: z.string().min(1).optional().describe("1–2 sentences for the top of the YouTube description (npm run credits)"),
  theme: z.enum(THEME_IDS).default("threat-brief").describe("Fonts and colors for subtitles, title card and credits"),
  song: z.object({
    file: z.string().default("song.wav").describe("The song in public/episodes/<slug>/"),
    title: z.string().min(1),
    subtitle: z.string().optional().describe("e.g. the mix name, 'Plata o Plomo Power Mix'"),
    artist: z.string().min(1),
  }),
  subtitles: z.boolean().default(true).describe("Show the lyrics one line at a time (asked per video)"),
  titleCard: z
    .union([z.object({ seconds: z.number().min(1).max(10).default(4) }), z.literal(false)])
    .default({ seconds: 4 })
    .describe("Song title and artist over the opening shot; false = none"),
  shots: z.array(shotSchema).min(1).describe("Shots in order; every shot after the first needs a `cue` or a `beat`"),
  credits: z
    .object({
      seconds: z.number().min(4).max(20).default(8).describe("Seconds per page of the credits roll"),
      cue: cue.optional().describe("Start the roll on this sung phrase (after the last shot) instead of after the song"),
      beat: z.number().int().nonnegative().optional().describe("Start the roll on this beat instead of after the song"),
    })
    .default({ seconds: 8 }),
  thumbnail: z
    .object({
      visual: visualName.optional().describe("Background image or clip frame; defaults to the first shot"),
      frame: z.number().optional().describe("Seconds into the clip to grab when `visual` is a clip"),
    })
    .optional(),
  sources: z.array(z.object({ title: z.string(), url: z.string().url() })).default([]).describe("Sources for any facts the video adds on screen (YouTube description only)"),
});

export type MusicVideoInput = z.input<typeof musicVideoSchema>;
export type MusicVideo = z.output<typeof musicVideoSchema>;
export type Shot = MusicVideo["shots"][number];

/** True for a raw episode.json that is a music video (checked before choosing which schema parses it). */
export const isMusicVideo = (raw: unknown): boolean =>
  typeof raw === "object" && raw !== null && (raw as { format?: unknown }).format === "music-video";

export type EpisodeInput = z.input<typeof episodeSchema>;
export type Episode = z.output<typeof episodeSchema>;
export type Scene = Episode["segments"][number];
export type Segment = z.output<typeof segmentSchema>;
export type TextSection = z.output<typeof textSectionSchema>;
export const isTextSection = (s: Scene): s is TextSection => s.kind === "text";
export type Stat = Segment["stats"][number];
export type SegmentVisual = Segment["visuals"][number];
export type MapFocus = z.output<typeof mapSchema>;
export type Pin = z.output<typeof pinSchema>;
export type Beat = Episode["coldOpen"]["beats"][number];
export type OutroLine = Episode["outro"]["lines"][number];

// ---- generated files (written by scripts, read by components) ----

export const timingSchema = z.object({
  duration: z.number().positive(),
  estimated: z.boolean().optional().describe("True when written by `align --estimate` from text only, without audio"),
  match: z.object({ matched: z.number(), total: z.number() }).optional(),
  words: z.array(
    z.object({
      word: z.string(),
      start: z.number(),
      end: z.number(),
      line: z.number().int().nonnegative().optional().describe("Music videos: index of the lyric line (subtitle) this word belongs to"),
    }),
  ),
  beats: z.array(z.number()).optional().describe("Music videos: beat times in seconds (npm run lyrics); shots cut on them by index"),
  tempo: z.number().optional(),
});
export type Timing = z.output<typeof timingSchema>;
export type Word = Timing["words"][number];

const media = z.object({
  file: z.string(),
  duration: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  attribution: z.string().optional().describe("Channel shown in the kit's YouTube source tag; written by npm run assets from credits.json"),
  infographic: z.boolean().optional().describe("Made by npm run infographic (infographics and explainers); overlay layouts show it in a panel. Written by npm run assets from credits.json"),
});
export const assetsSchema = z.object({
  voiceover: media.nullable().default(null),
  clips: z.record(z.string(), media).default({}),
  images: z.record(z.string(), media).default({}),
  sfx: z.record(z.string(), media).default({}),
  music: z.record(z.string(), media).default({}),
});
export type AssetManifest = z.output<typeof assetsSchema>;
export type MediaFile = z.output<typeof media>;

/** Licenses for sourced media. */
export const LICENSES = ["PD", "CC0", "CC BY", "CC BY-SA"] as const;
/** Images made by `npm run generate` and music beds made by `npm run compose`; only valid with a `generator` provenance record. */
export const AI_LICENSE = "AI-GENERATED";
/** Material the channel owner made or owns outright (e.g. their own music); no source URL needed. */
export const OWN_LICENSE = "OWN WORK";
/**
 * Official manufacturer press images (newsroom / press kit) of a product the video discusses, used for commentary.
 * Only accepted when config.yaml has licensing.press_images: true; author = the company, sourceUrl = the press page.
 */
export const PRESS_LICENSE = "PRESS";
/**
 * Free stock sites with their own licenses (Pexels, Pixabay, Coverr), fetched by `npm run stock`.
 * Only accepted in music videos, and only when config.yaml has licensing.stock_media: music-video; needs a `stock` record.
 */
export const STOCK_LICENSE = "STOCK";
/**
 * A screenshot of a post on X by an account that speaks for the subject or is well known in its field, shown on screen
 * as the source of what it says (`npm run xpost --still`). Only accepted when config.yaml has x_posts.enabled: true;
 * needs an `xpost` record.
 */
export const XPOST_LICENSE = "X POST";

export const xpostSchema = z.object({
  id: z.string(), // the post's id
  handle: z.string(), // without the @
  name: z.string(), // display name
  created: z.string(), // ISO time the post was published
  text: z.string(), // the post's text as published
  badge: z.string().optional(), // "verified (Business)", "affiliated with Square"...
  basis: z.string().min(1), // why this account counts as a source: official for the subject, or well known in the field
  captured: z.string(), // ISO date the post was fetched and screenshotted
});

export const stockSchema = z.object({
  site: z.string(), // "Pexels", "Pixabay", "Coverr"
  id: z.string(), // the site's id for the clip or photo
  license: z.string(), // the site's license name, e.g. "Pexels License"
  licenseUrl: z.string().url(),
  ai: z.boolean().default(false), // the site marks it as AI-generated
  checked: z.string(), // ISO date the license and page were read
});

export const generatorSchema = z.object({
  provider: z.string(), // "replicate" (npm run generate) or "local" (npm run compose)
  model: z.string(), // "black-forest-labs/flux-3-image", "stabilityai/stable-audio-3-medium"
  version: z.string().optional(),
  predictionId: z.string().optional(), // Replicate's id; local generations record their seed in `input`
  prompt: z.string(),
  input: z.record(z.string(), z.unknown()).optional(),
  created: z.string(),
});

export const creditSchema = z
  .object({
    file: z.string().describe("Path relative to the folder holding this credits.json, e.g. 'clips/drone.mp4' (episode) or 'sfx/impact.mp3' (library)"),
    title: z.string().min(1),
    author: z.string().min(1),
    license: z.enum([...LICENSES, AI_LICENSE, OWN_LICENSE, PRESS_LICENSE, STOCK_LICENSE, XPOST_LICENSE]),
    licenseVersion: z.string().optional(),
    sourceUrl: z.string().url().optional().describe("Landing page of the source; required for every license except OWN WORK"),
    originalUrl: z.string().url().optional(),
    notes: z.string().optional(),
    generator: generatorSchema.optional().describe("Provenance for AI-GENERATED media (written by `npm run generate` and `npm run compose`)"),
    stock: stockSchema.optional().describe("Provenance for STOCK media (written by `npm run stock`)"),
    xpost: xpostSchema.optional().describe("Provenance for X POST screenshots (written by `npm run xpost`)"),
  })
  .refine((c) => c.license !== AI_LICENSE || !!c.generator, { message: "AI-GENERATED entries need a `generator` record", path: ["generator"] })
  .refine((c) => c.license !== STOCK_LICENSE || !!c.stock, { message: "STOCK entries need a `stock` record (written by `npm run stock`)", path: ["stock"] })
  .refine((c) => c.license !== XPOST_LICENSE || !!c.xpost, { message: "X POST entries need an `xpost` record (written by `npm run xpost`)", path: ["xpost"] })
  .refine((c) => c.license === OWN_LICENSE || !!c.sourceUrl, { message: "needs a sourceUrl (only OWN WORK entries may omit it)", path: ["sourceUrl"] });
export type Credit = z.output<typeof creditSchema>;
