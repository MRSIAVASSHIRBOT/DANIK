import assert from "node:assert/strict";
import test from "node:test";

import {
  MAX_BUSINESS_STICKER_TEXT_CHARS,
  renderBusinessTextSticker,
  sendBusinessStickerBytes,
} from "../src/business_sticker.js";

function imageBindingMock(outputBytes = new Uint8Array([1, 2, 3, 4])) {
  const calls = {};
  return {
    calls,
    binding: {
      input(stream) {
        calls.svg = stream;
        return {
          draw(overlay, options) {
            calls.draw = options;
            calls.overlay = overlay;
            return {
              async output(options) {
                calls.output = options;
                return {
                  response: () => new Response(outputBytes, {
                    headers: { "content-type": "image/webp" },
                  }),
                };
              },
            };
          },
        };
      },
      text(value, options) {
        calls.text = value;
        calls.textOptions = options;
        return {
          transform(transformOptions) {
            calls.transform = transformOptions;
            return this;
          },
        };
      },
    },
  };
}

test("Cloudflare Images renders bounded Persian text to a 512px WebP canvas", async () => {
  const mock = imageBindingMock();
  const bytes = await renderBusinessTextSticker({ IMAGES: mock.binding }, "متن آزمایشی فارسی ✨");
  assert.deepEqual([...bytes], [1, 2, 3, 4]);
  assert.match(await new Response(mock.calls.svg).text(), /width="512" height="512"/);
  assert.match(mock.calls.text, /متن آزمایشی فارسی/);
  assert.equal(mock.calls.textOptions.color, "#ffffff");
  assert.equal(mock.calls.output.format, "image/webp");
  assert.equal(mock.calls.transform.width, 440);
  assert.equal(mock.calls.transform.height, 380);
});

test("Cloudflare sticker renderer refuses missing Images binding and oversized text", async () => {
  await assert.rejects(() => renderBusinessTextSticker({}, "سلام"), /binding_missing/);
  await assert.rejects(
    () => renderBusinessTextSticker({}, "x".repeat(MAX_BUSINESS_STICKER_TEXT_CHARS + 1)),
    /text_invalid/,
  );
});

test("Cloudflare Images output must be WebP and remain within Telegram's size limit", async () => {
  const invalidType = imageBindingMock();
  invalidType.binding.input = () => ({
    draw() {
      return {
        async output() {
          return { response: () => new Response(new Uint8Array([1]), {
            headers: { "content-type": "image/png" },
          }) };
        },
      };
    },
  });
  await assert.rejects(() => renderBusinessTextSticker({ IMAGES: invalidType.binding }, "سلام"), /invalid_output/);

  await assert.rejects(
    () => renderBusinessTextSticker({}, "سلام", {
      renderBusinessStickerWebP: async () => new Uint8Array(512 * 1024 + 1),
    }),
    /output_size_invalid/,
  );
});

test("sendBusinessStickerBytes uploads WebP multipart to Telegram with Business reply metadata", async () => {
  let requestUrl = "";
  let requestInit;
  const bytes = new Uint8Array([82, 73, 70, 70]);
  const result = await sendBusinessStickerBytes(
    { TELEGRAM_BOT_TOKEN: "test-token" },
    {
      business_connection_id: "business-connection-1",
      chat_id: 987654321,
      reply_parameters: { message_id: 501, allow_sending_without_reply: true },
    },
    bytes,
    {
      fetch: async (url, init) => {
        requestUrl = url;
        requestInit = init;
        return new Response(JSON.stringify({ ok: true, result: { message_id: 900 } }), {
          headers: { "content-type": "application/json" },
        });
      },
    },
  );
  assert.equal(result.message_id, 900);
  assert.equal(requestUrl, "https://api.telegram.org/bottest-token/sendSticker");
  assert.equal(requestInit.method, "POST");
  assert.ok(requestInit.body instanceof FormData);
  assert.equal(requestInit.body.get("business_connection_id"), "business-connection-1");
  assert.equal(requestInit.body.get("chat_id"), "987654321");
  assert.equal(requestInit.body.get("reply_parameters"), JSON.stringify({
    message_id: 501,
    allow_sending_without_reply: true,
  }));
  const file = requestInit.body.get("sticker");
  assert.equal(file.type, "image/webp");
  assert.equal(file.name, "sticker.webp");
  assert.deepEqual([...new Uint8Array(await file.arrayBuffer())], [...bytes]);
});

test("Telegram upload rejects unsuccessful API replies", async () => {
  await assert.rejects(() => sendBusinessStickerBytes(
    { TELEGRAM_BOT_TOKEN: "test-token" },
    { business_connection_id: "x", chat_id: 1, reply_parameters: { message_id: 2 } },
    new Uint8Array([1]),
    { fetch: async () => new Response(JSON.stringify({ ok: false }), { status: 400 }) },
  ), /upload_failed/);
});
