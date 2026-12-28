# Optional Rust spatial-audio backend

This is an isolated pilot for the existing cue-based renderer in
`src/el_ai/media/spatial_audio.py`. It is not the measured-HRTF renderer and
does not replace the existing NumPy implementation.

## Build locally

From the repository root, install the audio dependencies and maturin:

```powershell
python -m pip install -e ".[audio]"
python -m pip install "maturin>=1.17,<1.18" "psutil>=6.1,<8"
cd native/rust_audio
maturin develop --release
cd ../..
```

The Python package remains installed from the repository. The native extension
is an optional add-on and does not change the default backend.

## Enable explicitly

PowerShell:

```powershell
$env:EL_AI_SPATIAL_AUDIO_BACKEND = "rust"
```

Bash:

```bash
export EL_AI_SPATIAL_AUDIO_BACKEND=rust
```

The default remains `numpy`. Selecting `rust` without installing the extension
fails clearly; it never silently switches backends.

## Correctness and benchmark

```bash
pytest tests/test_spatial_audio.py
python scripts/benchmark_spatial_audio.py --duration-seconds 10 --warmups 10 --iterations 30
```

Install the optional benchmark-only RSS sampler before running the benchmark:
`python -m pip install "psutil>=6.1,<8"`.

The benchmark uses synthetic mono/stereo PCM only, checks output parity before
timing, alternates backend order, and reports wall-clock and process CPU timings.
It also profiles peak RSS in isolated child processes after backend imports and
input preparation; that memory pass runs separately from the timing loop. It does
not read user files, upload audio, or contact a network service.

## Resource and behavior invariants

- Mono/stereo float32 input only; sample rate 8–48 kHz.
- Same rotation/wet configuration bounds as the Python implementation.
- Non-finite input is rejected.
- Output is stereo float32 with the same frame count.
- Two bounded reflections use a ring buffer rather than full-length intermediate arrays.
- Default production behavior remains NumPy unless the owner explicitly sets
  `EL_AI_SPATIAL_AUDIO_BACKEND=rust`.

The parity suite compares NumPy and Rust for randomized mono/stereo input plus
silence, impulses and high-peak signals at 8, 16, 44.1 and 48 kHz. The extension
must pass parity tests and show a repeatable benefit on target machines before
becoming a default or a bundled dependency. Peak-memory and perceptual-quality
checks remain separate acceptance gates.
