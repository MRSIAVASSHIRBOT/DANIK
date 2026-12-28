# DANIK Rust Spatial Audio — Owner Device Test

This is an opt-in pilot. NumPy remains the default backend. Nothing in this guide changes the production bot, Telegram publishing, or deployment.

## What this test proves

1. The native Rust extension builds and imports on the test machine.
2. The existing parity suite passes on that machine.
3. A local audio file can be processed by both backends and the resulting stereo PCM-16 WAV files can be compared.
4. The owner can listen to both files and report any audible difference.

A numerical match does not prove perceptual equivalence. Do not enable Rust by default based only on this test.

## Supported local test input

The real-file comparison tool accepts a local WAV, FLAC, OGG, MP3 or M4A file, up to 20 MB and 90 seconds, with mono/stereo audio and an 8–48 kHz sample rate. The source file is read only. The tool writes two new files into an explicitly supplied output directory and refuses to overwrite them unless --overwrite is passed. Processing happens locally; the tool does not upload audio or contact Telegram.

Use an audio sample you own or are allowed to test. Do not use private voice messages or someone else's recording without permission.

## Prerequisites

- Python 3.11
- Rust toolchain 1.85 or newer (rustc --version, cargo --version)
- Git
- A C/C++ linker toolchain appropriate to the OS (Visual Studio C++ Build Tools on Windows; build-essential on Debian/Ubuntu)
- On Windows, run commands from PowerShell in the repository root.

## 1. Get the pilot branch

If the repository is already cloned:

~~~bash
git fetch origin pull/355/head:refs/heads/pr-355-rust-audio
git switch pr-355-rust-audio
git rev-parse --short HEAD
~~~

The expected pilot head at the time this guide was written is dbbb4ed or a later commit on PR #355. If GitHub has advanced the PR, use the latest head rather than pinning an old commit.

## 2. Create an isolated Python environment

### Windows PowerShell

~~~powershell
py -3.11 -m venv .venv-rust-audio
.\.venv-rust-audio\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install "numpy>=1.26,<3" "soundfile>=0.12,<1" "av>=18.1.1,<19" pytest psutil "maturin>=1.17,<1.18"
python -m pip install -e . --no-deps
~~~

### Linux

~~~bash
python3.11 -m venv .venv-rust-audio
source .venv-rust-audio/bin/activate
python -m pip install --upgrade pip
python -m pip install "numpy>=1.26,<3" "soundfile>=0.12,<1" "av>=18.1.1,<19" pytest psutil "maturin>=1.17,<1.18"
python -m pip install -e . --no-deps
~~~

## 3. Build and install the optional Rust extension

Run from the repository root in the activated environment:

~~~bash
cargo fmt --manifest-path native/rust_audio/Cargo.toml -- --check
maturin develop --release --manifest-path native/rust_audio/Cargo.toml
python -c "import el_ai_rust_audio; print('Rust extension import: OK')"
~~~

If the native build fails, stop here and keep using NumPy. Do not copy native binaries from another operating system or Python version.

## 4. Run automated tests

~~~bash
python -m pytest -q tests/test_spatial_audio.py
~~~

Expected: all tests pass; the Rust parity cases must not be skipped. If the output says Rust tests were skipped, the extension was not installed into the active Python environment.

## 5. Compare a real local audio file

Choose a short, non-sensitive sample first. Example for Windows:

~~~powershell
python scripts/compare_spatial_audio_file.py --input "C:\Audio\sample.wav" --output-dir ".\artifacts\owner-audio-check"
~~~

Example for Linux:

~~~bash
python scripts/compare_spatial_audio_file.py --input "$HOME/audio/sample.wav" --output-dir "./artifacts/owner-audio-check"
~~~

The tool writes:
- <source-name>.numpy.wav
- <source-name>.rust.wav

It prints the sample rate, frame count, duration, maximum absolute sample error and RMS sample error. Exit code 0 means the decoded PCM-16 outputs are within one PCM-16 least-significant-step tolerance; exit code 2 means the tolerance was exceeded. Both output files are retained for listening even when the tolerance is exceeded. The original source is not modified.

Listen to both files using the same player, volume and headphones/speakers. Compare:
- clicks, pops, dropouts or unexpected silence;
- left/right movement and channel balance;
- clipping, harshness, distortion or excessive echo;
- whether the sound is noticeably different from the NumPy reference.

Do not judge quality from the numerical report alone.

## 6. Capture machine details and optional benchmark

Record the environment:

~~~bash
python -c "import platform,sys; print('OS:',platform.platform()); print('Python:',sys.version); print('CPU:',platform.processor())"
rustc --version
cargo --version
~~~

Optional synthetic benchmark (not a real-file or perceptual test):

~~~bash
python scripts/benchmark_spatial_audio.py --duration-seconds 10 --warmups 10 --iterations 30
~~~

Keep the JSON report with the OS/CPU details. Compare results only against a NumPy run on the same machine and under similar load.

## 7. Rollback

The test script selects each backend explicitly and restores the previous environment setting after it finishes. For the application itself, leave the setting unset or set it to NumPy:

### Windows PowerShell

~~~powershell
Remove-Item Env:EL_AI_SPATIAL_AUDIO_BACKEND -ErrorAction SilentlyContinue
# or explicitly:
$env:EL_AI_SPATIAL_AUDIO_BACKEND = "numpy"
~~~

### Linux

~~~bash
unset EL_AI_SPATIAL_AUDIO_BACKEND
# or explicitly:
export EL_AI_SPATIAL_AUDIO_BACKEND=numpy
~~~

To test Rust explicitly in a separate application process, set EL_AI_SPATIAL_AUDIO_BACKEND=rust only for that process. If the extension is missing or fails to import, the application raises a clear error; it does not silently fall back.

## What to report after the test

Send back:
1. OS and version, Python version, CPU model and Rust version.
2. Whether the native extension imported.
3. The complete pytest summary, including skipped tests.
4. The JSON report from the real-file comparison (remove local file paths if desired).
5. Whether both files played and any audible difference noticed.

Do not send the audio file itself unless it is necessary and you have permission to share it.

## Acceptance gate

Keep NumPy as the default until all of these are true:
- owner-device build and parity pass;
- real-file decode/render/encode completes without errors;
- no unexplained audible regressions are reported;
- performance is measured on the target machine;
- the pilot is reviewed and a rollback path is confirmed.

This guide is for the isolated PR #355 pilot only. It does not authorize merging, production rollout, automatic Telegram publication, or changing the measured-HRTF/SciPy renderer.
