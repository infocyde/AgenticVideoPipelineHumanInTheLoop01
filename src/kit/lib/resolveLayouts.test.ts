// The long-Short chapter layouts in the resolver (quote and highlight cues, split's optional second cue, photo's focus)
// and in npm run check (longLayoutIssues).
import assert from "node:assert/strict";
import { test } from "node:test";
import { longLayoutIssues } from "../../../scripts/lib/check.ts";
import { assetsSchema, episodeSchema, type EpisodeInput } from "../schema.ts";
import { resolveEpisode } from "./resolve.ts";

const SCRIPT =
  "Big news today. These are the two things to know. First the minister said nobody is above the law and the press release says convicted on ten counts. " +
  "Second the two missiles compared side by side tell the story. Tell us in the comments.";
const timing = () => {
  const words = SCRIPT.split(" ").map((word, i) => ({ word, start: i * 0.5, end: i * 0.5 + 0.4 }));
  return { duration: words.length * 0.5 + 1, words };
};
const assets = () => {
  const a = assetsSchema.parse({});
  for (const n of ["a", "b", "c"]) a.images[n] = { file: `episodes/x/images/${n}.jpg`, width: 1600, height: 900 };
  return a;
};
const episode = (segments: EpisodeInput["segments"], long = true) =>
  episodeSchema.parse({
    slug: "x",
    title: "X",
    format: "short",
    aspect: "9:16",
    long,
    theme: "dispatch",
    brand: { name: "X", dateLabel: "NOV 2026" },
    audio: {},
    coldOpen: { beats: [{ cue: "Big news", stamp: "BIG", visual: "a" }], title: { cue: "These are", kicker: "K", big: "2", small: "THINGS" } },
    segments,
    outro: { cue: "Tell us", lines: [{ text: "TELL US" }] },
    sources: [{ title: "S", url: "https://example.com" }],
  });
const seg = (o: Record<string, unknown>) => ({ marker: "First the minister", region: "R", headline: "H", visuals: [{ name: "a" }], ...o });
const seg2 = { marker: "Second the two", region: "R2", headline: "H2", visuals: [{ name: "b" }] };
const resolve = (segments: EpisodeInput["segments"], long = true) => resolveEpisode(episode(segments, long), timing(), assets());
const errors = (t: ReturnType<typeof resolve>) => t.issues.filter((i) => i.level === "error");

test("quote and highlight cues resolve inside their chapter", () => {
  const t = resolve([
    seg({ layout: "quote", quote: { text: "Nobody is above the law", by: "THE MINISTER", cue: "nobody is above" }, highlight: { box: [0.1, 0.1, 0.5, 0.1], cue: "convicted on ten" } }),
    seg2,
  ]);
  assert.deepEqual(errors(t), []);
  const s = t.segments[0];
  const at = (w: string) => SCRIPT.split(" ").indexOf(w) * 0.5;
  assert.equal(s.quoteAt, at("nobody"));
  assert.equal(s.highlightAt, at("convicted"));
  // Not found inside the chapter: an error.
  const bad = resolve([seg({ quote: { text: "Q", by: "B", cue: "the two missiles" } }), seg2]);
  assert.ok(errors(bad).some((e) => e.where === "segments[0].quote.cue"));
});

test("split: the second visual may come without a cue (both cards at once), only in a long Short's split chapter", () => {
  const visuals = [{ name: "a" }, { name: "b" }];
  const ok = resolve([seg({ layout: "split", visuals }), seg2]);
  assert.deepEqual(errors(ok), []);
  assert.equal(ok.segments[0].visuals[1].at, ok.segments[0].start);
  const card = resolve([seg({ visuals }), seg2]);
  assert.ok(errors(card).some((e) => e.where === "segments[0].visuals[1].cue"));
  const notLong = resolve([seg({ layout: "split", visuals }), seg2], false);
  assert.ok(errors(notLong).some((e) => e.where === "segments[0].visuals[1].cue"));
});

test("photo: focus aims the crop without a motion; crop still needs one", () => {
  assert.deepEqual(errors(resolve([seg({ layout: "photo", visuals: [{ name: "a", focus: [0.6, 0.3] }] }), seg2])), []);
  assert.equal(errors(resolve([seg({ visuals: [{ name: "a", focus: [0.6, 0.3] }] }), seg2])).length, 1);
  assert.equal(errors(resolve([seg({ layout: "photo", visuals: [{ name: "a", crop: 1.4 }] }), seg2])).length, 1);
});

test("labels resolve onto the visuals", () => {
  const t = resolve([seg({ layout: "split", visuals: [{ name: "a", label: "LEFT" }, { name: "b", label: "RIGHT", cue: "convicted" }] }), seg2]);
  assert.deepEqual(
    t.segments[0].visuals.map((v) => v.label),
    ["LEFT", "RIGHT"],
  );
});

const issuesFor = (o: Record<string, unknown>, long = true) => longLayoutIssues(episode([seg(o), seg2], long).segments[0], "segments[0]", long, "overlay");
const has = (list: ReturnType<typeof issuesFor>, level: "error" | "warning", where: string) => list.some((i) => i.level === level && i.where === where);

test("check: a quote chapter needs its quote and attribution, within the limits", () => {
  assert.ok(has(issuesFor({ layout: "quote" }), "error", "segments[0].quote"));
  assert.ok(has(issuesFor({ layout: "quote", quote: { text: "Q", cue: "nobody" } }), "error", "segments[0].quote.by"));
  assert.ok(has(issuesFor({ layout: "quote", quote: { text: "x".repeat(141), by: "B", cue: "nobody" } }), "error", "segments[0].quote.text"));
  assert.ok(has(issuesFor({ layout: "quote", quote: { text: "Q", by: "B".repeat(65), cue: "nobody" } }), "error", "segments[0].quote.by"));
  assert.ok(has(issuesFor({ layout: "quote", quote: { text: "“Q”", by: "B", cue: "nobody" } }), "warning", "segments[0].quote.text"));
  assert.deepEqual(
    issuesFor({ layout: "quote", quote: { text: "Nobody is above the law", by: "THE MINISTER", cue: "nobody" } }).filter((i) => i.level === "error"),
    [],
  );
});

test("check: split needs two visuals; document regions stay on the picture; layouts outside long Shorts are ignored", () => {
  assert.ok(has(issuesFor({ layout: "split" }), "error", "segments[0].visuals"));
  assert.ok(has(issuesFor({ layout: "split", visuals: [{ name: "a", label: "X".repeat(25) }, { name: "b" }] }), "error", "segments[0].visuals[0].label"));
  assert.ok(has(issuesFor({ layout: "split", visuals: [{ name: "a" }, { name: "b" }, { name: "c", cue: "convicted" }] }), "warning", "segments[0].visuals"));
  assert.ok(has(issuesFor({ layout: "document", highlight: { box: [0.6, 0.1, 0.5, 0.1], cue: "convicted" } }), "error", "segments[0].highlight.box"));
  assert.ok(has(issuesFor({ layout: "document" }), "warning", "segments[0].highlight"));
  assert.ok(has(issuesFor({ layout: "photo" }, false), "warning", "segments[0].layout"));
  assert.ok(has(issuesFor({ quote: { text: "Q", by: "B", cue: "nobody" } }), "warning", "segments[0].quote"));
  assert.deepEqual(issuesFor({}), []);
});
