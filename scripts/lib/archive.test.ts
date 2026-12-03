import assert from "node:assert/strict";
import { test } from "node:test";
import { compareZip, groupSlugs, keepLocally, parse7zList, recycleUnits } from "./archive.ts";

test("small text files stay; media, work files and voice caches go", () => {
  assert.equal(keepLocally("episodes/a/episode.json", 30_000), true);
  assert.equal(keepLocally("episodes/a/notes.md", 20_000), true);
  assert.equal(keepLocally("episodes/a/infographics/bars.html", 8_000), true);
  assert.equal(keepLocally("episodes/a/raw/xpost/123/post.json", 2_000), true);
  assert.equal(keepLocally("public/episodes/a/timing.json", 112_000), true);
  assert.equal(keepLocally("out/a/upload.json", 8_000), true);
  assert.equal(keepLocally("episodes/a/render.log", 900_000), false);
  assert.equal(keepLocally("episodes/a/work/storyboard.html", 5_000), false);
  assert.equal(keepLocally("episodes/a/raw/f22/clip.mp4", 80e6), false);
  assert.equal(keepLocally("episodes/a/raw/page/page.html", 3e6), false); // big text goes too
  assert.equal(keepLocally("public/episodes/a/voiceover.mp3", 6e6), false);
  assert.equal(keepLocally("out/a/youtube.mp4", 3e8), false);
  assert.equal(keepLocally("out/a/thumbnail.png", 7e5), false);
  assert.equal(keepLocally("out/a/voice-cache/s1.json", 100), false);
});

test("an episode and its Shorts (and Shorts of Shorts) are one group; orphans are their own", () => {
  const parents: Record<string, string> = { "e-short1": "e", "e-short2": "e", "e-short1-cut": "e-short1", "o-short1": "missing" };
  const g = groupSlugs(["e", "e-short1", "e-short2", "e-short1-cut", "o-short1", "z"], (s) => parents[s]);
  assert.deepEqual(g.get("e"), ["e", "e-short1", "e-short1-cut", "e-short2"]);
  assert.deepEqual(g.get("o-short1"), ["o-short1"]);
  assert.deepEqual(g.get("z"), ["z"]);
  assert.equal(g.size, 3);
});

test("whole folders without kept files go to the Recycle Bin as one item; roots never go", () => {
  const roots = ["episodes/a", "public/episodes/a", "out/a"];
  const keep = ["episodes/a/episode.json", "episodes/a/raw/x/meta.json", "public/episodes/a/timing.json"];
  const drop = [
    "episodes/a/work/s/1.png", "episodes/a/work/sheet.jpg", "episodes/a/render.log",
    "episodes/a/raw/x/clip.mp4", "episodes/a/raw/y/a.mp4", "episodes/a/raw/y/b.mp4",
    "public/episodes/a/clips/c.mp4", "public/episodes/a/voiceover.mp3", "out/a/youtube.mp4", "out/a/voice-cache/s1.wav",
  ];
  assert.deepEqual(recycleUnits(drop, keep, roots), [
    "episodes/a/raw/x/clip.mp4", "episodes/a/raw/y", "episodes/a/render.log", "episodes/a/work",
    "out/a/voice-cache", "out/a/youtube.mp4", "public/episodes/a/clips", "public/episodes/a/voiceover.mp3",
  ]);
});

test("7z -slt listing parses files and skips folders", () => {
  const out = "Path = episodes\\a\\episode.json\nFolder = -\nSize = 120\nCRC = ABCD1234\n\nPath = episodes\\a\nFolder = +\nSize = 0\n\nPath = out\\a\\youtube.mp4\nSize = 999\nCRC = 00FF00FF\n";
  const m = parse7zList(out);
  assert.deepEqual([...m.keys()], ["episodes/a/episode.json", "out/a/youtube.mp4"]);
  assert.equal(m.get("out/a/youtube.mp4")?.size, 999);
});

test("zip comparison flags missing, resized and extra files", () => {
  const want = [{ rel: "a", size: 1 }, { rel: "b", size: 2 }, { rel: "c", size: 3 }];
  const got = new Map([["a", { size: 1 }], ["b", { size: 5 }], ["x", { size: 1 }]]);
  assert.deepEqual(compareZip(want, got), ["size differs: b (disk 2, zip 5)", "missing from zip: c", "unexpected in zip: x"]);
  assert.deepEqual(compareZip(want.slice(0, 1), new Map([["a", { size: 1 }]])), []);
});
