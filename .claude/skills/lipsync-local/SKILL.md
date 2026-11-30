---
name: lipsync-local
description: Lip-sync a clip locally and for free with ByteDance's LatentSync 1.5 on the GPU (npm run lipsync --model latentsync): redraws the mouth of the channel's own AI clip (a Grok singer close-up) to the song's vocals, with no Replicate call and no budget. Covers setup (npm run setup:latentsync), when to pick it over the paid sync/kling models, the settings, the GPU rules, checking takes, and troubleshooting. Use when the user asks for local lip-sync, LatentSync, free lip-sync, lip-sync without paying, or when the per-video lip-sync budget is used up.
---

# Local lip-sync (LatentSync 1.5)

`npm run lipsync -- … --model latentsync` runs **ByteDance LatentSync 1.5** on this machine's GPU instead of Replicate. It does the same job as the paid `sync` and `kling` models in the **lipsync** skill: it keeps a clip's motion and redraws the mouth to the audio. Everything else about `npm run lipsync` is the same: the vocals stem from `npm run lyrics`, the `--from` / `--in` / `--seconds` window, the source check (only the channel's own `AI-GENERATED` or `OWN WORK` clips, never a real person) and the `AI-GENERATED` credit. Read the **lipsync** skill for the shot planning, the close-ups-only rule and placing takes. This skill covers only what differs.

**Status:** installed 2026-11-28 and **not yet tested on a real clip**. Make the first run a single short take (3–4 s), look at it with the user, and log the time it took and the VRAM it used in this section.

## What it is

- **Model:** LatentSync 1.5, the 256 px model (`configs/unet/stage2.yaml`), which needs 8 GB of VRAM at minimum. The RTX 4070 Laptop has exactly 8 GB. Version 1.6 (512 px, 18 GB) won't fit.
- **Code:** pinned to commit `d58c061` (21 March 2025: the 1.5 release plus fixes), in `models/latentsync/LatentSync`. Later upstream code detects faces with InsightFace, whose pretrained models are for non-commercial research only. This commit uses face-alignment (BSD-3) and MediaPipe (Apache-2.0) instead. **Don't update the checkout** without checking that.
- **Licenses:** the code is Apache-2.0. The weights (`ByteDance/LatentSync-1.5`) are under **CreativeML OpenRAIL++-M**, which allows commercial use with use-based restrictions: no impersonating real people, no deception, nothing unlawful. The kit's source rule (the channel's own AI singers only) stays inside them. The credit notes record the license.
- **Environment:** `.venv-latentsync` (Python 3.10, torch 2.4.1 CUDA 12.1, `requirements-latentsync.txt`). The weights, the face detector and the SD VAE are under `models/latentsync/` (`HF_HOME` and `TORCH_HOME` point there for each run), about 5 GB plus 5 GB for the venv.
- **Output:** 25 fps (it resamples the input itself), as long as the audio window, with the face pasted back at the clip's own resolution. `npm run lipsync` keeps the picture only (the song plays under it).

## Setup (once per machine)

```
npm run setup:latentsync
```

It clones and pins the code, creates the venv, installs the requirements and downloads the weights. It's safe to re-run: it skips what's there. Then make sure `config.yaml` has `lipsync.models.latentsync: true` (it does since 2026-11-28).

## When to pick it

| Situation | Model |
|---|---|
| The per-video or monthly lip-sync budget is spent, or the user wants no paid calls | `latentsync` |
| Lots of takes, quick drafts of a shot plan, or retakes of a shot that keeps failing | `latentsync` first, then a paid model only for the shots that need it |
| The key lines of a music video on a big, sharp face close-up | `sync` (or `kling`): LatentSync generates the mouth region at 256 px, so a face filling the frame comes out softer |
| A still has to sing (no clip) | not LatentSync: use `kling-avatar` or `omnihuman` (it only redraws clips) |

For softness on a big face, the **upscale** skill's face-crop method may help: a Topaz pass on the take, or a crop and upscale of the source first. That's untested with LatentSync.

## Run a take

```
npm run lipsync -- <slug> v_singer_a ls_01 --from 37.72 --in 0 --seconds 3.81 --model latentsync
npm run lipsync -- <slug> v_singer_a ls_01 --from 37.72 --in 0 --seconds 3.81 --model latentsync --steps 30 --seed 7 --force
```

- **Window:** 1–20 s a run, and `--seconds` = the shot's length + 0.25 s (as in the lipsync skill). The take comes back as long as the audio. If the clip window is shorter than the audio, LatentSync loops it back and forth (ping-pong), so keep `--in + --seconds` inside the clip.
- **Settings** (`config.yaml` `lipsync.latentsync`, or per run):
  - `--steps` 10–50 (default 20): more is sharper and slower.
  - `--guidance` 1.0–3.0 (default 1.5): higher follows the audio more tightly but can distort or jitter. Try 2.0 when the mouth lags the words, and drop back if the face warps.
  - `--seed` (default 1247, fixed): the same inputs repeat a take, so a retake needs a new `--seed` (or other settings).
- **Free:** no token, no budget check, no `costs/ledger.jsonl` line. The credit's generator provider is `local`, with the settings and the commit.
- **One at a time, GPU only:** it runs in the foreground of its own process. Run takes **in sequence**, in the background (`run_in_background`), and **never alongside a render, `npm run compose`, a local voicing (`--engine qwen`) or another local model**: they share the 8 GB. Before a long batch, check `nvidia-smi`. A 10 W cap at P8 means the weak power brick (memory: GPU stuck at 10 W), not a LatentSync problem.
- Run npm commands with flags through Bash, never PowerShell (it drops the `--`).

## Check every take

As in the lipsync skill, step 6: a frame strip per take (`ffmpeg -i clips/ls_NN.mp4 -vf "fps=5/<dur>,scale=240:-1,tile=5x1"`). Look for the mouth moving with the words, the face whole, no smear or seam around the jaw (LatentSync blends a generated lower face into the frame), teeth not melted, and a length ≥ the shot. In the preview, the user judges the sync by ear. Log the model, settings and what the check found in `notes.md`. For the first takes, also log how long each took.

## Troubleshooting

- **"LatentSync isn't set up"**: run `npm run setup:latentsync`.
- **Out of GPU memory**: something else is on the GPU (a render, compose, voicing, Studio's preview rendering). Stop it and retry. If it still fails at 8 GB, close other GPU apps (browsers with hardware acceleration use some).
- **Face not detected** (an error from the face detector): every frame of the window needs a visible face, front or three-quarter. Profile shots, a hand or mic over the mouth, or the face leaving the frame break it. Pick another `--in` or another clip.
- **Paths with spaces**: LatentSync passes paths to ffmpeg unquoted, so `npm run lipsync` refuses a path with a space. The repo path has none.
- **A take looks off-sync**: try `--guidance 2.0`, then a new `--seed`. If it's still off, use `sync` or `kling` for that shot.
