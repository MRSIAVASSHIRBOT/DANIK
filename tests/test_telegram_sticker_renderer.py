from __future__ import annotations

import json
import threading
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest
from PIL import Image

from el_ai.telegram import sticker_renderer as renderer
from el_ai.telegram.sticker_renderer import render_text_sticker


def test_render_text_sticker_outputs_transparent_webp_with_persian_text(tmp_path: Path):
    output = render_text_sticker("سلام DANIK ✨\\nمتن فارسی", tmp_path / "test.webp")
    assert output.exists()
    assert 0 < output.stat().st_size <= renderer.MAX_STICKER_BYTES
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
        render_text_sticker("hello\\x01world", tmp_path / "invalid.webp")


@pytest.fixture
def renderer_http_server(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(renderer, "OUTPUT_DIR", tmp_path / "assets")
    monkeypatch.setattr(renderer, "PUBLIC_BASE_URL", "https://stickers.example.test")
    monkeypatch.setattr(renderer, "TOKEN", "test-renderer-token-" + "x" * 32)
    server = ThreadingHTTPServer(("127.0.0.1", 0), renderer.Handler)
    server.daemon_threads = True
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield server.server_address
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


def test_renderer_http_contract_returns_fetchable_short_lived_webp(renderer_http_server):
    host, port = renderer_http_server
    connection = HTTPConnection(host, port, timeout=5)
    payload = {
        "text": "سلام DANIK",
        "format": "webp",
        "width": 512,
        "max_height": 512,
        "language": "fa",
    }
    connection.request(
        "POST",
        "/render",
        body=json.dumps(payload).encode(),
        headers={
            "Authorization": "Bearer " + "test-renderer-token-" + "x" * 32,
            "Content-Type": "application/json",
        },
    )
    response = connection.getresponse()
    assert response.status == 200
    sticker_url = json.loads(response.read())["sticker_url"]
    assert sticker_url.startswith("https://stickers.example.test/")
    asset_path = "/" + sticker_url.rsplit("/", 1)[1]

    connection.request("GET", asset_path)
    asset_response = connection.getresponse()
    webp = asset_response.read()
    assert asset_response.status == 200
    assert asset_response.getheader("Content-Type") == "image/webp"
    assert webp[:4] == b"RIFF"
    assert webp[8:12] == b"WEBP"
    assert len(webp) <= renderer.MAX_STICKER_BYTES
    connection.close()


def test_renderer_requires_auth_and_rejects_unexpected_asset_paths(renderer_http_server):
    host, port = renderer_http_server
    connection = HTTPConnection(host, port, timeout=5)
    payload = json.dumps({
        "text": "سلام",
        "format": "webp",
        "width": 512,
        "max_height": 512,
        "language": "fa",
    }).encode()
    connection.request("POST", "/render", body=payload, headers={"Content-Type": "application/json"})
    assert connection.getresponse().status == 401
    connection.request("GET", "/../../etc/passwd")
    assert connection.getresponse().status == 404
    connection.close()


@pytest.mark.parametrize(
    "url",
    [
        "http://stickers.example.test",
        "https://user:pass@stickers.example.test",
        "https://stickers.example.test/path",
        "https://stickers.example.test/?token=bad",
        "https://stickers.example.test/#fragment",
    ],
)
def test_renderer_only_accepts_bare_https_public_origin(url: str):
    assert not renderer._valid_public_base_url(url)
