// Lip-sync for `npm run lipsync`, on Replicate (or locally with LatentSync 1.5, --model latentsync): redraw the mouth of an existing clip to the song's vocals (Sync Labs'
// lipsync-2-pro, the default, or Kling Lip Sync), or bring a still to life singing them (ByteDance's OmniHuman 1.5 or
// Kling Avatar 2.0).
// The pure parts, the input cutting and the provenance record.
import { execFileSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { extname, join } from "node:path";
import { AI_LICENSE, OWN_LICENSE, type Credit } from "../../src/kit/schema.ts";

export const LIPSYNC_PROVIDER = "replicate";
/** The provider recorded for models run on this machine (no paid call). */
export const LOCAL_PROVIDER = "local";

export type LipsyncModelId = "sync" | "kling" | "omnihuman" | "kling-avatar" | "latentsync";
export type LipsyncModel = {
  /** The Replicate model (for a local model: its Hugging Face id, recorded as the generator model). */
  replicate: string;
  /** Runs on this machine instead of Replicate: free, no budget check, no ledger line. */
  local?: boolean;
  /** Who made it, for the credit. */
  label: string;
  /** What it starts from: an existing clip (clips/) or a still (images/). */
  source: "clip" | "image";
  /** Seconds per call: the model's own limits, kept small so each paid call is a line or two. */
  min: number;
  max: number;
};

export const LIPSYNC_MODELS: Record<LipsyncModelId, LipsyncModel> = {
  // ~$0.07–0.08 per second. Keeps the clip's motion and redraws the mouth.
  sync: { replicate: "sync/lipsync-2-pro", label: "lipsync-2-pro (Sync Labs)", source: "clip", min: 0.5, max: 20 },
  // Video 2–10 s at 720–1920 px (smaller clips are upscaled first), audio under 5 MB. Keeps the clip's motion.
  kling: { replicate: "kwaivgi/kling-lip-sync", label: "Kling Lip Sync (Kuaishou)", source: "clip", min: 2, max: 10 },
  // Audio under 35 s. Makes the whole performance (head, face, body) from one still, with an optional prompt.
  omnihuman: { replicate: "bytedance/omni-human-1.5", label: "OmniHuman 1.5 (ByteDance)", source: "image", min: 1, max: 30 },
  // Kling Avatar 2.0: a talking or singing clip from one still (speech and singing, up to 1080p/48 fps), optional prompt,
  // mode std (~$0.056/s) or pro (~$0.11/s, --pro). Audio under 5 MB, so it's sent as MP3. Kept to 30 s a call.
  "kling-avatar": { replicate: "kwaivgi/kling-avatar-v2", label: "Kling Avatar 2.0 (Kuaishou)", source: "image", min: 2, max: 30 },
  // ByteDance LatentSync 1.5 on the local GPU (npm run setup:latentsync): redraws the mouth of a clip at 256 px face
  // resolution, outputs 25 fps as long as the audio. Kept to 20 s a run (time, not VRAM, grows with length).
  latentsync: { replicate: "ByteDance/LatentSync-1.5", label: "LatentSync 1.5 (ByteDance)", source: "clip", min: 1, max: 20, local: true },
};
/** The cost-ledger key for a run: Kling Avatar's pro mode is priced on its own. */
export const costModel = (id: LipsyncModelId, pro = false) => `${LIPSYNC_MODELS[id].replicate}${id === "kling-avatar" && pro ? ":pro" : ""}`;
export const LIPSYNC_MODEL_IDS = Object.keys(LIPSYNC_MODELS) as LipsyncModelId[];
/** The default model (the original lip-sync). */
export const LIPSYNC_MODEL = LIPSYNC_MODELS.sync.replicate;
export const SYNC_MODES = ["loop", "bounce", "cut_off", "silence", "remap"];
/** The default model's limits (kept for older callers). */
export const MIN_SECONDS = LIPSYNC_MODELS.sync.min;
export const MAX_SECONDS = LIPSYNC_MODELS.sync.max;

/**
 * The model for this run: --model if given, else config.yaml's lipsync.default. Refuses an unknown model and one that's
 * turned off under lipsync.models. Returns the model id, or the reason it can't run.
 */
export const pickModel = (flag: string | undefined, cfg: { default: LipsyncModelId; models: Record<LipsyncModelId, boolean> }): { id: LipsyncModelId } | { error: string } => {
  const id = (flag ?? cfg.default) as LipsyncModelId;
  if (!LIPSYNC_MODEL_IDS.includes(id)) return { error: `--model must be one of ${LIPSYNC_MODEL_IDS.join(", ")} (got ${flag})` };
  if (!cfg.models[id]) {
    const on = LIPSYNC_MODEL_IDS.filter((m) => cfg.models[m]);
    return { error: `--model ${id} is turned off in config.yaml (lipsync.models.${id}: false). On: ${on.join(", ") || "none"}. Turn it on there to use it.` };
  }
  return { id };
};

const REPLICATE_IDS =new Set(Object.values(LIPSYNC_MODELS).map((m) => m.replicate));

/** Is this credit a clip made by `npm run lipsync` (any of its models)? */
export const lipsyncClip = (c: Credit) => c.file.startsWith("clips/") && [LIPSYNC_PROVIDER, LOCAL_PROVIDER].includes(c.generator?.provider ?? "") && REPLICATE_IDS.has(c.generator?.model ?? "");

/**
 * Only the channel's own material may be lip-synced or animated: an AI clip or still (Grok, npm run generate) or the
 * user's OWN WORK. Never a photo or clip of a real person from an archive. Returns the reason it's refused, or null.
 */
export const sourceIssue = (file: string, credit?: Credit): string | null => {
  if (!credit) return `${file} has no credits.json entry, so there's no way to tell it's the channel's own. Credit it first.`;
  if (credit.license === AI_LICENSE || credit.license === OWN_LICENSE) return null;
  return `${file} is credited ${credit.license}. Only the channel's own AI clips and stills (${AI_LICENSE}) or the user's ${OWN_LICENSE} can be lip-synced: never a real, identifiable person from an archive.`;
};

type Window = { clipSeconds?: number; songSeconds: number; in: number; from: number; seconds: number; min?: number; max?: number };

/** What's wrong with the window: it must fit the model's limits, the source clip (from `in`, when there is one) and the song (from `from`). */
export const windowIssues = ({ clipSeconds, songSeconds, in: at, from, seconds, min = MIN_SECONDS, max = MAX_SECONDS }: Window): string[] => {
  const issues: string[] = [];
  if (!(seconds >= min && seconds <= max)) issues.push(`--seconds must be ${min}–${max} for this model (got ${seconds})`);
  if (clipSeconds !== undefined && (!(at >= 0) || at + seconds > clipSeconds + 0.01)) issues.push(`the clip is ${clipSeconds.toFixed(2)} s: --in ${at} + --seconds ${seconds} runs past its end`);
  if (!(from >= 0) || from + seconds > songSeconds + 0.01) issues.push(`the song is ${songSeconds.toFixed(2)} s: --from ${from} + --seconds ${seconds} runs past its end`);
  return issues;
};

/** Kling takes only 720–1920 px on each side. The size to scale a w×h clip to (even, aspect kept), or null if it already fits. Throws if no scale fits. */
export const klingSize = (w: number, h: number): { w: number; h: number } | null => {
  const lo = 720;
  const hi = 1920;
  if (Math.min(w, h) >= lo && Math.max(w, h) <= hi) return null;
  let s = Math.max(w, h) > hi ? hi / Math.max(w, h) : lo / Math.min(w, h);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  let out = { w: even(w * s), h: even(h * s) };
  if (Math.max(out.w, out.h) > hi) {
    s = hi / Math.max(w, h);
    out = { w: even(w * s), h: even(h * s) };
  }
  if (Math.min(out.w, out.h) < lo || Math.max(out.w, out.h) > hi) throw new Error(`a ${w}×${h} clip can't be scaled to Kling's 720–1920 px on both sides (aspect too extreme)`);
  return out;
};

type Cut = { clip: string; in: number; song: string; from: number; seconds: number; dir: string; size?: { w: number; h: number } | null };

/** Writes `dir`/video.mp4 (the clip from `in`, no audio, scaled to `size` if given) and `dir`/audio.wav (the song or stem from `from`), both `seconds` long. */
export const cutInputs = ({ clip, in: at, song, from, seconds, dir, size }: Cut) => {
  const video = join(dir, "video.mp4");
  const audio = join(dir, "audio.wav");
  const scale = size ? ["-vf", `scale=${size.w}:${size.h}:flags=lanczos`] : [];
  // Re-encode so the cut starts on the exact frame (a stream copy would snap to the previous keyframe).
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(at), "-i", clip, "-t", String(seconds), "-an", ...scale, "-c:v", "libx264", "-crf", "14", "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", video]);
  cutAudio({ song, from, seconds, out: audio });
  return { video, audio };
};

/** Writes the stretch of song or stem from `from`, `seconds` long, as a 48 kHz stereo wav. */
export const cutAudio = ({ song, from, seconds, out }: { song: string; from: number; seconds: number; out: string }) => {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(from), "-i", song, "-t", String(seconds), "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", out]);
  return out;
};

/** Writes the stretch as a 192 kbps stereo MP3 (for models with a small audio cap: Kling Avatar takes 5 MB at most). */
export const cutAudioMp3 = ({ song, from, seconds, out }: { song: string; from: number; seconds: number; out: string }) => {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(from), "-i", song, "-t", String(seconds), "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", out]);
  return out;
};

/** For a still: copies it as `dir`/image.<ext> and cuts `dir`/audio.wav (or audio.mp3 with `mp3`). */
export const imageInputs = ({ image, song, from, seconds, dir, mp3 = false }: { image: string; song: string; from: number; seconds: number; dir: string; mp3?: boolean }) => {
  const still = join(dir, `image${extname(image).toLowerCase()}`);
  copyFileSync(image, still);
  const audio = mp3 ? cutAudioMp3({ song, from, seconds, out: join(dir, "audio.mp3") }) : cutAudio({ song, from, seconds, out: join(dir, "audio.wav") });
  return { image: still, audio };
};

type Made = {
  model?: LipsyncModelId;
  file: string;
  name: string;
  source: { clip: string; in: number; sourceUrl?: string } | { image: string; sourceUrl?: string };
  audio: { file: string; from: number };
  seconds: number;
  version?: string;
  predictionId: string;
  input: Record<string, unknown>;
  prompt?: string;
  created: string;
};

/** The credits.json entry: the model and prediction, plus the clip or still it was made from and the stretch of song it sings. */
export const lipsyncCredit = ({ model = "sync", file, name, source, audio, seconds, version, predictionId, input, prompt = "", created }: Made): Credit => {
  const m = LIPSYNC_MODELS[model];
  const from = "clip" in source ? source.clip : source.image;
  const how = "clip" in source ? "lip-synced from" : "animated from the still";
  const license = m.local ? " Model weights: CreativeML OpenRAIL++-M (huggingface.co/ByteDance/LatentSync-1.5); code Apache-2.0." : "";
  return {
    file,
    title: `AI-generated footage: ${name}`,
    author: `${"clip" in source ? "Lip-synced" : "Animated"} with ${m.label}${m.local ? ", run locally" : " via Replicate"}`,
    license: AI_LICENSE,
    sourceUrl: m.local ? `https://huggingface.co/${m.replicate}` : `https://replicate.com/${m.replicate}`,
    notes: `AI-generated; ${how} ${from}${source.sourceUrl ? ` (${source.sourceUrl})` : ""} to the song's own vocals. Not footage of a real event. Shown with an on-screen note.${license}`,
    generator: { provider: m.local ? LOCAL_PROVIDER : LIPSYNC_PROVIDER, model: m.replicate, version, predictionId, prompt, input: { ...input, source, audio, seconds }, created },
  };
};
