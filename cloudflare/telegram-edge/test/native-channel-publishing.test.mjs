import assert from "node:assert/strict";
import test from "node:test";

import {
  handleNativeTelegramCallback,
  handleNativeTelegramUpdate,
  decryptConversationPayload,
  createFrasoVideoPostFromBridge,
  createFrasoImagePostFromBridge,
} from "../src/native.js";

const OWNER_ID = 123456789;
const NOW = 1_800_000_000_000;
const KEY = Buffer.alloc(32, 9).toString("base64url");

class ChannelDraftD1 {
  constructor() {
    this.rows = new Map();
  }

  prepare(sql) {
    const db = this;
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first() {
        if (sql.includes("FROM native_channel_post_drafts WHERE post_id = ?")) {
          const row = db.rows.get(values[0]);
          return row ? { ...row } : null;
        }
        throw new Error("unexpected channel draft first query: " + sql);
      },
      async run() {
        if (sql.startsWith("INSERT INTO native_channel_post_drafts")) {
          const [postId, ownerScope, ciphertext, expiresAt, createdAt, updatedAt] = values;
          if (db.rows.has(postId)) return { meta: { changes: 0 } };
          db.rows.set(postId, {
            post_id: postId,
            owner_scope: ownerScope,
            payload_ciphertext: ciphertext,
            status: "pending",
            telegram_message_id: null,
            expires_at: expiresAt,
            published_at: null,
            created_at: createdAt,
            updated_at: updatedAt,
          });
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE native_channel_post_drafts SET status = 'cancelled'")) {
          const [updatedAt, postId, ownerScope] = values;
          const row = db.rows.get(postId);
          const expectedStatus = sql.includes("status = 'sending'") ? "sending" : "pending";
          if (!row || row.owner_scope !== ownerScope || row.status !== expectedStatus) return { meta: { changes: 0 } };
          row.status = "cancelled";
          row.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE native_channel_post_drafts SET status = 'sending'")) {
          const [updatedAt, postId, ownerScope, now] = values;
          const row = db.rows.get(postId);
          if (!row || row.owner_scope !== ownerScope || row.status !== "pending" || row.expires_at <= now) return { meta: { changes: 0 } };
          row.status = "sending";
          row.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE native_channel_post_drafts SET status = 'sent'")) {
          const [messageId, publishedAt, updatedAt, postId, ownerScope] = values;
          const row = db.rows.get(postId);
          if (!row || row.owner_scope !== ownerScope || row.status !== "sending") return { meta: { changes: 0 } };
          row.status = "sent";
          row.telegram_message_id = messageId;
          row.published_at = publishedAt;
          row.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE native_channel_post_drafts SET status = 'delivery_unknown'")) {
          const [updatedAt, postId, ownerScope] = values;
          const row = db.rows.get(postId);
          if (!row || row.owner_scope !== ownerScope || row.status !== "sending") return { meta: { changes: 0 } };
          row.status = "delivery_unknown";
          row.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        throw new Error("unexpected channel draft run query: " + sql);
      },
    };
  }
}

function environment(db = new ChannelDraftD1()) {
  return {
    ALLOWED_TELEGRAM_USER_ID: String(OWNER_ID),
    FRASO_CHANNEL_ID: "@MR_SIAVASH_IR_CIA_BOT",
    QUEUE_ENCRYPTION_KEY: KEY,
    NATIVE_DB: db,
  };
}

function ownerUpdate(text) {
  return {
    update_id: 7001,
    message: {
      text,
      from: { id: OWNER_ID },
      chat: { id: OWNER_ID, type: "private" },
    },
  };
}

function dependencies(calls, overrides = {}) {
  return {
    now: () => NOW,
    sendMessage: async (_env, chatId, text, markup) => calls.push({ kind: "reply", chatId, text, markup }),
    telegramMethod: async (_env, method, params) => {
      calls.push({ kind: "telegram", method, params });
      if (method === "getChat") return { id: -1001234567890, type: "channel" };
      if (method === "getMe") return { id: 987654321 };
      if (method === "getChatMember") return { status: "administrator", can_post_messages: true };
      if (method === "answerCallbackQuery") return true;
      if (method === "sendMessage") return { message_id: 555 };
      throw new Error("unexpected Telegram method: " + method);
    },
    ...overrides,
  };
}

test("owner /post publishes directly without an approval callback", async () => {
  const db = new ChannelDraftD1();
  const env = environment(db);
  const calls = [];
  const result = await handleNativeTelegramUpdate(env, ownerUpdate("/post سلام فراسو"), dependencies(calls));

  assert.equal(result.status, "post_published");
  assert.equal(result.messageId, 555);
  assert.equal(db.rows.size, 1);
  const row = [...db.rows.values()][0];
  assert.equal(row.status, "sent");
  assert.notEqual(row.payload_ciphertext, "سلام فراسو");
  assert.equal(await decryptConversationPayload(row.payload_ciphertext, KEY), "سلام فراسو");

  const channelSend = calls.find(call => call.kind === "telegram" && call.method === "sendMessage");
  assert.equal(channelSend.params.chat_id, "@MR_SIAVASH_IR_CIA_BOT");
  assert.equal(channelSend.params.text, "سلام فراسو");
  assert.equal(calls.some(call => call.kind === "reply" && call.markup?.inline_keyboard), false);
  assert.equal(calls.some(call => call.kind === "telegram" && call.method === "answerCallbackQuery"), false);
});

test("non-owner cannot create a Fraso post draft", async () => {
  const db = new ChannelDraftD1();
  const calls = [];
  const result = await handleNativeTelegramUpdate(environment(db), {
    update_id: 7003,
    message: {
      text: "/post unauthorized",
      from: { id: 987654321 },
      chat: { id: 987654321, type: "private" },
    },
  }, dependencies(calls));
  assert.equal(result.status, "owner_only");
  assert.equal(db.rows.size, 0);
});

test("Fraso post command refuses to draft when bot lacks channel posting rights", async () => {
  const db = new ChannelDraftD1();
  const calls = [];
  const deps = dependencies(calls, {
    telegramMethod: async (_env, method) => {
      if (method === "getChat") return { type: "channel" };
      if (method === "getMe") return { id: 987654321 };
      if (method === "getChatMember") return { status: "administrator", can_post_messages: false };
      throw new Error("unexpected Telegram method: " + method);
    },
  });
  const result = await handleNativeTelegramUpdate(environment(db), ownerUpdate("/post should not be drafted"), deps);
  assert.equal(result.status, "channel_permission_missing");
  assert.equal(db.rows.size, 0);
});


test("owner video post publishes through sendVideo and stores encrypted caption metadata", async () => {
  const db = new ChannelDraftD1();
  const env = environment(db);
  const calls = [];
  const videoUrl = "https://cdn.zsky.ai/outputs/fraso-intro.mp4?token=short-lived";
  const caption = "🌐 فراسو؛ فضایی برای یادگیری، کشف و پیوند ایده‌ها.";
  const deps = dependencies(calls, {
    downloadVideo: async (url) => {
      calls.push({ kind: "download", url });
      return new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0, 0, 0, 0, 0]);
    },
    sendVideo: async (_env, chatId, sentCaption, bytes) => {
      calls.push({ kind: "sendVideo", chatId, caption: sentCaption, byteLength: bytes.byteLength });
      return { message_id: 777 };
    },
  });

  const result = await createFrasoVideoPostFromBridge(env, caption, videoUrl, deps);

  assert.equal(result.status, "post_published");
  assert.equal(result.messageId, 777);
  assert.equal(db.rows.size, 1);
  const row = [...db.rows.values()][0];
  assert.equal(row.status, "sent");
  const storedPayload = await decryptConversationPayload(row.payload_ciphertext, KEY);
  const videoMarker = "\u0000FRASO_VIDEO_V1:";
  assert.equal(storedPayload.startsWith(videoMarker), true);
  const payload = JSON.parse(storedPayload.slice(videoMarker.length));
  assert.deepEqual(payload, { version: 1, type: "video", caption, videoUrl });
  assert.equal(calls.some((call) => call.kind === "download" && call.url === videoUrl), true);
  assert.equal(calls.some((call) => call.kind === "sendVideo" && call.chatId === "@MR_SIAVASH_IR_CIA_BOT" && call.caption === caption && call.byteLength === 16), true);
});


test("failed video download is marked cancelled before any Telegram send attempt", async () => {
  const db = new ChannelDraftD1();
  const env = environment(db);
  const calls = [];
  const deps = dependencies(calls, {
    downloadVideo: async () => { throw new Error("temporary source unavailable"); },
    sendVideo: async () => {
      calls.push({ kind: "sendVideo" });
      return { message_id: 778 };
    },
  });

  const result = await createFrasoVideoPostFromBridge(
    env,
    "معرفی کوتاه فراسو",
    "https://cdn.zsky.ai/outputs/fraso-intro.mp4?token=short-lived",
    deps,
  );

  assert.equal(result.status, "video_source_failed");
  assert.equal(db.rows.size, 1);
  assert.equal([...db.rows.values()][0].status, "cancelled");
  assert.equal(calls.some((call) => call.kind === "sendVideo"), false);
});


test("owner image post publishes through sendPhoto and stores encrypted caption metadata", async () => {
  const db = new ChannelDraftD1();
  const env = environment(db);
  const calls = [];
  const imageUrl = "https://cdn.zsky.ai/outputs/fraso-cover.png?token=short-lived";
  const caption = "🌐 فراسو؛ یادگیری، کشف و ساختن.";
  const deps = dependencies(calls, {
    downloadImage: async (url) => {
      calls.push({ kind: "downloadImage", url });
      return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    },
    sendPhoto: async (_env, chatId, sentCaption, bytes, mimeType) => {
      calls.push({ kind: "sendPhoto", chatId, caption: sentCaption, byteLength: bytes.byteLength, mimeType });
      return { message_id: 779 };
    },
  });

  const result = await createFrasoImagePostFromBridge(env, caption, imageUrl, deps);

  assert.equal(result.status, "post_published");
  assert.equal(result.messageId, 779);
  assert.equal(db.rows.size, 1);
  const row = [...db.rows.values()][0];
  assert.equal(row.status, "sent");
  const storedPayload = await decryptConversationPayload(row.payload_ciphertext, KEY);
  const imageMarker = "\u0000FRASO_IMAGE_V1:";
  assert.equal(storedPayload.startsWith(imageMarker), true);
  const payload = JSON.parse(storedPayload.slice(imageMarker.length));
  assert.deepEqual(payload, { version: 1, type: "image", caption, imageUrl });
  assert.equal(calls.some((call) => call.kind === "downloadImage" && call.url === imageUrl), true);
  assert.equal(calls.some((call) => call.kind === "sendPhoto" && call.chatId === "@MR_SIAVASH_IR_CIA_BOT" && call.caption === caption && call.byteLength === 12 && call.mimeType === "image/png"), true);
});

test("failed image download is marked cancelled before any Telegram send attempt", async () => {
  const db = new ChannelDraftD1();
  const env = environment(db);
  const calls = [];
  const deps = dependencies(calls, {
    downloadImage: async () => { throw new Error("temporary image source unavailable"); },
    sendPhoto: async () => {
      calls.push({ kind: "sendPhoto" });
      return { message_id: 780 };
    },
  });

  const result = await createFrasoImagePostFromBridge(
    env,
    "کپشن تصویر فراسو",
    "https://cdn.zsky.ai/outputs/fraso-cover.png?token=short-lived",
    deps,
  );

  assert.equal(result.status, "image_source_failed");
  assert.equal(db.rows.size, 1);
  assert.equal([...db.rows.values()][0].status, "cancelled");
  assert.equal(calls.some((call) => call.kind === "sendPhoto"), false);
});


test("invalid image bytes are rejected before Telegram sendPhoto", async () => {
  const db = new ChannelDraftD1();
  const env = environment(db);
  const calls = [];
  const deps = dependencies(calls, {
    downloadImage: async () => new Uint8Array(16),
    sendPhoto: async () => {
      calls.push({ kind: "sendPhoto" });
      return { message_id: 781 };
    },
  });

  const result = await createFrasoImagePostFromBridge(
    env,
    "کپشن تصویر فراسو",
    "https://cdn.zsky.ai/outputs/invalid-image.bin",
    deps,
  );

  assert.equal(result.status, "image_source_failed");
  assert.equal([...db.rows.values()][0].status, "cancelled");
  assert.equal(calls.some((call) => call.kind === "sendPhoto"), false);
});
