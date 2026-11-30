// Local lip-sync with ByteDance's LatentSync 1.5 (npm run lipsync --model latentsync), set up by npm run setup:latentsync.
// Where everything lives and how one run is invoked. No paid call: it runs on the local GPU (8 GB minimum).
//
// Pinned to LatentSync commit d58c061 (2025-03-21): the 1.5 release plus fixes, before upstream switched face detection
// to InsightFace (whose pretrained face models are licensed for non-commercial research only). This commit detects and
// aligns faces with face-alignment (BSD-3) and MediaPipe (Apache-2.0). Code: Apache-2.0. The 1.5 weights
// (huggingface.co/ByteDance/LatentSync-1.5): CreativeML OpenRAIL++-M (commercial use allowed, with use restrictions).
import { join } from "node:path";
import { ROOT } from "./util.ts";

export const LATENTSYNC_REPO = "https://github.com/bytedance/LatentSync.git";
export const LATENTSYNC_COMMIT = "d58c061";
export const LATENTSYNC_HF = "ByteDance/LatentSync-1.5";
export const LATENTSYNC_VAE = "stabilityai/sd-vae-ft-mse";

export const LS_HOME = join(ROOT, "models", "latentsync");
export const LS_CODE = join(LS_HOME, "LatentSync");
export const LS_VENV = join(ROOT, ".venv-latentsync");
export const LS_PY = process.platform === "win32" ? join(LS_VENV, "Scripts", "python.exe") : join(LS_VENV, "bin", "python");
/** Kept with the model instead of the user's global caches: the VAE (HF_HOME) and face-alignment's detector (TORCH_HOME). */
export const LS_ENV = { HF_HOME: join(LS_HOME, "hf"), TORCH_HOME: join(LS_HOME, "torch") };

/** Files from the LatentSync-1.5 Hugging Face repo, and where they go. */
export const LS_FILES = [
  { file: "latentsync_unet.pt", to: join(LS_CODE, "checkpoints") },
  { file: "whisper/tiny.pt", to: join(LS_CODE, "checkpoints") },
  // face-alignment 1.4.1's S3FD detector and 2DFAN4 landmarks, from the same repo, so the first run needs no other download
  { file: "auxiliary/s3fd-619a316812.pth", to: join(LS_ENV.TORCH_HOME, "hub", "checkpoints"), flat: true },
  { file: "auxiliary/2DFAN4-cd938726ad.zip", to: join(LS_ENV.TORCH_HOME, "hub", "checkpoints"), flat: true },
];

export type LatentsyncSettings = { steps: number; guidance: number; seed: number };

/** The command for one run (run with cwd = LS_CODE: LatentSync loads its configs and mask from relative paths). */
export const latentsyncArgs = ({ video, audio, out, steps, guidance, seed }: { video: string; audio: string; out: string } & LatentsyncSettings) => [
  "-m", "scripts.inference",
  "--unet_config_path", "configs/unet/stage2.yaml", // 256 px: the 1.5 model (stage2_512.yaml is 1.6, 18 GB)
  "--inference_ckpt_path", "checkpoints/latentsync_unet.pt",
  "--inference_steps", String(steps),
  "--guidance_scale", String(guidance),
  "--seed", String(seed),
  "--video_path", video,
  "--audio_path", audio,
  "--video_out_path", out,
];
