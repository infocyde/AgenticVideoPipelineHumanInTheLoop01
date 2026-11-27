// Upscale a video on fal (a paid call): Topaz (default; per second of video) or SeedVR2 (per output megapixel).
//
//   npm run upscale -- <slug> <clip name | file> [--name <new clip>] [--out <file>] [--model topaz|seedvr]
//       [--factor 2] [--topaz-model Proteus] [--in <s> --seconds <s>] [--seed N] [--force] [--over-budget "<reason>"]
//
//   topaz   fal-ai/topaz/upscale/video. Topaz Video AI models; Proteus (the default) is non-generative: it sharpens and
//           cleans without redrawing faces, so the subject stays the same. Starlight models are generative (diffusion):
//           sharper, but they can change details. ~$0.01 per second of video.
//   seedvr  fal-ai/seedvr/upscale/video. SeedVR2, a one-step diffusion restorer: strong on soft AI footage and faces, but
//           it can redraw fine details. ~$0.001 per output megapixel, every frame (720p → 1440p, 24 fps ≈ $0.09/s).
//
// The source is a clip in the episode's clips/ (by name) or any video file (a path from the repo root, e.g. a work
// file). --in/--seconds cut a window first, so you pay only for what you use. The result goes to clips/<--name>.mp4
// (credited: the source's credit with the upscale noted) or to --out (a work file, no credit). Audio is dropped.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, relative } from "node:path";
import type { Credit } from "../src/kit/schema.ts";
import { episodeVoiceover, scanAssets } from "./lib/assets.ts";
import { guardBudget, recordCost } from "./lib/costs.ts";
import { getSecret } from "./lib/env.ts";
import { fail, info, ok, parseArgs, paths, requireSlug, ROOT, warn } from "./lib/util.ts";

const usage =
  'npm run upscale -- <slug> <clip name | file> [--name <new clip> | --out <file>] [--model topaz|seedvr] [--factor 2] [--topaz-model Proteus] [--in <s> --seconds <s>] [--seed N] [--force] [--over-budget "<reason>"]';
const { positional, flags } = parseArgs();
const slug = requireSlug(usage);
const p = paths(slug);
const src = positional[1];
const rel = (f: string) => relative(ROOT, f).replace(/\\/g, "/");
const str = (k: string) => (typeof flags[k] === "string" ? (flags[k] as string) : undefined);
const num = (k: string, d?: number) => {
  const v = flags[k];
  if (v === undefined || v === true) return d;
  const n = Number(v);
  if (!Number.isFinite(n)) fail(`--${k} must be a number (got ${v})`);
  return n;
};

const MODELS = {
  topaz: { endpoint: "fal-ai/topaz/upscale/video", label: "Topaz Video AI (Topaz Labs) via fal" },
  seedvr: { endpoint: "fal-ai/seedvr/upscale/video", label: "SeedVR2 (ByteDance Seed) via fal" },
} as const;
type ModelId = keyof typeof MODELS;
const modelId = (str("model") ?? "topaz") as ModelId;
if (!(modelId in MODELS)) fail(`--model must be topaz or seedvr (got ${modelId})`);
const model = MODELS[modelId];

if (!src) fail(`Give the clip to upscale.\n  usage: ${usage}`);
const name = str("name");
const outArg = str("out");
if (!name && !outArg) fail(`Give --name <new clip> (saved to clips/ and credited) or --out <file> (a work file).\n  usage: ${usage}`);
if (name && !/^[a-z0-9_-]+$/.test(name)) fail(`--name must be lowercase letters, digits, _ or - (got "${name}")`);

// --- the source
const clipPath = join(p.pub, "clips", `${src.replace(/\.mp4$/, "")}.mp4`);
const srcFile = existsSync(clipPath) ? clipPath : isAbsolute(src) ? src : join(ROOT, src);
if (!existsSync(srcFile)) fail(`no clip "${src}" in ${rel(join(p.pub, "clips"))}/ and no file ${rel(srcFile)}`);
const out = name ? join(p.pub, "clips", `${name}.mp4`) : isAbsolute(outArg!) ? outArg! : join(ROOT, outArg!);
if (existsSync(out) && !flags.force) fail(`${rel(out)} already exists. Pick another name, or pass --force to replace it.`);

const factor = num("factor", 2)!;
if (factor < 1 || factor > (modelId === "topaz" ? 4 : 10)) fail(`--factor must be 1–${modelId === "topaz" ? 4 : 10} for ${modelId}`);
const topazModel = str("topaz-model") ?? "Proteus";
const at = num("in");
const secs = num("seconds");

const probe = (f: string, what: string) => execFileSync("ffprobe", ["-v", "error", ...what.split(" "), "-of", "csv=p=0", f], { encoding: "utf8" }).trim();
const [w, h] = probe(srcFile, "-select_streams v:0 -show_entries stream=width,height").split(",").map(Number);
const [fn, fd] = probe(srcFile, "-select_streams v:0 -show_entries stream=r_frame_rate").split("/").map(Number);
const fps = fn / (fd || 1);

// --- cut the window to send (kept with the episode)
const workName = name ?? basename(out, extname(out));
const dir = join(p.src, "raw", "upscale", workName);
mkdirSync(dir, { recursive: true });
const input = join(dir, "input.mp4");
const cutArgs = [...(at !== undefined ? ["-ss", String(at)] : []), "-i", srcFile, ...(secs !== undefined ? ["-t", String(secs)] : [])];
execFileSync("ffmpeg", ["-v", "error", "-y", ...cutArgs, "-an", "-c:v", "libx264", "-crf", "12", "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", input]);
const seconds = Number(probe(input, "-show_entries format=duration"));
const frames = Math.round(seconds * fps);
const outMp = ((w * factor) * (h * factor)) / 1e6;
const units = modelId === "topaz" ? seconds : Math.round(outMp * frames * 10) / 10;
info(`input: ${rel(input)} (${w}×${h}, ${seconds.toFixed(2)} s, ${fps.toFixed(2)} fps) → ${Math.round(w * factor)}×${Math.round(h * factor)} with ${modelId}${modelId === "topaz" ? ` (${topazModel})` : ""}`);

const key = getSecret("FAL_KEY");
if (!key) fail("FAL_KEY not found in the environment or in a .env file in this folder or its parents.");
const auth = { Authorization: `Key ${key!.value}` };
const budget = guardBudget(slug, model.endpoint, units, flags["over-budget"]);

// --- upload to fal's storage (a data URI if that fails)
const upload = async (file: string) => {
  const bytes = readFileSync(file);
  try {
    const r = await fetch("https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3", {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ content_type: "video/mp4", file_name: basename(file) }),
    });
    if (!r.ok) throw new Error(`initiate ${r.status}`);
    const { upload_url, file_url } = (await r.json()) as { upload_url: string; file_url: string };
    const put = await fetch(upload_url, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: bytes });
    if (!put.ok) throw new Error(`put ${put.status}`);
    return file_url;
  } catch (e) {
    if (bytes.length > 20e6) fail(`uploading ${rel(file)} to fal failed (${(e as Error).message}) and it's too big to send inline`);
    warn(`fal storage upload failed (${(e as Error).message}); sending the clip inline`);
    return `data:video/mp4;base64,${bytes.toString("base64")}`;
  }
};

const seed = num("seed");
const settings: Record<string, unknown> =
  modelId === "topaz"
    ? { model: topazModel, upscale_factor: factor, H264_output: true }
    : { upscale_mode: "factor", upscale_factor: factor, output_format: "X264 (.mp4)", output_quality: "high", ...(seed !== undefined ? { seed } : {}) };
const videoUrl = await upload(input);

info(`upscaling with ${model.endpoint} (paid call)…`);
const sub = await fetch(`https://queue.fal.run/${model.endpoint}`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ video_url: videoUrl, ...settings }) });
if (!sub.ok) fail(`fal refused the request (${sub.status}): ${(await sub.text()).slice(0, 500)}`);
const job = (await sub.json()) as { request_id: string; status_url: string; response_url: string };
const started = Date.now();
for (;;) {
  if (Date.now() - started > 30 * 60_000) fail(`still running after 30 minutes; fal request ${job.request_id}`);
  await new Promise((r) => setTimeout(r, 4000));
  const s = await fetch(job.status_url, { headers: auth });
  if (!s.ok) fail(`polling failed (${s.status})`);
  const st = (await s.json()) as { status: string; error?: string };
  if (st.status === "COMPLETED") break;
  if (!["IN_QUEUE", "IN_PROGRESS"].includes(st.status)) fail(`fal ${st.status}: ${st.error ?? ""} (request ${job.request_id})`);
}
const res = await fetch(job.response_url, { headers: auth });
const body = (await res.json()) as { video?: { url: string }; seed?: number; detail?: unknown };
if (!res.ok || !body.video?.url) fail(`${modelId} failed: ${JSON.stringify(body.detail ?? body).slice(0, 400)} (request ${job.request_id})`);
recordCost({ slug, tool: "upscale", model: model.endpoint, units, ref: job.request_id, override: budget.override });

const dl = await fetch(body.video!.url);
if (!dl.ok) fail(`downloading the result failed (${dl.status})`);
const result = join(dir, "output.mp4");
writeFileSync(result, Buffer.from(await dl.arrayBuffer()));
mkdirSync(dirname(out), { recursive: true });
// Re-encode to plain H.264 yuv420p (Topaz may return H.265; Remotion and browsers want H.264), picture only.
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", result, "-map", "0:v:0", "-an", "-c:v", "libx264", "-crf", "14", "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
const [ow, oh] = probe(out, "-select_streams v:0 -show_entries stream=width,height").split(",").map(Number);

if (name) {
  const credits: Credit[] = existsSync(p.credits) ? JSON.parse(readFileSync(p.credits, "utf8")) : [];
  const srcRel = rel(srcFile).startsWith(rel(p.pub) + "/") ? rel(srcFile).slice(rel(p.pub).length + 1) : rel(srcFile);
  const sc = credits.find((c) => c.file === srcRel);
  if (!sc) warn(`no credits.json entry for ${srcRel}: add one for clips/${name}.mp4 by hand`);
  else {
    const how = `upscaled ${factor}× with ${model.label}${modelId === "topaz" ? ` (${topazModel})` : ""} from ${srcRel}${at !== undefined ? ` at ${at} s` : ""}`;
    const credit: Credit = { ...sc, file: `clips/${name}.mp4`, title: `${sc.title} (upscaled)`, notes: `${sc.notes ?? ""} ${how[0].toUpperCase()}${how.slice(1)}.`.trim() };
    const latest: Credit[] = existsSync(p.credits) ? JSON.parse(readFileSync(p.credits, "utf8")) : [];
    writeFileSync(p.credits, JSON.stringify([...latest.filter((c) => c.file !== credit.file), credit], null, 2) + "\n");
    scanAssets(slug, episodeVoiceover(slug));
  }
}
ok(`${rel(out)} (${ow}×${oh}, ${seconds.toFixed(2)} s; fal request ${job.request_id}; ~$${budget.estimate.toFixed(2)})`);
console.log(`\nNext:\n  • LOOK at it full size next to the source: same face, no waxy skin, no shimmer on hair or edges.`);
