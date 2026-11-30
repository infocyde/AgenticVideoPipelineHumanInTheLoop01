// Speech-to-speech voice conversion, local and free: re-speak a recording in another voice with Chatterbox VC
// (Resemble AI, MIT) on the GPU, keeping the recording's words, timing and phrasing. See .claude/skills/voice-convert.
//
// Usage:
//   npm run voice-convert -- <input audio> [--voice <name|path>] [--from <s>] [--to <s>] [--chunk <s>]
//                            [--out <file>] [--slug <slug> [--force]]
//   --voice  the target voice: a name in voices/ (collin_excited -> voices/collin_excited.wav) or a path to a clip.
//            Default: config.yaml voice.convert.voice (collin_ro).
//   --from/--to  convert only this window of the input (seconds).
//   --slug   write the result as the episode's voiceover (public/episodes/<slug>/voiceover.mp3); an existing one is kept
//            as voiceover.before-convert.mp3 and needs --force. Then run align and voice-check as usual.
//   --out    where to write otherwise (.wav or .mp3). Default: work/voice-convert/<input>-<voice>.wav
//            (episodes/<slug>/work/voice-convert/ with --slug).
// Runs in .venv-tts (npm run setup:voice). Output is loudness-matched to the input.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { loadConfig } from "./lib/config.ts";
import { fail, info, ok, parseArgs, paths, ROOT, SLUG_RE, warn } from "./lib/util.ts";

const { positional, flags } = parseArgs();
const str = (k: string) => (typeof flags[k] === "string" ? (flags[k] as string).trim() : undefined);
const num = (k: string) => {
  const s = str(k);
  if (s === undefined) return undefined;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) fail(`--${k} must be a number of seconds, got "${s}".`);
  return n;
};
const rel = (f: string) => relative(ROOT, f).replace(/\\/g, "/");
const USAGE = "npm run voice-convert -- <input audio> [--voice <name|path>] [--from s] [--to s] [--out file | --slug <slug> [--force]]";

const inputArg = positional[0];
if (!inputArg) fail(`Missing the input recording.\n  usage: ${USAGE}`);
const input = resolve(ROOT, inputArg);
if (!existsSync(input)) fail(`No file at ${inputArg}.`);

// target voice: flag, else config, else collin_ro
const voiceArg = str("voice") ?? loadConfig().voice.convert.voice;
const target = [resolve(ROOT, voiceArg), join(ROOT, "voices", `${voiceArg}.wav`), join(ROOT, "voices", voiceArg)].find(
  (f) => existsSync(f) && extname(f) !== "",
);
if (!target) fail(`No voice "${voiceArg}": expected voices/${voiceArg}.wav or a path to an audio clip.`);
const voiceName = basename(target, extname(target));

const slug = str("slug");
if (slug !== undefined && !SLUG_RE.test(slug)) fail(`"${slug}" is not a valid slug.`);
if (slug && !existsSync(paths(slug).episode)) fail(`No episode at episodes/${slug}/episode.json.`);

const py = process.platform === "win32" ? join(ROOT, ".venv-tts", "Scripts", "python.exe") : join(ROOT, ".venv-tts", "bin", "python");
if (!existsSync(py)) fail("No .venv-tts. Set it up once with: npm run setup:voice");

// one GPU job at a time: don't start beside a render, compose, local voice or lip-sync
if (process.platform === "win32" && !flags.anyway) {
  const ps = spawnSync("powershell", ["-NoProfile", "-c", "(Get-CimInstance Win32_Process).CommandLine"], { encoding: "utf8" }).stdout ?? "";
  const busy = ps.split(/\r?\n/).filter((l) => /scripts[\\/](render|compose|lipsync)\.ts|compose\.py|scripts[\\/]voice\.py|latentsync/i.test(l));
  if (busy.length) fail(`Another GPU job is running (a render, compose, local voice or lip-sync). Wait for it to finish, or pass --anyway.`);
}

const work = slug ? join(paths(slug).src, "work", "voice-convert") : join(ROOT, "work", "voice-convert");
mkdirSync(work, { recursive: true });
const stem = basename(input, extname(input)).replace(/[^\w.-]+/g, "_");

const ff = (args: string[]) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { encoding: "utf8" });
  if (r.status !== 0) fail(`ffmpeg failed: ${r.stderr}`);
};
const loudness = (f: string) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", f, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" });
  const m = [...(r.stderr ?? "").matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  return m ? Number(m[1]) : undefined;
};

// 1. the source window, mono 16 kHz (what the model reads)
const from = num("from");
const to = num("to");
if (from !== undefined && to !== undefined && to <= from) fail("--to must be after --from.");
const src = join(work, `${stem}-source.wav`);
ff([...(from !== undefined ? ["-ss", String(from)] : []), ...(to !== undefined ? ["-to", String(to)] : []), "-i", input, "-ac", "1", "-ar", "16000", src]);
const srcLufs = loudness(src);
info(`source: ${rel(src)}${srcLufs !== undefined ? ` (${srcLufs} LUFS)` : ""}; target voice: ${rel(target)}`);

// 2. convert
const raw = join(work, `${stem}-${voiceName}-raw.wav`);
const chunk = num("chunk") ?? 20;
if (chunk < 5 || chunk > 30) fail("--chunk must be between 5 and 30 seconds.");
const r = spawnSync(py, [join(ROOT, "scripts", "voice_convert.py"), "--src", src, "--target", target, "--out", raw, "--chunk", String(chunk)], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
  env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONWARNINGS: "ignore" },
});
if (r.status !== 0 || !existsSync(raw)) fail("The conversion failed (see the Python output above).");
const stats = JSON.parse(r.stdout.trim().split(/\r?\n/).pop() ?? "{}");

// 3. loudness-match to the source and write the output
let out: string;
if (slug) {
  out = join(paths(slug).pub, "voiceover.mp3");
  if (existsSync(out)) {
    if (!flags.force) fail(`${rel(out)} already exists. Pass --force to replace it (the old one is kept as voiceover.before-convert.mp3).`);
    copyFileSync(out, join(dirname(out), "voiceover.before-convert.mp3"));
  }
  mkdirSync(dirname(out), { recursive: true });
} else {
  const o = str("out");
  out = o ? (isAbsolute(o) ? o : resolve(ROOT, o)) : join(work, `${stem}-${voiceName}.wav`);
  mkdirSync(dirname(out), { recursive: true });
}
const level = srcLufs !== undefined && srcLufs > -40 ? srcLufs : -18;
const enc = extname(out).toLowerCase() === ".mp3" ? ["-c:a", "libmp3lame", "-b:a", "192k"] : ["-c:a", "pcm_s16le"];
ff(["-i", raw, "-af", `loudnorm=I=${level}:TP=-1.5:LRA=11`, "-ar", "48000", "-ac", "1", ...enc, out]);

ok(`${rel(out)}  (${stats.seconds}s in ${stats.chunks} chunk(s), ${stats.convert_s}s on the GPU, peak ${stats.peak_vram_gb} GB VRAM, ${level} LUFS)`);
if (slug) {
  info(`next: make voiceover.txt match what was said, then npm run align -- ${slug} and npm run voice-check -- ${slug}`);
  warn("credit: the narration is OWN WORK (your recording); the target voice must be one you have the rights to.");
} else info("LISTEN to it next to the source; if a seam sounds off, try another --chunk.");
