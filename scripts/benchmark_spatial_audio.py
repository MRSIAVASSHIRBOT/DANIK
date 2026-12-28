#!/usr/bin/env python3
"""Compare DANIK's NumPy and optional Rust spatial-audio backends on synthetic PCM."""
from __future__ import annotations

import argparse
import json
import os
import platform
import statistics
import sys
import time
from pathlib import Path
from typing import Callable

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from el_ai.media.spatial_audio import SpatialAudioConfig, render_spatial_audio  # noqa: E402


def percentile(values: list[float], value: float) -> float:
    ordered = sorted(values)
    index = max(0, min(len(ordered) - 1, int(np.ceil(value * len(ordered))) - 1))
    return ordered[index]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--duration-seconds", type=float, default=10.0)
    parser.add_argument("--sample-rate", type=int, default=48_000)
    parser.add_argument("--channels", type=int, choices=(1, 2), default=2)
    parser.add_argument("--warmups", type=int, default=2)
    parser.add_argument("--iterations", type=int, default=7)
    args = parser.parse_args()
    if not 0.1 <= args.duration_seconds <= 90:
        parser.error("--duration-seconds must be between 0.1 and 90")
    if not 8_000 <= args.sample_rate <= 48_000:
        parser.error("--sample-rate must be between 8000 and 48000")
    if not 1 <= args.warmups <= 10:
        parser.error("--warmups must be between 1 and 10")
    if not 3 <= args.iterations <= 30:
        parser.error("--iterations must be between 3 and 30")
    return args


def run_backend(name: str, samples: np.ndarray, sample_rate: int) -> np.ndarray:
    os.environ["EL_AI_SPATIAL_AUDIO_BACKEND"] = name
    return render_spatial_audio(
        samples,
        sample_rate,
        SpatialAudioConfig(rotation_seconds=8.0, wet=0.12),
    )


def main() -> int:
    args = parse_args()
    frame_count = int(args.duration_seconds * args.sample_rate)
    time_axis = np.arange(frame_count, dtype=np.float32) / np.float32(args.sample_rate)
    left = (0.18 * np.sin(2 * np.pi * 440 * time_axis)).astype(np.float32)
    if args.channels == 1:
        samples = left
        rust_input = samples[:, np.newaxis]
    else:
        right = (0.15 * np.sin(2 * np.pi * 660 * time_axis + 0.3)).astype(np.float32)
        samples = np.column_stack((left, right)).astype(np.float32, copy=False)
        rust_input = samples

    # Correctness is a hard precondition for performance comparison.
    numpy_output = run_backend("numpy", samples, args.sample_rate)
    rust_output = run_backend("rust", samples, args.sample_rate)
    np.testing.assert_allclose(rust_output, numpy_output, rtol=2e-5, atol=2e-6)

    workloads: dict[str, Callable[[], np.ndarray]] = {
        "numpy": lambda: run_backend("numpy", samples, args.sample_rate),
        "rust": lambda: run_backend("rust", samples, args.sample_rate),
    }
    samples_ms = {"numpy": [], "rust": []}
    cpu_ms = {"numpy": [], "rust": []}

    for _ in range(args.warmups):
        for name in ("numpy", "rust"):
            workloads[name]()

    # Alternate which implementation runs first to reduce order/thermal bias.
    for iteration in range(args.iterations):
        order = ("numpy", "rust") if iteration % 2 == 0 else ("rust", "numpy")
        for name in order:
            wall_start = time.perf_counter_ns()
            cpu_start = time.process_time_ns()
            result = workloads[name]()
            cpu_ms[name].append((time.process_time_ns() - cpu_start) / 1_000_000)
            samples_ms[name].append((time.perf_counter_ns() - wall_start) / 1_000_000)
            if result.shape != (frame_count, 2) or result.dtype != np.float32:
                raise RuntimeError(f"{name} returned an invalid output shape or dtype")

    numpy_p50 = statistics.median(samples_ms["numpy"])
    rust_p50 = statistics.median(samples_ms["rust"])
    report = {
        "schema_version": 1,
        "kind": "danik-spatial-audio-backend-comparison",
        "environment": {
            "os": platform.platform(),
            "architecture": platform.machine(),
            "python": platform.python_version(),
            "numpy": np.__version__,
        },
        "input": {
            "duration_seconds": args.duration_seconds,
            "sample_rate": args.sample_rate,
            "channels": args.channels,
            "frames": frame_count,
            "synthetic_audio": True,
        },
        "warmups_per_backend": args.warmups,
        "iterations_per_backend": args.iterations,
        "parity": {
            "passed": True,
            "rtol": 2e-5,
            "atol": 2e-6,
            "numpy_peak": float(np.max(np.abs(numpy_output))),
            "rust_peak": float(np.max(np.abs(rust_output))),
        },
        "results": {
            name: {
                "wall_ms": [round(value, 3) for value in samples_ms[name]],
                "cpu_ms": [round(value, 3) for value in cpu_ms[name]],
                "wall_p50_ms": round(statistics.median(samples_ms[name]), 3),
                "wall_p95_ms": round(percentile(samples_ms[name], 0.95), 3),
                "cpu_p50_ms": round(statistics.median(cpu_ms[name]), 3),
            }
            for name in ("numpy", "rust")
        },
        "rust_speedup_vs_numpy_p50": round(numpy_p50 / rust_p50, 3) if rust_p50 else None,
        "interpretation": (
            "Synthetic benchmark only. Hosted-runner results are not a substitute "
            "for profiling on the owner's target device."
        ),
    }
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
