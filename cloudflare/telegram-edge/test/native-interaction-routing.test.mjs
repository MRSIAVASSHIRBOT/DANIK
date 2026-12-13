import assert from "node:assert/strict";
import test from "node:test";

import { handleNativeTelegramUpdate } from "../src/native.js";

test("owner interaction commands use the native Telegram sender when no test transport is injected", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), body: JSON.parse(init.body) });
    return {
      ok: true,
      status: 200,
      async json() {
        return { ok: true, result: { message_id: 1 } };
      },
    };
  };

  try {
    const result = await handleNativeTelegramUpdate({
      ALLOWED_TELEGRAM_USER_ID: "123456789",
      TELEGRAM_BOT_TOKEN: "123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi",
    }, {
      update_id: 42,
      message: {
        text: "/interact status",
        from: { id: 123456789, is_bot: false, first_name: "Owner" },
        chat: { id: 123456789, type: "private" },
      },
    });

    assert.equal(result.status, "interaction_catalogue_shown");
    assert.equal(requests.length, 1);
    assert.match(requests[0].url, /\/bot[^/]+\/sendMessage$/);
    assert.equal(requests[0].body.chat_id, 123456789);
    assert.match(requests[0].body.text, /مرکز فرمان‌های تعاملی EL_AI/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
