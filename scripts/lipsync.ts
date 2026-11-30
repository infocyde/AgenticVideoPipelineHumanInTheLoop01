// Lip-sync to the song on Replicate (a paid call), with one of three models (--model; else config.yaml lipsync.default,
// and only the models turned on under lipsync.models):
//   sync       Sync Labs' lipsync-2-pro: redraws the mouth of an existing clip; ~$0.07–0.08 per second.
//   kling      Kling Lip Sync: redraws the mouth of an existing clip, 2–10 s (the clip is upscaled to 720 px if smaller).
//   omnihuman  ByteDance's OmniHuman 1.5: makes the whole singing performance from one still, up to 30 s.
//
//   npm run lipsync -- <slug> <clip> <name> --from <song seconds> [--model sync|kling] [--in <clip seconds>] [--seconds 3]
//       [--temperature 0.5] [--sync-mode cut_off]  (sync only)  [--audio <wav>] [--force]
//   npm run lipsync -- <slug> <image> <name> --from <song seconds> --model omnihuman [--seconds 3]
//       [--prompt "..."] [--fast] [--seed N] [--audio <wav>] [--force]
//   npm run lipsync -- <slug> <image> <name> --from <song seconds> --model kling-avatar [--seconds 3]
//       [--prompt "..."] [--pro] [--audio <wav>] [--force]
//   kling-avatar  Kling Avatar 2.0: a singing clip from one still (it handles singing), std ~$0.056/s, --pro ~$0.11/s.
//   npm run lipsync -- <slug> <clip> <name> --from <song seconds> --model latentsync [--in <clip seconds>] [--seconds 3]
//       [--steps 20] [--guidance 1.5] [--seed N] [--audio <wav>] [--force]
//   latentsync    ByteDance LatentSync 1.5 on the local GPU (npm run setup:latentsync once): redraws the mouth of a clip,
//                 free, no budget check; 1-20 s; config.yaml lipsync.latentsync holds the default steps, guidance, seed.
//
// The source must be the channel's own: a clip or still credited AI-GENERATED (Grok, npm run generate) or OWN WORK.
// Cuts the source (a clip from --in, or the still from images/) and the episode's vocals stem (the lyrics step's Demucs
// split; the song itself if there is none) from --from, --seconds long, sends them to Replicate, and saves the result's
// picture as public clips/<name>.mp4 (no audio: the song plays under it), credited AI-GENERATED with the model, the
// source, the audio window and the prediction. Place it on the shot whose start is --from, with "in": 0, and
// "note": "AI-GENERATED FOOTAGE".
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import type { Credit } from "../src/kit/schema.ts";
import { episodeVoiceover, IMAGE_EXT, scanAssets } from "./lib/assets.ts";
import { getSecret } from "./lib/env.ts";
import { loadConfig } from "./lib/config.ts";
import { guardBudget, recordCost } from "./lib/costs.ts";
import { costModel, cutInputs, imageInputs, klingSize, LIPSYNC_MODEL_IDS, LIPSYNC_MODELS, lipsyncCredit, type LipsyncModelId, pickModel, sourceIssue, SYNC_MODES, windowIssues } from "./lib/lipsync.ts";
import { LATENTSYNC_COMMIT, latentsyncArgs, LS_CODE, LS_ENV, LS_PY } from "./lib/latentsync.ts";
import { fail, info, ok, parseArgs, paths, requireSlug, ROOT, warn } from "./lib/util.ts";

const usage =
  "npm run lipsync -- <slug> <clip|image> <name> --from <song seconds> [--model sync|kling|omnihuman|kling-avatar|latentsync] [--in <clip seconds>] [--seconds 3] [--temperature 0.5] [--sync-mode cut_off] [--prompt \"...\"] [--fast] [--seed N] [--pro] [--steps 20] [--guidance 1.5] [--audio <wav>] [--force] [--over-budget \"<reason>\"]";
const { positional, flags } = parseArgs();
const slug = requireSlug(usage);
const [, srcName, name] = positional;
const p = paths(slug);
const rel = (f: string) => relative(ROOT, f).replace(/\\/g, "/");
const num = (k: string, d?: number) => {
  const v = flags[k];
  if (v === undefined || v === true) return d;
  const n = Number(v);
  if (!Number.isFinite(n)) fail(`--${k} must be a number (got ${v})`);
  return n;
};
const str = (k: string) => (typeof flags[k] === "string" ? (flags[k] as string) : undefined);

// --model, else config.yaml lipsync.default; only models turned on under lipsync.models.
const picked = pickModel(str("model"), loadConfig().lipsync);
if ("error" in picked) fail(picked.error);
const modelId = (picked as { id: LipsyncModelId }).id;
const model = LIPSYNC_MODELS[modelId];
if (!str("model")) info(`model: ${modelId} (config.yaml lipsync.default)`);
const fromImage = model.source === "image";

if (!srcName || !name) fail(`Give the source ${fromImage ? "still (images/)" : "clip (clips/)"} and a name for the new clip.\n  usage: ${usage}`);
if (!/^[a-z0-9_-]+$/.test(name)) fail(`The name must be lowercase letters, digits, _ or - (got "${name}")`);

// Flags that only one model reads: say so rather than drop them silently.
const only: Record<string, LipsyncModelId[]> = { temperature: ["sync"], "sync-mode": ["sync"], in: ["sync", "kling", "latentsync"], prompt: ["omnihuman", "kling-avatar"], fast: ["omnihuman"], seed: ["omnihuman", "latentsync"], pro: ["kling-avatar"], steps: ["latentsync"], guidance: ["latentsync"] };
for (const [k, models] of Object.entries(only)) if (flags[k] !== undefined && !models.includes(modelId)) warn(`--${k} is ignored by --model ${modelId} (only ${models.join(", ")})`);

// --- the source: a clip in clips/, or a still in images/ (any image extension)
const srcFile = (() => {
  if (!fromImage) return join(p.pub, "clips", `${srcName.replace(/\.mp4$/, "")}.mp4`);
  const base = srcName.replace(/\.[^.]+$/, "");
  const ext = IMAGE_EXT.find((e) => existsSync(join(p.pub, "images", `${base}${e}`)));
  return join(p.pub, "images", `${base}${ext ?? (extname(srcName) || ".jpg")}`);
})();
if (!existsSync(srcFile)) fail(`no ${fromImage ? "still" : "clip"} ${rel(srcFile)}${fromImage ? ` (${modelId} starts from a still in images/)` : ""}`);
const srcRel = `${fromImage ? "images" : "clips"}/${srcFile.split(/[\\/]/).pop()}`;
const out = join(p.pub, "clips", `${name}.mp4`);
if (existsSync(out) && !flags.force) fail(`"${name}.mp4" already exists for this episode. Pick another name, or pass --force to replace it.`);

const credits: Credit[] = existsSync(p.credits) ? JSON.parse(readFileSync(p.credits, "utf8")) : [];
const srcCredit = credits.find((c) => c.file === srcRel);
const refused = sourceIssue(srcRel, srcCredit);
if (refused) fail(refused);

const from = num("from");
if (from === undefined) fail(`--from (where in the song the shot starts, in seconds) is required.\n  usage: ${usage}`);
const at = fromImage ? 0 : num("in", 0)!;
const seconds = num("seconds", 3)!;
const temperature = num("temperature", 0.5)!;
if (temperature < 0 || temperature > 1) fail("--temperature must be 0–1");
const syncMode = str("sync-mode") ?? "cut_off";
if (!SYNC_MODES.includes(syncMode)) fail(`--sync-mode must be one of ${SYNC_MODES.join(", ")}`);
const seed = num("seed");
const prompt = str("prompt");

// The audio: an explicit wav, else the vocals stem, else the song.
const episode = JSON.parse(readFileSync(p.episode, "utf8"));
const stem = join(p.src, "stems", "htdemucs", "song", "vocals.wav");
const songFile = episode.song?.file ? join(p.pub, episode.song.file) : undefined;
const audioSrc = str("audio") ? join(ROOT, str("audio")!) : existsSync(stem) ? stem : songFile;
if (!audioSrc || !existsSync(audioSrc)) fail("no audio: pass --audio <wav> (the episode has no vocals stem or song)");
const audioPath = audioSrc!;
const start = from!;
if (audioPath === songFile) warn("no vocals stem (run npm run lyrics first): sending the full mix, which syncs less cleanly");

const probe = (f: string, what: string) => execFileSync("ffprobe", ["-v", "error", ...what.split(" "), "-of", "csv=p=0", f], { encoding: "utf8" }).trim();
const dur = (f: string) => Number(probe(f, "-show_entries format=duration"));
const issues = windowIssues({ clipSeconds: fromImage ? undefined : dur(srcFile), songSeconds: dur(audioPath), in: at, from: start, seconds, min: model.min, max: model.max });
if (issues.length) fail(issues.join("\n  "));

// Kling takes 720–1920 px only: upscale a 480p Grok clip (or shrink an oversized one) before sending it.
let size: { w: number; h: number } | null = null;
if (modelId === "kling") {
  const [w, h] = probe(srcFile, "-select_streams v:0 -show_entries stream=width,height").split(",").map(Number);
  try {
    size = klingSize(w, h);
  } catch (e) {
    fail((e as Error).message);
  }
  if (size) info(`Kling needs 720–1920 px: scaling the ${w}×${h} clip to ${size.w}×${size.h} for the call`);
  if (seconds % 5) info(`Kling bills in 5-second steps: ${seconds} s is billed as ${Math.ceil(seconds / 5) * 5} s`);
}

// What the model was run with (recorded in the credit, no file URLs), the result, and the run's id.
let settings: Record<string, unknown>;
let result: string;
let runRef: string;
let runVersion: string | undefined;
if (model.local) {
  // --- LatentSync 1.5 on the local GPU: free, so no token, budget or ledger line.
  if (!existsSync(LS_PY) || !existsSync(join(LS_CODE, "checkpoints", "latentsync_unet.pt"))) fail("LatentSync isn't set up on this machine: run npm run setup:latentsync first.");
  const ls = loadConfig().lipsync.latentsync;
  const steps = num("steps", ls.steps)!;
  const guidance = num("guidance", ls.guidance)!;
  const lsSeed = seed ?? ls.seed;
  if (!(steps >= 10 && steps <= 50)) fail("--steps must be 10–50");
  if (!(guidance >= 1 && guidance <= 3)) fail("--guidance must be 1.0–3.0");
  const dir = join(p.src, "raw", "lipsync", name);
  // LatentSync passes paths to ffmpeg through a shell unquoted, so a space anywhere breaks the run.
  if (/\s/.test(dir) || /\s/.test(LS_CODE)) fail(`LatentSync can't take paths with spaces (${dir}).`);
  mkdirSync(dir, { recursive: true });
  const cut = cutInputs({ clip: srcFile, in: at, song: audioPath, from: start, seconds, dir, size: null });
  info(`inputs: ${rel(cut.video)} (${srcName} from ${at} s) + ${rel(cut.audio)} (song from ${start} s), ${seconds} s`);
  result = join(dir, "output.mp4");
  settings = { steps, guidance, seed: lsSeed };
  info(`lip-syncing "${name}" with LatentSync 1.5 on the local GPU (free; a few minutes; keep other GPU jobs off)…`);
  const t0 = Date.now();
  const r = spawnSync(LS_PY, latentsyncArgs({ video: cut.video, audio: cut.audio, out: result, steps, guidance, seed: lsSeed }), { cwd: LS_CODE, stdio: "inherit", env: { ...process.env, ...LS_ENV } });
  if (r.error) fail(`could not start LatentSync: ${r.error.message}`);
  if (r.status !== 0 || !existsSync(result))
    fail(`LatentSync failed (exit ${r.status}; see its output above). Out of GPU memory: stop any render, compose or local voicing and retry. "Face not detected": the face must stay visible, front or three-quarter, in every frame of the window.`);
  info(`LatentSync took ${Math.round((Date.now() - t0) / 1000)} s`);
  runRef = `local-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  runVersion = `LatentSync ${LATENTSYNC_COMMIT}`;
} else {
  const token = getSecret("REPLICATE_API_TOKEN");
  if (!token) fail("REPLICATE_API_TOKEN not found in the environment or in a .env file in this folder or its parents.");
  const auth = { Authorization: `Bearer ${token!.value}` };
  const pro = modelId === "kling-avatar" && !!flags.pro;
  const ledgerModel = costModel(modelId, pro);
  const budget = guardBudget(slug, ledgerModel, seconds, flags["over-budget"]);

  // --- cut the inputs (kept with the episode)
  const dir = join(p.src, "raw", "lipsync", name);
  mkdirSync(dir, { recursive: true });
  const cut = fromImage
    ? { ...imageInputs({ image: srcFile, song: audioPath, from: start, seconds, dir, mp3: modelId === "kling-avatar" }), video: undefined }
    : { ...cutInputs({ clip: srcFile, in: at, song: audioPath, from: start, seconds, dir, size }), image: undefined };
  info(`inputs: ${rel(cut.video ?? cut.image!)} (${srcName}${fromImage ? "" : ` from ${at} s`}) + ${rel(cut.audio)} (song from ${start} s), ${seconds} s`);

  // --- upload them to Replicate's file store, then run the model
  const mime: Record<string, string> = { ".mp4": "video/mp4", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
  const upload = async (file: string) => {
    const form = new FormData();
    form.append("content", new Blob([readFileSync(file)], { type: mime[extname(file).toLowerCase()] ?? "application/octet-stream" }), file.split(/[\\/]/).pop());
    const r = await fetch("https://api.replicate.com/v1/files", { method: "POST", headers: auth, body: form });
    if (!r.ok) fail(`uploading ${rel(file)} failed (${r.status}): ${(await r.text()).slice(0, 300)}`);
    return ((await r.json()) as { urls: { get: string } }).urls.get;
  };

  // What each model is sent, and the settings recorded in the credit (no file URLs: they expire).
  let input: Record<string, unknown>;
  if (modelId === "sync") {
    settings = { sync_mode: syncMode, temperature };
    input = { video: await upload(cut.video!), audio: await upload(cut.audio), ...settings, active_speaker: false };
  } else if (modelId === "kling") {
    settings = size ? { scaled_to: `${size.w}x${size.h}` } : {};
    input = { video_url: await upload(cut.video!), audio_file: await upload(cut.audio) };
  } else if (modelId === "kling-avatar") {
    settings = { mode: pro ? "pro" : "std" };
    input = { image: await upload(cut.image!), audio: await upload(cut.audio), ...(prompt ? { prompt } : {}), ...settings };
  } else {
    settings = { fast_mode: !!flags.fast, ...(seed !== undefined ? { seed } : {}) };
    input = { image: await upload(cut.image!), audio: await upload(cut.audio), ...(prompt ? { prompt } : {}), ...settings };
  }

  type Prediction = { id: string; status: string; output?: string | string[] | null; error?: string | null; version?: string; urls: { get: string } };
  info(`${fromImage ? "animating" : "lip-syncing"} "${name}" with ${model.replicate} (paid call)…`);
  const res = await fetch(`https://api.replicate.com/v1/models/${model.replicate}/predictions`, { method: "POST", headers: { ...auth, "Content-Type": "application/json", Prefer: "wait=60" }, body: JSON.stringify({ input }) });
  if (!res.ok) fail(`Replicate refused the request (${res.status}): ${(await res.text()).slice(0, 500)}`);
  let pred = (await res.json()) as Prediction;
  const started = Date.now();
  while (!["succeeded", "failed", "canceled"].includes(pred.status)) {
    if (Date.now() - started > 30 * 60_000) fail(`still ${pred.status} after 30 minutes; prediction ${pred.id}`);
    await new Promise((r) => setTimeout(r, 4000));
    const r = await fetch(pred.urls.get, { headers: auth });
    if (!r.ok) fail(`polling failed (${r.status})`);
    pred = (await r.json()) as Prediction;
  }
  const outputUrl = Array.isArray(pred.output) ? pred.output[0] : pred.output;
  if (pred.status !== "succeeded" || !outputUrl) fail(`${modelId} ${pred.status}: ${pred.error ?? "no output"} (prediction ${pred.id})`);
  recordCost({ slug, tool: "lipsync", model: ledgerModel, units: seconds, ref: pred.id, override: budget.override });
  const dl = await fetch(outputUrl!);
  if (!dl.ok) fail(`downloading the result failed (${dl.status})`);
  result = join(dir, "output.mp4");
  writeFileSync(result, Buffer.from(await dl.arrayBuffer()));
  runRef = pred.id;
  runVersion = pred.version;
}

// --- the episode's copy: picture only (the song plays under it)
const ff = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", result, "-map", "0:v:0", "-c:v", "copy", "-an", "-movflags", "+faststart", out], { encoding: "utf8" });
if (ff.status !== 0) fail(`ffmpeg failed:\n  ${(ff.stderr ?? "").trim().split(/\r?\n/).slice(-3).join("\n  ")}`);

const credit = lipsyncCredit({
  model: modelId,
  file: `clips/${name}.mp4`,
  name,
  source: fromImage ? { image: srcRel, sourceUrl: srcCredit?.sourceUrl } : { clip: srcRel, in: at, sourceUrl: srcCredit?.sourceUrl },
  audio: { file: rel(audioPath), from: start },
  seconds,
  version: runVersion,
  predictionId: runRef,
  input: settings,
  prompt: prompt ?? "",
  created: new Date().toISOString(),
});
// Re-read: another run (a second lipsync, a grok import) may have written credits.json while this call ran.
const latest: Credit[] = existsSync(p.credits) ? JSON.parse(readFileSync(p.credits, "utf8")) : [];
writeFileSync(p.credits, JSON.stringify([...latest.filter((c) => c.file !== credit.file), credit], null, 2) + "\n");
scanAssets(slug, episodeVoiceover(slug));

const got = dur(out);
ok(`${rel(out)} (${got.toFixed(2)} s; original with audio: ${rel(result)}; ${model.local ? "run" : "prediction"} ${runRef})`);
if (Math.abs(got - seconds) > 0.25) warn(`the result is ${got.toFixed(2)} s, not the ${seconds} s sent: check the sync against the song before placing it`);
console.log(
  `\nNext:\n  • LOOK at it with the song: mouth on the words, held notes, face whole, no warping${fromImage ? ", the body and hands natural, the face still the still's" : ""}.\n  • Use it on the shot that starts at ${start} s with "in": 0 and "note": "AI-GENERATED FOOTAGE".`,
);
