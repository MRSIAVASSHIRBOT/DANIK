#!/usr/bin/env python3
"""Compare NumPy and Rust spatial-audio output for one local audio file.

The source file is read-only. Two new WAV files are written to an explicit
output directory; existing outputs are never replaced unless --overwrite is set.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from el_ai.media.spatial_audio import (  # noqa: E402
    SpatialAudioConfig,
    SpatialAudioError,
    process_spatial_audio_bytes,
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path, help="Local WAV/FLAC/OGG/MP3/M4A file")
    parser.add_argument("--output-dir", required=True, type=Path, help="Directory for two comparison WAVs")
    parser.add_argument("--rotation-seconds", type=float, default=8.0)
    parser.add_argument("--wet", type=float, default=0.12)
    parser.add_argument("--overwrite", action="store_true", help="Allow replacing the two named output files")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    source = args.input.expanduser().resolve()
    output_dir = args.output_dir.expanduser().resolve()

    if not source.is_file():
        raise SystemExit(f"Input file does not exist: {source}")
    if source.stat().st_size < 1 or source.stat().st_size > 20_000_000:
        raise SystemExit("Input file must be between 1 byte and 20 MB.")
    if source == output_dir or source.parent == output_dir:
        # Keep test artifacts separate from the source directory.
        raise SystemExit("Choose a separate output directory; the source folder is never used for outputs.")

    numpy_path = output_dir / f"{source.stem}.numpy.wav"
    rust_path = output_dir / f"{source.stem}.rust.wav"
    existing = [path for path in (numpy_path, rust_path) if path.exists()]
    if existing and not args.overwrite:
        raise SystemExit(
            "Output already exists; choose another output directory or pass --overwrite: "
            + ", ".join(str(path) for path in existing)
        )

    payload = source.read_bytes()
    config = SpatialAudioConfig(
        rotation_seconds=args.rotation_seconds,
        wet=args.wet,
        max_duration_seconds=90.0,
    )
    outputs: dict[str, bytes] = {}
    previous_backend = os.environ.get("EL_AI_SPATIAL_AUDIO_BACKEND")
    try:
        for backend in ("numpy", "rust"):
            os.environ["EL_AI_SPATIAL_AUDIO_BACKEND"] = backend
            outputs[backend] = process_spatial_audio_bytes(payload, config)
    except (SpatialAudioError, ImportError) as exc:
        raise SystemExit(f"Audio comparison failed: {exc}") from exc
    finally:
        if previous_backend is None:
            os.environ.pop("EL_AI_SPATIAL_AUDIO_BACKEND", None)
        else:
            os.environ["EL_AI_SPATIAL_AUDIO_BACKEND"] = previous_backend

    numpy_audio, numpy_rate = sf.read(io.BytesIO(outputs["numpy"]), dtype="float32", always_2d=True)
    rust_audio, rust_rate = sf.read(io.BytesIO(outputs["rust"]), dtype="float32", always_2d=True)
    if numpy_rate != rust_rate or numpy_audio.shape != rust_audio.shape:
        raise SystemExit("Output metadata mismatch: sample rates or frame/channel shapes differ.")
    if numpy_audio.shape[1] != 2 or not np.isfinite(numpy_audio).all() or not np.isfinite(rust_audio).all():
        raise SystemExit("Output validation failed: expected finite stereo PCM.")

    max_abs_error = float(np.max(np.abs(rust_audio - numpy_audio)))
    rms_error = float(np.sqrt(np.mean(np.square(rust_audio - numpy_audio))))
    parity_tolerance = 1.0 / 32768.0

    output_dir.mkdir(parents=True, exist_ok=True)
    numpy_path.write_bytes(outputs["numpy"])
    rust_path.write_bytes(outputs["rust"])

    report = {
        "source_name": source.name,
        "source_bytes": len(payload),
        "sample_rate_hz": int(numpy_rate),
        "frames": int(numpy_audio.shape[0]),
        "channels": int(numpy_audio.shape[1]),
        "duration_seconds": round(numpy_audio.shape[0] / numpy_rate, 4),
        "numpy_output": str(numpy_path),
        "rust_output": str(rust_path),
        "max_absolute_sample_error": max_abs_error,
        "rms_sample_error": rms_error,
        "pcm16_parity_tolerance": parity_tolerance,
        "within_pcm16_parity_tolerance": max_abs_error <= parity_tolerance,
        "note": "Numerical parity does not establish perceptual equivalence; listen to both outputs.",
    }
    print(json.dumps(report, indent=2))
    return 0 if report["within_pcm16_parity_tolerance"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
