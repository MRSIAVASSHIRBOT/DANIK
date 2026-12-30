"""Bounded Persian-friendly WebP text sticker renderer for DANIK Business commands.

Run as a small HTTPS reverse-proxied service:
    DANIK_STICKER_RENDERER_TOKEN=<32+ chars> python -m el_ai.telegram.sticker_renderer
Requires Pillow (already a project dependency) and a font with Arabic/Persian glyphs.
"""
from __future__ import annotations

import hmac
import json
import os
import secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageDraw, ImageFont

MAX_TEXT_CHARS = 1800
MAX_REQUEST_BYTES = 16_384
CANVAS_WIDTH = 512
CANVAS_HEIGHT = 512
OUTPUT_DIR = Path(os.environ.get("DANIK_STICKER_OUTPUT_DIR", "./sticker-output")).resolve()
PUBLIC_BASE_URL = os.environ.get("DANIK_STICKER_PUBLIC_BASE_URL", "").rstrip("/")
FONT_PATH = os.environ.get("DANIK_STICKER_FONT_PATH", "").strip()
TOKEN = os.environ.get("DANIK_STICKER_RENDERER_TOKEN", "")


def _font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """Load a configured Persian-capable font or use Pillow's safe fallback."""
    if FONT_PATH:
        return ImageFont.truetype(FONT_PATH, size=size, layout_engine=ImageFont.Layout.RAQM)
    for candidate in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf",
        "/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf",
    ):
        if Path(candidate).is_file():
            return ImageFont.truetype(candidate, size=size, layout_engine=ImageFont.Layout.RAQM)
    return ImageFont.load_default()


def render_text_sticker(text: str, destination: Path) -> Path:
    """Render bounded RTL-aware text to a Telegram static WebP sticker."""
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT_CHARS:
        raise ValueError("Text must contain 1–1800 characters")
    if any(ord(char) < 0x20 and char not in "\n\t" for char in text):
        raise ValueError("Text contains unsupported control characters")

    image = Image.new("RGBA", (CANVAS_WIDTH, CANVAS_HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle(
        (14, 14, 498, 498), radius=42,
        fill=(42, 34, 62, 245), outline=(190, 145, 255, 255), width=5,
    )
    inner = text.strip()
    font_size = 42
    font = _font(font_size)
    # Fit by measured width and line count, not a naive character count.
    while font_size > 18:
        font = _font(font_size)
        lines = []
        for paragraph in inner.splitlines() or [inner]:
            words = paragraph.split()
            if not words:
                lines.append("")
                continue
            current = words[0]
            for word in words[1:]:
                candidate = current + " " + word
                if draw.textbbox((0, 0), candidate, font=font, direction="rtl", language="fa")[2] <= 420:
                    current = candidate
                else:
                    lines.append(current)
                    current = word
            lines.append(current)
        line_height = font_size + 12
        if len(lines) * line_height <= 420 and all(
            draw.textbbox((0, 0), line, font=font, direction="rtl", language="fa")[2] <= 420
            for line in lines
        ):
            break
        font_size -= 2
    else:
        raise ValueError("Text cannot fit sticker canvas")

    total_height = len(lines) * line_height
    y = (CANVAS_HEIGHT - total_height) // 2
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=font, direction="rtl", language="fa", stroke_width=0)
        x = (CANVAS_WIDTH - (bbox[2] - bbox[0])) // 2
        draw.text(
            (x, y), line, font=font, fill=(255, 255, 255, 255),
            direction="rtl", language="fa",
        )
        y += line_height
    destination.parent.mkdir(parents=True, exist_ok=True)
    image.save(destination, format="WEBP", lossless=True, quality=90, method=6)
    return destination


class Handler(BaseHTTPRequestHandler):
    server_version = "DANIKStickerRenderer/1"

    def do_POST(self) -> None:  # noqa: N802
        if self.path != "/render":
            self.send_error(404)
            return
        if len(TOKEN) < 32:
            self.send_error(503, "Renderer token is not configured")
            return
        auth = self.headers.get("Authorization", "")
        if not hmac.compare_digest(auth, "Bearer " + TOKEN):
            self.send_error(401)
            return
        length = self.headers.get("Content-Length", "")
        if not length.isascii() or not length.isdecimal() or int(length) > MAX_REQUEST_BYTES:
            self.send_error(413)
            return
        try:
            payload = json.loads(self.rfile.read(int(length)))
            if not isinstance(payload, dict):
                raise ValueError("Request body must be an object")
            text = payload.get("text")
            if payload.get("format") != "webp" or payload.get("width") != 512 or payload.get("language") != "fa":
                raise ValueError("Unsupported render contract")
            name = secrets.token_hex(16) + ".webp"
            render_text_sticker(text, OUTPUT_DIR / name)
            if not PUBLIC_BASE_URL.startswith("https://"):
                raise ValueError("Public HTTPS base URL is not configured")
            result = {"sticker_url": PUBLIC_BASE_URL + "/" + name}
            body = json.dumps(result, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
        except (ValueError, TypeError, json.JSONDecodeError):
            self.send_error(400, "Invalid sticker request")

    def log_message(self, _format: str, *_args: object) -> None:
        # Do not log user text, authorization headers, or generated asset URLs.
        return


def main() -> None:
    if len(TOKEN) < 32:
        raise SystemExit("Set DANIK_STICKER_RENDERER_TOKEN to a random secret of at least 32 characters")
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    port = int(os.environ.get("DANIK_STICKER_RENDERER_PORT", "8088"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"DANIK sticker renderer listening on 127.0.0.1:{port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
