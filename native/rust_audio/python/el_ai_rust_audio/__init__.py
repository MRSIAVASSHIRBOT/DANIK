"""Optional Rust backend for the bounded DANIK spatial-audio renderer."""

from ._native import render_spatial_audio

__all__ = ["render_spatial_audio"]
