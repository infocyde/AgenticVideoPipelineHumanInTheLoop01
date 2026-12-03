// config.yaml: kit-wide settings (local TTS, Shorts, local music beds, image generation). Every key is optional; defaults below.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { fail, ROOT } from "./util.ts";

export const configSchema = z.object({
  voice: z
    .object({
      enabled: z.boolean().default(false),
      engine: z.enum(["chatterbox", "kokoro", "qwen", "qwen-cloud", "elevenlabs"]).default("chatterbox"),
      reference: z.string().nullish(), // the clip Chatterbox and Qwen clone (voices/<name>.wav)
      chatterbox: z
        .object({
          model: z.enum(["turbo", "standard"]).default("turbo"),
          reference: z.string().nullish(), // older place for voice.reference; still read
          exaggeration: z.number().min(0).max(2).default(0.5),
          cfg_weight: z.number().min(0).max(1).default(0.5),
        })
        .prefault({}),
      kokoro: z.object({ voice: z.string().default("am_michael"), speed: z.number().min(0.5).max(2).default(1) }).prefault({}),
      qwen: z
        .object({
          size: z.enum(["1.7B", "0.6B"]).default("1.7B"),
          language: z.string().default("English"),
          cloud_concurrency: z.number().int().min(1).max(32).default(8), // qwen-cloud: sentences sent to Replicate at once
        })
        .prefault({}),
      elevenlabs: z
        .object({
          voice: z.string().default("hacker_01"), // a voice name on the account (case-insensitive) or a raw voice_id
          voice_id: z.string().nullish(), // skips the name lookup (for API keys without the Voices: Read permission)
          model: z.string().default("eleven_multilingual_v2"),
          stability: z.number().min(0).max(1).default(0.5),
          similarity_boost: z.number().min(0).max(1).default(0.75),
          style: z.number().min(0).max(1).default(0),
          speaker_boost: z.boolean().default(true),
          speed: z.number().min(0.7).max(1.2).default(1),
          output_format: z.string().default("mp3_44100_128"),
          stitch: z.enum(["text", "ids", "off"]).default("text"), // continuity between sentences
          concurrency: z.number().int().min(1).max(15).default(3), // sentences in flight at once (plan limit: Free 2, Starter 3, Creator 5, Pro 10)
        })
        .prefault({}),
      pause: z.number().min(0).max(3).default(0.35),
      seed: z.number().int().default(7),
      // npm run voice-convert (Chatterbox VC, speech to speech): the voice a recording is converted into by default
      convert: z.object({ voice: z.string().default("collin_ro") }).prefault({}),
    })
    .prefault({}),
  shorts: z
    .object({
      enabled: z.boolean().default(false),
      count: z.number().int().min(1).max(3).default(2),
      maxSeconds: z.number().min(15).max(180).default(60),
      // Long Shorts (npm run new --format long-short, npm run short --long): 1–2.5 min, "long": true.
      long: z
        .object({
          minSeconds: z.number().min(15).max(180).default(60),
          maxSeconds: z.number().min(15).max(180).default(150),
          musicLevel: z.number().min(0).max(1).default(0.6), // audio.music.level written into a new long Short
          voiceSpeed: z.number().min(0.8).max(1.5).default(1), // audio.voiceSpeed: npm run voice speeds the take up by this
          scenes: z.number().int().min(2).max(10).default(5), // chapters in a new long Short (--count overrides, 2-10)
          theme: z.string().default("dispatch"), // theme of a standalone long Short (one from an episode keeps the parent's unless --theme)
        })
        .prefault({}),
    })
    .prefault({}),
  music_gen: z
    .object({
      enabled: z.boolean().default(false),
      model: z.enum(["medium", "small-music"]).default("medium"),
      steps: z.number().int().min(1).max(100).default(8),
      lufs: z.number().min(-30).max(-10).default(-20.3), // integrated loudness of the bed (the library bed's level)
    })
    .prefault({}),
  budget: z
    .object({
      // Paid API calls are logged to costs/ledger.jsonl and stopped before they'd pass a cap (--over-budget "<reason>" overrides one run).
      enabled: z.boolean().default(true),
      per_video_usd: z.number().min(0).default(15),
      per_month_usd: z.number().min(0).default(100),
      // Estimated USD per unit (per second, image, GPU-second, character or output megapixel: see UNITS in scripts/lib/costs.ts).
      prices: z
        .record(z.string(), z.number().min(0))
        .default({
          "sync/lipsync-2-pro": 0.08,
          "kwaivgi/kling-lip-sync": 0.014,
          "bytedance/omni-human-1.5": 0.16,
          "kwaivgi/kling-avatar-v2": 0.056,
          "kwaivgi/kling-avatar-v2:pro": 0.112,
          "black-forest-labs/flux-3-image": 0.05,
          "qwen/qwen3-tts": 0.001,
          elevenlabs: 0,
          "fal-ai/topaz/upscale/video": 0.01,
          "fal-ai/seedvr/upscale/video": 0.001,
        }),
    })
    .prefault({}),
  lipsync: z
    .object({
      // Which lip-sync models npm run lipsync may use (and Claude considers), and the one it uses without --model.
      default: z.enum(["sync", "kling", "omnihuman", "kling-avatar", "latentsync"]).default("sync"),
      models: z
        .object({
          sync: z.boolean().default(true), // Sync Labs lipsync-2-pro: redraws a clip's mouth
          kling: z.boolean().default(false), // Kling Lip Sync: redraws a clip's mouth, 2-10 s
          omnihuman: z.boolean().default(false), // OmniHuman 1.5: a singing clip from one still, up to 30 s
          "kling-avatar": z.boolean().default(false), // Kling Avatar 2.0: a singing clip from one still, 2-30 s, cheaper
          latentsync: z.boolean().default(false), // LatentSync 1.5, local GPU (npm run setup:latentsync): redraws a clip's mouth, free
        })
        .prefault({}),
      // LatentSync's settings (local runs only): denoising steps (20-50, more = sharper, slower), guidance (1.0-3.0,
      // higher = tighter sync but can distort or jitter), seed (fixed so a retake with the same inputs repeats; change it
      // for a different take).
      latentsync: z
        .object({
          steps: z.number().int().min(10).max(50).default(20),
          guidance: z.number().min(1).max(3).default(1.5),
          seed: z.number().int().default(1247),
        })
        .prefault({}),
    })
    .refine((l) => l.models[l.default], { message: "the default model must be turned on under lipsync.models", path: ["default"] })
    .prefault({}),
  licensing: z
    .object({
      press_images: z.boolean().default(false), // allow official manufacturer press images (license "PRESS")
      stock_media: z.enum(["off", "music-video"]).default("off"), // free stock sites (license "STOCK"), music videos only
    })
    .prefault({}),
  youtube: z
    .object({
      search_youtube: z.boolean().default(true), // search YouTube, read transcripts, use CC BY clips
      use_video_as_citation: z.boolean().default(true), // a video may be a cited source (else leads only)
    })
    .prefault({}),
  x_posts: z
    .object({
      enabled: z.boolean().default(false), // posts by official / well-known accounts may be cited and shown (npm run xpost)
    })
    .prefault({}),
  asked_claude: z
    .object({
      // The voice of every Asked Claude video (theme asked-claude, and Shorts cut from one): npm run voice uses it unless
      // --engine / --reference say otherwise.
      voice: z
        .object({
          engine: z.enum(["chatterbox", "kokoro", "qwen", "qwen-cloud", "elevenlabs"]).default("qwen-cloud"),
          reference: z.string().default("voices/asked_claude.wav"),
        })
        .prefault({}),
      // Brand written into a new Asked Claude episode (never carried over from another theme's episodes).
      brand: z
        .object({
          name: z.string().default("ASKED CLAUDE"),
          tagline: z.string().default("AN AI'S OPINION"),
        })
        .prefault({}),
    })
    .prefault({}),
  upload: z
    .object({
      // Themes whose videos go to another channel: Claude never uploads them (scripts/lib/upload.ts).
      blocked_themes: z.array(z.string()).default([]),
    })
    .prefault({}),
  // npm run archive: finished episodes zipped to an external drive, then trimmed on disk (scripts/archive.ts).
  archive: z
    .object({
      dir: z.string().default("D:/brief-kit-archive"), // where the zips go (the external drive)
      older_than_days: z.number().int().min(1).default(10), // a group is archived once nothing in it changed for this long
      seven_zip: z.string().default("C:/Program Files/7-Zip/7z.exe"),
    })
    .prefault({}),
  image_gen: z
    .object({
      mode: z.enum(["local_render", "cloud_render", "mixed"]).default("mixed"),
      local: z
        .object({
          sdcpp: z.string().default("models/image/sdcpp/sd-cli.exe"),
          model: z.string().default("models/image/z_image_turbo-Q4_K.gguf"),
          text_encoder: z.string().default("models/image/Qwen3-4B-Instruct-2507-Q4_K_M.gguf"),
          vae: z.string().default("models/image/flux1_ae.safetensors"),
          width: z.number().int().min(256).max(2048).default(1600),
          height: z.number().int().min(256).max(2048).default(896),
          steps: z.number().int().min(1).max(100).default(8),
          cfg: z.number().min(1).max(10).default(1.5),
          shift: z.number().min(0).max(20).default(3),
          sampler: z.string().default("euler"),
          scheduler: z.string().default("discrete"),
          negative_prompt: z.string().default("blurry, out of focus, low quality, jpeg artifacts, noise, oversaturated, overexposed, watermark, signature, logo, text, caption, letters, garbled text, deformed, distorted, extra limbs, malformed hands, bad anatomy, duplicate, cropped, frame, border"),
          offload_to_cpu: z.boolean().default(true),
          flash_attention: z.boolean().default(true),
          vae_tiling: z.boolean().default(false),
        })
        .prefault({}),
      cloud: z
        .object({
          resolution: z.enum(["768sq", "1k", "1.5k", "2k", "4k"]).default("2k"),
          safety: z.number().int().min(0).max(4).default(2),
        })
        .prefault({}),
    })
    .prefault({}),
  // Flyover b-roll (npm run flyover-check; new-episode 2b): a Blender 3D flyby and/or a Grok Imagine AI clip.
  flyovers: z
    .object({
      blender: z.object({ enabled: z.boolean().default(false), path: z.string().nullish() }).prefault({}),
      grok_imagine: z.object({ enabled: z.boolean().default(false) }).prefault({}),
      max_per_video: z.number().int().min(0).max(10).default(2),
    })
    .prefault({}),
});
export type Config = z.output<typeof configSchema>;

export const CONFIG_FILE = join(ROOT, "config.yaml");

/** Read and validate config.yaml (missing file = all defaults). Exits with a readable message when it's invalid. */
export const loadConfig = (): Config => {
  const raw = existsSync(CONFIG_FILE) ? (parse(readFileSync(CONFIG_FILE, "utf8")) ?? {}) : {};
  const r = configSchema.safeParse(raw);
  if (!r.success) return fail(`config.yaml: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  return r.data;
};
