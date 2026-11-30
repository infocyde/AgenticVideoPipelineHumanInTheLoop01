// One-time setup for local lip-sync (npm run lipsync --model latentsync: ByteDance LatentSync 1.5 on the local GPU):
//   1. clones LatentSync into models/latentsync/LatentSync, pinned to commit d58c061 (see scripts/lib/latentsync.ts)
//   2. creates .venv-latentsync (Python 3.10, via uv) and installs requirements-latentsync.txt (CUDA 12.1 PyTorch 2.4.1)
//   3. downloads the 1.5 weights (U-Net ~5 GB, Whisper tiny), face-alignment's detector and landmarks (from the same
//      Hugging Face repo) and the SD VAE into models/latentsync/ (no global caches touched)
// Safe to run again: it skips what's already there. Needs git, uv and ffmpeg on PATH, and an NVIDIA GPU with 8 GB+.
// Usage: npm run setup:latentsync
import { existsSync, mkdirSync, copyFileSync } from "node:fs";
import { join, basename, dirname } from "node:path";
import { fail, info, ok, ROOT, run, warn } from "./lib/util.ts";
import { LATENTSYNC_COMMIT, LATENTSYNC_HF, LATENTSYNC_REPO, LATENTSYNC_VAE, LS_CODE, LS_ENV, LS_FILES, LS_HOME, LS_PY, LS_VENV } from "./lib/latentsync.ts";

const has = (tool: string, arg: string) => {
  try {
    return run(tool, [arg], { stdio: "ignore" }) === 0;
  } catch {
    return false;
  }
};
for (const [tool, arg] of [["git", "--version"], ["uv", "--version"], ["ffmpeg", "-version"]]) if (!has(tool, arg)) fail(`${tool} is needed for setup:latentsync and wasn't found on PATH.`);

// 1. the code, pinned
mkdirSync(LS_HOME, { recursive: true });
if (!existsSync(join(LS_CODE, ".git"))) {
  info(`cloning LatentSync into ${LS_CODE}`);
  if (run("git", ["clone", "-q", LATENTSYNC_REPO, LS_CODE]) !== 0) fail("git clone failed.");
}
if (run("git", ["-C", LS_CODE, "checkout", "-q", LATENTSYNC_COMMIT]) !== 0) {
  run("git", ["-C", LS_CODE, "fetch", "-q", "origin"]);
  if (run("git", ["-C", LS_CODE, "checkout", "-q", LATENTSYNC_COMMIT]) !== 0) fail(`could not check out LatentSync ${LATENTSYNC_COMMIT}.`);
}
info(`LatentSync code at ${LATENTSYNC_COMMIT}`);

// 2. the environment
if (!existsSync(LS_PY)) {
  info("creating .venv-latentsync (Python 3.10)");
  if (run("uv", ["venv", "--python", "3.10", LS_VENV]) !== 0) fail("uv could not create .venv-latentsync.");
}
info("installing requirements-latentsync.txt (several GB the first time)");
if (run("uv", ["pip", "install", "--python", LS_PY, "--index-strategy", "unsafe-best-match", "-r", join(ROOT, "requirements-latentsync.txt")]) !== 0) fail("install failed (see output above).");

// 3. the weights
const env = { ...process.env, ...LS_ENV };
for (const f of LS_FILES) {
  const dest = join(f.to, f.flat ? basename(f.file) : f.file);
  if (existsSync(dest)) continue;
  info(`downloading ${LATENTSYNC_HF}/${f.file}`);
  mkdirSync(f.flat ? f.to : dirname(dest), { recursive: true });
  const got = join(LS_HOME, "download");
  const code = run(LS_PY, ["-c", `from huggingface_hub import hf_hub_download; print(hf_hub_download(${JSON.stringify(LATENTSYNC_HF)}, ${JSON.stringify(f.file)}, local_dir=${JSON.stringify(f.flat ? got : f.to)}))`], { env });
  if (code !== 0) fail(`downloading ${f.file} failed.`);
  if (f.flat) copyFileSync(join(got, f.file), dest);
}
info(`caching ${LATENTSYNC_VAE} (the VAE) in models/latentsync/hf`);
if (run(LS_PY, ["-c", `from huggingface_hub import snapshot_download; snapshot_download(${JSON.stringify(LATENTSYNC_VAE)}, allow_patterns=["config.json","*.safetensors"])`], { env }) !== 0) fail("downloading the VAE failed.");

// 4. a quick look (no model loaded)
const cuda = run(LS_PY, ["-c", "import torch,sys; sys.exit(0 if torch.cuda.is_available() else 3)"]) === 0;
if (!cuda) warn("no CUDA GPU visible to .venv-latentsync: LatentSync needs an NVIDIA GPU with 8 GB or more.");
if (run(LS_PY, ["-c", "from latentsync.pipelines.lipsync_pipeline import LipsyncPipeline"], { cwd: LS_CODE, stdio: "ignore" }) !== 0) fail("LatentSync did not import from .venv-latentsync; see the install output.");
ok(`LatentSync 1.5 ready${cuda ? "" : " (but no CUDA GPU)"}. Turn it on with config.yaml lipsync.models.latentsync: true.`);
console.log(`
Use it like the other clip models (the lipsync skill):
  npm run lipsync -- <slug> <clip> <name> --from <song s> --in <clip s> --seconds 4 --model latentsync
It runs on the GPU: never alongside a render, a compose or a local voicing.`);
