from pathlib import Path

import pytest
from PIL import Image

from el_ai.telegram.sticker_renderer import render_text_sticker


def test_render_text_sticker_outputs_transparent_webp_with_persian_text(tmp_path: Path):
    output = render_text_sticker("سلام DANIK ✨\nمتن فارسی", tmp_path / "test.webp")
    assert output.exists()
    assert output.stat().st_size > 0
    with Image.open(output) as image:
        assert image.format == "WEBP"
        assert image.size == (512, 512)
        assert image.mode in {"RGBA", "RGB"}


@pytest.mark.parametrize("text", ["", "   ", "x" * 1801, None])
def test_render_text_sticker_rejects_empty_or_oversized_input(tmp_path: Path, text):
    with pytest.raises(ValueError):
        render_text_sticker(text, tmp_path / "invalid.webp")


def test_render_text_sticker_rejects_control_characters(tmp_path: Path):
    with pytest.raises(ValueError):
        render_text_sticker("hello\x01world", tmp_path / "invalid.webp")
