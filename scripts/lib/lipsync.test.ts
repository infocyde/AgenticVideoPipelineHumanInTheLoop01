import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { type Credit, creditSchema } from "../../src/kit/schema.ts";
import { aiCreditAllowed, generatedClips } from "./check.ts";
import { configSchema } from "./config.ts";
import { costModel, cutInputs, klingSize, LIPSYNC_MODEL, LIPSYNC_MODELS, lipsyncClip, lipsyncCredit, pickModel, sourceIssue, windowIssues } from "./lipsync.ts";

const made = (over = {}) =>
  lipsyncCredit({
    file: "clips/singer_sync.mp4",
    name: "singer_sync",
    source: { clip: "clips/singer.mp4", in: 0, sourceUrl: "https://grok.com/imagine/post/abc" },
    audio: { file: "stems/htdemucs/song/vocals.wav", from: 15.41 },
    seconds: 3,
    version: "e00d",
    predictionId: "p123",
    input: { sync_mode: "cut_off", temperature: 0.5 },
    created: "2026-11-07T00:00:00.000Z",
    ...over,
  });

test("lipsyncCredit is a valid AI-GENERATED clip credit that records the source clip and the audio window", () => {
  const c = creditSchema.parse(made());
  assert.equal(c.license, "AI-GENERATED");
  assert.equal(c.generator?.provider, "replicate");
  assert.equal(c.generator?.model, LIPSYNC_MODEL);
  assert.equal(c.generator?.predictionId, "p123");
  assert.equal(c.sourceUrl, `https://replicate.com/${LIPSYNC_MODEL}`);
  assert.match(c.notes ?? "", /lip-synced/i);
  assert.match(c.notes ?? "", /clips\/singer\.mp4/);
  assert.deepEqual(c.generator?.input, {
    sync_mode: "cut_off",
    temperature: 0.5,
    source: { clip: "clips/singer.mp4", in: 0, sourceUrl: "https://grok.com/imagine/post/abc" },
    audio: { file: "stems/htdemucs/song/vocals.wav", from: 15.41 },
    seconds: 3,
  });
});

test("a lip-synced clip may carry AI-GENERATED and counts as an AI clip (on-screen note required)", () => {
  const c = creditSchema.parse(made());
  assert.equal(aiCreditAllowed(c), true);
  assert.deepEqual([...generatedClips([c])], ["singer_sync"]);
});

test("another Replicate model in clips/ is still refused", () => {
  const other = creditSchema.parse({ ...made(), generator: { ...made().generator, model: "someone/video-model" } });
  assert.equal(aiCreditAllowed(other), false);
  assert.deepEqual([...generatedClips([other])], []);
});

test("Kling and OmniHuman clips are lip-sync clips too, with their own model, author and source", () => {
  const kling = creditSchema.parse(made({ model: "kling", input: { scaled_to: "1272x720" } }));
  assert.equal(kling.generator?.model, LIPSYNC_MODELS.kling.replicate);
  assert.match(kling.author, /Kling/);
  assert.equal(aiCreditAllowed(kling), true);
  const omni = creditSchema.parse(
    made({ model: "omnihuman", source: { image: "images/singer.jpg", sourceUrl: "https://grok.com/imagine/post/xyz" }, input: { fast_mode: false }, prompt: "she sings softly" }),
  );
  assert.equal(omni.generator?.model, LIPSYNC_MODELS.omnihuman.replicate);
  assert.equal(omni.generator?.prompt, "she sings softly");
  assert.match(omni.author, /^Animated with OmniHuman/);
  assert.match(omni.notes ?? "", /animated from the still images\/singer\.jpg/);
  assert.deepEqual([...generatedClips([kling, omni])], ["singer_sync"]);
  assert.ok([kling, omni].every(lipsyncClip));
});

test("sourceIssue lets through only the channel's own AI or OWN WORK media", () => {
  const base = { file: "clips/a.mp4", title: "t", author: "a" } as Credit;
  assert.equal(sourceIssue("clips/a.mp4", { ...base, license: "AI-GENERATED" }), null);
  assert.equal(sourceIssue("clips/a.mp4", { ...base, license: "OWN WORK" }), null);
  assert.match(sourceIssue("images/p.jpg", { ...base, license: "CC BY-SA" }) ?? "", /real, identifiable person/);
  assert.match(sourceIssue("images/p.jpg", undefined) ?? "", /no credits\.json entry/);
});

test("klingSize upscales small clips into 720–1920 px, keeps fitting ones, refuses extreme aspects", () => {
  assert.equal(klingSize(1280, 720), null);
  assert.deepEqual(klingSize(848, 480), { w: 1272, h: 720 });
  assert.deepEqual(klingSize(480, 848), { w: 720, h: 1272 });
  assert.deepEqual(klingSize(3840, 2160), { w: 1920, h: 1080 });
  assert.throws(() => klingSize(2000, 400), /aspect/);
});

test("windowIssues uses the model's limits, and skips the clip check for a still", () => {
  const k = LIPSYNC_MODELS.kling;
  assert.match(windowIssues({ clipSeconds: 10, songSeconds: 200, in: 0, from: 5, seconds: 1.5, min: k.min, max: k.max }).join(), /2–10/);
  const o = LIPSYNC_MODELS.omnihuman;
  assert.deepEqual(windowIssues({ songSeconds: 200, in: 0, from: 5, seconds: 25, min: o.min, max: o.max }), []);
  assert.match(windowIssues({ songSeconds: 200, in: 0, from: 5, seconds: 31, min: o.min, max: o.max }).join(), /seconds/);
});

test("Kling Avatar starts from a still, 2–30 s, and prices its pro mode on its own ledger key", () => {
  const a = LIPSYNC_MODELS["kling-avatar"];
  assert.equal(a.replicate, "kwaivgi/kling-avatar-v2");
  assert.equal(a.source, "image");
  assert.match(windowIssues({ songSeconds: 200, in: 0, from: 5, seconds: 1, min: a.min, max: a.max }).join(), /2–30/);
  assert.deepEqual(windowIssues({ songSeconds: 200, in: 0, from: 5, seconds: 12, min: a.min, max: a.max }), []);
  assert.equal(costModel("kling-avatar"), "kwaivgi/kling-avatar-v2");
  assert.equal(costModel("kling-avatar", true), "kwaivgi/kling-avatar-v2:pro");
  assert.equal(costModel("sync", true), "sync/lipsync-2-pro");
  const made = lipsyncCredit({
    model: "kling-avatar",
    file: "clips/singer_ka.mp4",
    name: "singer_ka",
    source: { image: "images/singer.jpg" },
    audio: { file: "stems/vocals.wav", from: 10 },
    seconds: 4,
    predictionId: "p1",
    input: { mode: "std" },
    created: "2026-11-25T00:00:00Z",
  });
  assert.match(made.author, /Animated with Kling Avatar 2\.0/);
  assert.ok(lipsyncClip(made));
});

test("windowIssues accepts a window inside both the clip and the song", () => {
  assert.deepEqual(windowIssues({ clipSeconds: 10, songSeconds: 253, in: 0, from: 15.41, seconds: 3 }), []);
});

test("windowIssues refuses a window past the clip's end or the song's end, or too short or long", () => {
  assert.match(windowIssues({ clipSeconds: 10, songSeconds: 253, in: 8, from: 15, seconds: 3 }).join(), /clip/);
  assert.match(windowIssues({ clipSeconds: 10, songSeconds: 253, in: 0, from: 252, seconds: 3 }).join(), /song/);
  assert.match(windowIssues({ clipSeconds: 10, songSeconds: 253, in: 0, from: 15, seconds: 0.2 }).join(), /seconds/);
  assert.match(windowIssues({ clipSeconds: 30, songSeconds: 253, in: 0, from: 15, seconds: 21 }).join(), /seconds/);
});

test("cutInputs cuts a silent mp4 and a wav of the same length from the right offsets", () => {
  const dir = mkdtempSync(join(tmpdir(), "lipsync-"));
  try {
    const clip = join(dir, "clip.mp4");
    const song = join(dir, "song.wav");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=320x240:r=24:d=6", "-f", "lavfi", "-i", "sine=f=440:d=6", "-shortest", "-pix_fmt", "yuv420p", clip]);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=220:d=20", song]);
    const { video, audio } = cutInputs({ clip, in: 1, song, from: 10, seconds: 2.5, dir });
    const probe = (f: string, what: string) => execFileSync("ffprobe", ["-v", "error", "-show_entries", what, "-of", "csv=p=0", f], { encoding: "utf8" }).trim();
    assert.ok(Math.abs(Number(probe(video, "format=duration")) - 2.5) < 0.1, "video is 2.5 s");
    assert.ok(Math.abs(Number(probe(audio, "format=duration")) - 2.5) < 0.02, "audio is 2.5 s");
    assert.equal(probe(video, "stream=codec_type"), "video", "video has no audio stream");
    assert.match(audio, /\.wav$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("cutInputs scales the clip to the size Kling needs", () => {
  const dir = mkdtempSync(join(tmpdir(), "lipsync-"));
  try {
    const clip = join(dir, "clip.mp4");
    const song = join(dir, "song.wav");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=848x480:r=24:d=4", "-pix_fmt", "yuv420p", clip]);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=220:d=10", song]);
    const { video } = cutInputs({ clip, in: 0, song, from: 1, seconds: 2, dir, size: klingSize(848, 480) });
    const wh = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", video], { encoding: "utf8" }).trim();
    assert.equal(wh, "1272,720");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pickModel uses --model, else the config default, and refuses models turned off", () => {
  const all = { default: "sync" as const, models: { sync: true, kling: true, omnihuman: true, "kling-avatar": true, latentsync: true } };
  assert.deepEqual(pickModel(undefined, all), { id: "sync" });
  assert.deepEqual(pickModel("omnihuman", all), { id: "omnihuman" });
  assert.deepEqual(pickModel("kling-avatar", all), { id: "kling-avatar" });
  assert.deepEqual(pickModel("latentsync", all), { id: "latentsync" });
  const syncOnly = { default: "sync" as const, models: { sync: true, kling: false, omnihuman: false, "kling-avatar": false, latentsync: false } };
  const off = pickModel("kling", syncOnly);
  assert.ok("error" in off && /lipsync\.models\.kling: false/.test(off.error) && /On: sync/.test(off.error));
  const bad = pickModel("wav2lip", all);
  assert.ok("error" in bad && /must be one of/.test(bad.error));
});

test("config.yaml's lipsync section: sync-only by default, and the default must be turned on", () => {
  const d = configSchema.parse({}).lipsync;
  assert.equal(d.default, "sync");
  assert.deepEqual(d.models, { sync: true, kling: false, omnihuman: false, "kling-avatar": false, latentsync: false });
  assert.deepEqual(d.latentsync, { steps: 20, guidance: 1.5, seed: 1247 });
  assert.equal(configSchema.safeParse({ lipsync: { default: "kling-avatar", models: { "kling-avatar": true } } }).success, true);
  assert.equal(configSchema.safeParse({ lipsync: { default: "kling", models: { kling: false } } }).success, false);
  assert.equal(configSchema.safeParse({ lipsync: { default: "kling", models: { kling: true } } }).success, true);
});

test("a local LatentSync take is credited as run locally, with its weights' license, and counts as a lip-sync clip", () => {
  const c = made({ model: "latentsync", file: "clips/ls_local.mp4", name: "ls_local", version: "LatentSync d58c061", predictionId: "local-2026-11-28", input: { steps: 20, guidance: 1.5, seed: 1247 } });
  assert.ok(creditSchema.safeParse(c).success);
  assert.equal(c.license, "AI-GENERATED");
  assert.match(c.author, /LatentSync 1\.5 \(ByteDance\), run locally/);
  assert.equal(c.sourceUrl, "https://huggingface.co/ByteDance/LatentSync-1.5");
  assert.match(c.notes ?? "", /OpenRAIL\+\+-M/);
  assert.equal(c.generator?.provider, "local");
  assert.ok(lipsyncClip(c));
  assert.ok(LIPSYNC_MODELS.latentsync.local && LIPSYNC_MODELS.latentsync.source === "clip");
});
