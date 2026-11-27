---
name: upscale
description: Upscale a video clip for a Brief Kit episode, Short or music video on fal with npm run upscale (a paid call): Topaz Video AI (Proteus by default, non-generative, ~$0.01 per second) or SeedVR2 (generative restorer, per output megapixel). Use when a clip is too soft or small for its shot (480p/720p Grok clips), before a lip-sync to give the model a bigger, sharper face (the face-crop method), or when the user asks for an upscale, Topaz, SeedVR, "make it sharper" or "HD".
---

# Upscale (fal)

`npm run upscale` sends a clip, or a window of one, to fal and saves the upscaled picture. It is a paid call: it is
logged to `costs/ledger.jsonl` and stopped before it would pass `config.yaml` `budget:` caps, like `generate`,
`lipsync` and `voice`. The key is `FAL_KEY` in `.env`.

```
npm run upscale -- <slug> <clip name | file> --name <new clip>        # → clips/<new>.mp4, credited
npm run upscale -- <slug> <clip name | file> --out <file>             # → a work file, no credit
    [--model topaz|seedvr] [--factor 2] [--topaz-model Proteus] [--in <s> --seconds <s>] [--seed N] [--force]
    [--over-budget "<reason>"]
```

- **Source:** a clip in the episode's `clips/` by name, or any video path from the repo root (a work file).
  `--in`/`--seconds` cut a window first, so you pay only for the seconds you use.
- **Output:** `--name` writes `clips/<name>.mp4` and copies the source's `credits.json` entry with the upscale noted
  (the license doesn't change: an AI-GENERATED clip stays AI-GENERATED with its note). `--out` writes a work file under
  `episodes/<slug>/work/`. Audio is dropped; the result is re-encoded to H.264 for Remotion.
- The cut input and fal's raw output stay in `episodes/<slug>/raw/upscale/<name>/`.

## Which model

| `--model` | What it is | Cost (fal, 2026-11-25) | Use it for |
|---|---|---|---|
| `topaz` (default) | Topaz Video AI. `--topaz-model Proteus` (default) sharpens and cleans **without redrawing**, so faces stay the same person. `Artemis HQ` for noisy or compressed sources. `Starlight …` models are generative (diffusion): sharper, but they can change details. | ~$0.01 per second of video | almost everything: Grok clips before a lip-sync, soft archive clips |
| `seedvr` | SeedVR2 one-step diffusion restorer | ~$0.001 per output megapixel per frame (720p → 1440p at 24 fps ≈ $0.09/s) | very soft AI footage where Proteus isn't enough; check the face hasn't changed |

Keep `--factor 2` unless the shot needs more: 720p → 1440p covers a 1080p render with room to crop.

**Content rules don't change.** An upscale is the same footage: the license, `note` and every rule of CLAUDE.md rule 3
still apply. Never use a generative model (Starlight, SeedVR2) on a real photo or news footage of a real event: it can
invent detail, which would misrepresent the event. Those get Proteus only, or no upscale.

## The face-crop lip-sync method (music videos; tested 2026-11-25)

A lip-sync model sees more mouth when the face fills its input. The test on "Removing You From Me" (ls_19, 4:25.6,
"I won't say goodbye"), kept in `episodes/2026-11-24-removing-you-from-me/work/ls-upscale-test/`:

1. **Window with handles.** Cut the shot plus about 0.6 s before and after (`--in`/`--seconds`), so the model sees the
   breath before the line and the tail after it.
2. **Upscale the whole window 2×** with Topaz Proteus (`--out`), e.g. 1280×720 → 2560×1440 (3.5 s ≈ $0.04).
3. **Crop a square around the face** from the upscaled window (the face, chin and a margin for movement; 960×960 in the
   test), fixed for the whole window.
4. **Cleaner vocals.** Separate the song's stretch with Demucs `htdemucs_ft` (`.venv-music`, `-n htdemucs_ft
   --two-stems vocals`) rather than the lyrics step's `htdemucs`, and cut the same window.
5. **Lip-sync the crop** (Kling or Sync on Replicate) with those vocals.
6. **Paste it back** into the upscaled frame at the crop's position with a feathered edge (about 110 px), then trim the
   handles off. The result is a 1440p shot, sharper overall than the 720p original.

What it showed: the face, teeth and hair come out sharper and the mouth opens more on the vowels. **Kling** kept the
shot's blue stage lighting and looked cleanest. **Sync** gave the most open mouth but recoloured the lower face warm on
some frames and smeared one fast-motion frame. A chroma fix (Sync's brightness with the source's colour) left orange
blotches where the jaw moved, so it was dropped. The steps above are done by hand with ffmpeg for now; `npm run lipsync`
doesn't crop or paste back yet.
