"""Speech-to-speech voice conversion with Chatterbox VC (Resemble AI, MIT), run by scripts/voice-convert.ts in .venv-tts.

Re-speaks a recording in another voice: the words, timing and phrasing come from the source, the timbre from a short
reference clip of the target voice. Long recordings are cut at their quietest moments into chunks of about --chunk
seconds (the model works best on short pieces), converted one by one and joined with a few ms of fade at each seam.

Usage: python voice_convert.py --src in.wav --target voices/collin_ro.wav --out out.wav [--chunk 20] [--device cuda]
Prints one JSON line at the end: {"seconds": ..., "chunks": ..., "convert_s": ..., "peak_vram_gb": ...}
"""
import argparse
import json
import os
import sys
import tempfile
import time

import librosa
import numpy as np
import soundfile as sf
import torch

SRC_SR = 16000  # what the S3 tokenizer reads


def cut_points(y: np.ndarray, sr: int, chunk: float) -> list[int]:
    """Sample indexes to cut at: the quietest 200 ms near every `chunk` seconds (searched from 0.7x to 1.3x)."""
    hop = int(sr * 0.02)
    rms = librosa.feature.rms(y=y, frame_length=hop * 2, hop_length=hop)[0]
    rms = np.convolve(rms, np.ones(10) / 10, mode="same")  # ~200 ms smoothing
    cuts, pos, n = [0], 0, len(y)
    while n - pos > chunk * 1.3 * sr:
        lo = (pos + int(chunk * 0.7 * sr)) // hop
        hi = min((pos + int(chunk * 1.3 * sr)) // hop, len(rms) - 1)
        best = lo + int(np.argmin(rms[lo:hi]))
        pos = best * hop
        cuts.append(pos)
    cuts.append(n)
    return cuts


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--target", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--chunk", type=float, default=20.0)
    ap.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    a = ap.parse_args()

    from chatterbox.vc import ChatterboxVC

    t0 = time.time()
    model = ChatterboxVC.from_pretrained(device=a.device)
    model.set_target_voice(a.target)
    y, _ = librosa.load(a.src, sr=SRC_SR, mono=True)
    cuts = cut_points(y, SRC_SR, a.chunk)
    pieces = []
    fade = int(model.sr * 0.008)
    with tempfile.TemporaryDirectory() as tmp:
        for i in range(len(cuts) - 1):
            seg = y[cuts[i]:cuts[i + 1]]
            f = os.path.join(tmp, f"c{i}.wav")
            sf.write(f, seg, SRC_SR)
            w = model.generate(f).squeeze(0).numpy()
            if len(w) > 2 * fade:
                ramp = np.linspace(0, 1, fade)
                w[:fade] *= ramp
                w[-fade:] *= ramp[::-1]
            pieces.append(w)
            print(f"  chunk {i + 1}/{len(cuts) - 1}: {len(seg) / SRC_SR:.1f}s", file=sys.stderr, flush=True)
    out = np.concatenate(pieces) if pieces else np.zeros(1, dtype=np.float32)
    sf.write(a.out, out, model.sr)
    vram = torch.cuda.max_memory_allocated() / 2**30 if a.device == "cuda" else 0
    print(json.dumps({"seconds": round(len(out) / model.sr, 2), "chunks": len(pieces), "convert_s": round(time.time() - t0, 1), "peak_vram_gb": round(vram, 2)}))


if __name__ == "__main__":
    main()
