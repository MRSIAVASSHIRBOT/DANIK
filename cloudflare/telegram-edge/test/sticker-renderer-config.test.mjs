import test from "node:test";
import assert from "node:assert/strict";

import { resolveBusinessStickerRendererConfig } from "../scripts/sticker-renderer-config.mjs";

const validToken = "renderer-secret-".padEnd(40, "x");

test("renderer deployment config stays optional when both values are absent", () => {
  assert.equal(resolveBusinessStickerRendererConfig({}), null);
  assert.equal(resolveBusinessStickerRendererConfig({
    BUSINESS_TEXT_STICKER_RENDERER_URL: "",
    BUSINESS_TEXT_STICKER_RENDERER_TOKEN: "",
  }), null);
});

test("renderer deployment config produces a plain URL and secret token binding", () => {
  const config = resolveBusinessStickerRendererConfig({
    BUSINESS_TEXT_STICKER_RENDERER_URL: "https://stickers.example.test/render",
    BUSINESS_TEXT_STICKER_RENDERER_TOKEN: validToken,
  });
  assert.equal(config.url, "https://stickers.example.test/render");
  assert.equal(config.bindings.length, 2);
  assert.deepEqual(config.bindings.map(({ name, type }) => [name, type]), [
    ["BUSINESS_TEXT_STICKER_RENDERER_URL", "plain_text"],
    ["BUSINESS_TEXT_STICKER_RENDERER_TOKEN", "secret_text"],
  ]);
  assert.equal(config.bindings[1].text, validToken);
});

test("renderer URL and token must be configured together", () => {
  assert.throws(() => resolveBusinessStickerRendererConfig({
    BUSINESS_TEXT_STICKER_RENDERER_URL: "https://stickers.example.test/render",
  }), /configured together/);
  assert.throws(() => resolveBusinessStickerRendererConfig({
    BUSINESS_TEXT_STICKER_RENDERER_TOKEN: validToken,
  }), /configured together/);
});

test("renderer token must be at least 32 characters", () => {
  assert.throws(() => resolveBusinessStickerRendererConfig({
    BUSINESS_TEXT_STICKER_RENDERER_URL: "https://stickers.example.test/render",
    BUSINESS_TEXT_STICKER_RENDERER_TOKEN: "too-short",
  }), /at least 32/);
});

test("renderer URL rejects insecure, credential-bearing and non-render endpoints", () => {
  const invalidUrls = [
    "http://stickers.example.test/render",
    "https://user:pass@stickers.example.test/render",
    "https://stickers.example.test/",
    "https://stickers.example.test/render?token=leak",
    "https://stickers.example.test/render#fragment",
    "https://stickers.example.test/other",
  ];
  for (const url of invalidUrls) {
    assert.throws(() => resolveBusinessStickerRendererConfig({
      BUSINESS_TEXT_STICKER_RENDERER_URL: url,
      BUSINESS_TEXT_STICKER_RENDERER_TOKEN: validToken,
    }), /bare HTTPS \/render endpoint/);
  }
});
