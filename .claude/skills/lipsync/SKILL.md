---
name: lipsync
description: Lip-sync a music video's singing shots to the song's own vocals with npm run lipsync (Replicate, paid): Sync Labs lipsync-2-pro or Kling Lip Sync redraw the mouth of a Grok clip, Kling Avatar 2.0 or OmniHuman 1.5 make the singing shot from one still. Covers choosing the model per shot, planning the takes against the per-video budget, cutting each take to its shot, checking the takes, and the other Kling models on Replicate. Use when a music video's shot plan has singing close-ups, when the user asks for lip-sync, Kling, Kling Avatar, OmniHuman or Sync, or asks to make the singer's mouth match the song.
---

# Lip-sync (music videos)

`npm run lipsync` sends a stretch of the episode's **vocals stem** (Demucs, from `npm run lyrics`) and a source to Replicate and saves the result as a silent clip in `clips/`, credited `AI-GENERATED` with the model, source, audio window and prediction. Every call is paid and logged to `costs/ledger.jsonl`; it stops before passing `config.yaml` `budget.per_video_usd` ($5) or `per_month_usd`. Never pass `--over-budget` unless the user says so for that run.

Only the channel's own `AI-GENERATED` clips and stills or the user's `OWN WORK` can be used (the command refuses the rest): never a real, identifiable person. Singing shots are **close-ups only** (head and shoulders or tighter, front or three-quarter, mouth clear of the mic, hair and hands); wide shots never sing (the music-video skill).

## The models

Only the models turned on in `config.yaml` `lipsync.models` can run; `lipsync.default` is used without `--model`.

| `--model` | Starts from | Length | Price (Replicate) | Use it for |
|---|---|---|---|---|
| `sync` (default) | a clip in `clips/` | 0.5–20 s | ~$0.08/s | the key lines: keeps the Grok clip's motion, redraws the mouth |
| `kling` | a clip in `clips/` | 2–10 s, billed in 5 s steps | ~$0.07 a take up to 5 s | stretching the budget (about a fifth of sync's price per take), or a second try when sync smears or drifts. Clips under 720 px are upscaled for the call |
| `kling-avatar` | a still in `images/` | 2–30 s | ~$0.056/s std, ~$0.11/s `--pro` | a sung line from one still when there's no good Grok clip: made for speech **and singing**. `--prompt` steers expression and camera |
| `omnihuman` | a still in `images/` | 1–30 s | ~$0.16/s | the same job, the priciest: head, face and upper-body motion. `--prompt`, `--fast`, `--seed` |
| `latentsync` | a clip in `clips/` | 1–20 s | free (local GPU) | LatentSync 1.5 on this machine: same job as sync/kling, softer on big close-ups (256 px face). Drafts, retakes, or when the budget is spent. Setup, settings and GPU rules: the **lipsync-local** skill |

From the 2026-11-25 music video ("Removing You From Me", 19 lip-synced close-ups): sync and Kling Lip Sync takes looked equally clean frame by frame, and the user approved the preview with six Kling takes among the sync ones. Kling takes come back 0.04–0.13 s **shorter** than asked: still fine when you ask for the shot's length + 0.25 s.

## Procedure

1. **Source clips.** Make 2+ front-facing singer close-ups in Grok (the grok-imagine skill), 10 s each, mouth visible and moving, mic below the chin ("sings softly and with feeling, facing the camera, his mouth clearly visible… the microphone kept below his chin… stays fully in frame"). A profile take or one with the mic at the mouth is for whips on instrumentals, never lip-sync. For `kling-avatar`/`omnihuman`, a 16:9 close-up still with the face large and the mouth closed or relaxed.
2. **Plan the takes with the shots.** Pick the singing shots in the shot plan (a sung line's start, or a beat split inside a long line), then for each:
   - `--from` = the shot's first frame: the line's first word − 0.12 s for a cue, or the beat's time for a beat cut.
   - `--seconds` = the shot's length + 0.25 s. **A take shorter than its shot is slowed by the kit to fill it, which pulls the mouth off the words.**
   - `--in` (clips): vary it per take so reused sources look different, and keep `--in + --seconds` inside the clip.
   - Alternate sources (two clips at different in-points) and add the kit's `motion` (`whip-left`, `whip-right`, `push-in`) for quick camera swings.
   - Script the plan (the shot list as data → cut times from `timing.json` words and beats → `episode.json` shots + one `npm run lipsync` line per take), as in `episodes/2026-11-24-removing-you-from-me/work/build-shots.mjs`.
3. **Budget.** Add up the plan before any call: sync seconds × $0.08 + Kling takes × $0.07 (+ avatar seconds × $0.056). Over the cap? Move takes to `kling` (or shorten splits) rather than asking for an override. Leave ~$1 for retakes.
4. **Test one take**, look at it (step 6), then run the rest **in sequence** in the background (one call at a time; each takes ~1–2 min):
   ```
   npm run lipsync -- <slug> v_singer_a ls_01 --from 37.72 --in 0 --seconds 3.81 --model sync
   npm run lipsync -- <slug> v_singer_b ls_05 --from 79.12 --in 5.5 --seconds 3.91 --model kling
   npm run lipsync -- <slug> g_singer_cu ls_20 --from 120.39 --seconds 4 --model kling-avatar --prompt "sings with quiet intensity, slow push-in"
   ```
   Run npm commands with flags through Bash, never PowerShell (it drops the `--`).
5. **Place** each take on its shot with `"in": 0` and `"note": "AI-GENERATED FOOTAGE"`.
6. **Check every take**: a frame strip per take (`ffmpeg -i clips/ls_NN.mp4 -vf "fps=5/<dur>,scale=240:-1,tile=5x1"`): mouth moving, face whole, no warping or smear, mic clear of the mouth; and its length ≥ the shot. Retake a bad one with another model or source (`--force` to replace). In the preview, the user judges the sync by ear.
7. **Log** in `notes.md`: the plan, the models and why, the spend (`npm run costs -- <slug>`), and what each check found.

## Other Kling models on Replicate (checked 2026-11-25)

Only `kwaivgi/kling-lip-sync` and `kwaivgi/kling-avatar-v2` take an audio file. The video models (`kling-v2.6`, `kling-v3-video`, `kling-v3-omni-video`, `kling-v4.0`, `kling-v4-flash`, $0.06–0.42/s) make their own sound from a prompt and can't follow a song. `kling-v3-motion-control` / `kling-v2.6-motion-control` copy a recorded performance (a reference video, 3–30 s) onto a character image: a way to have a made-up singer copy a real take the user films of themselves, not wired into the kit yet. Replicate lists no license terms on these pages (data goes to Kuaishou); outputs are credited `AI-GENERATED` like every other model.
