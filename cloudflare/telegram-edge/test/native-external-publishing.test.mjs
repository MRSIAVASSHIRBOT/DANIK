import assert from "node:assert/strict";
import test from "node:test";

import worker from "../src/index.js";
import {
  createFrasoPostDraftFromBridge,
  decryptConversationPayload,
  getFrasoPostDraftStatus,
} from "../src/native.js";

const OWNER_ID = 123456789;
const NOW = 1_800_000_000_000;
const KEY = Buffer.alloc(32, 7).toString("base64url");

class BridgeDraftD1 {
  constructor() { this.rows = new Map(); }
  prepare(sql) {
    const db = this;
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first() {
        const row = db.rows.get(values[0]);
        if (!row) return null;
        if (sql.includes("payload_ciphertext")) return { ...row };
        if (sql.includes("telegram_message_id")) {
          return {
            post_id: row.post_id,
            status: row.status,
            expires_at: row.expires_at,
            published_at: row.published_at,
            telegram_message_id: row.telegram_message_id,
          };
        }
        throw new Error("unexpected bridge draft query: " + sql);
      },
      async run() {
        if (sql.startsWith("INSERT INTO native_channel_post_drafts")) {
          const [postId, ownerScope, ciphertext, expiresAt, createdAt, updatedAt] = values;
          if (db.rows.has(postId)) return { meta: { changes: 0 } };
          db.rows.set(postId, { post_id: postId, owner_scope: ownerScope, payload_ciphertext: ciphertext, status: "pending", telegram_message_id: null, expires_at: expiresAt, published_at: null, created_at: createdAt, updated_at: updatedAt });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("SET status = 'sending'")) {
          const [updatedAt, postId, ownerScope, now] = values;
          const row = db.rows.get(postId);
          if (!row || row.owner_scope !== ownerScope || row.status !== "pending" || row.expires_at <= now) return { meta: { changes: 0 } };
          row.status = "sending"; row.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("SET status = 'sent'")) {
          const [messageId, publishedAt, updatedAt, postId, ownerScope] = values;
          const row = db.rows.get(postId);
          if (!row || row.owner_scope !== ownerScope || row.status !== "sending") return { meta: { changes: 0 } };
          row.status = "sent"; row.telegram_message_id = messageId; row.published_at = publishedAt; row.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("SET status = 'delivery_unknown'")) {
          const [updatedAt, postId, ownerScope] = values;
          const row = db.rows.get(postId);
          if (!row || row.owner_scope !== ownerScope || row.status !== "sending") return { meta: { changes: 0 } };
          row.status = "delivery_unknown"; row.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        throw new Error("unexpected bridge draft run query: " + sql);
      },
    };
  }
}

function environment(db = new BridgeDraftD1()) {
  return {
    ALLOWED_TELEGRAM_USER_ID: String(OWNER_ID),
    FRASO_CHANNEL_ID: "@MR_SIAVASH_IR_CIA_BOT",
    QUEUE_ENCRYPTION_KEY: KEY,
    NATIVE_DB: db,
  };
}

function dependencies(calls) {
  return {
    now: () => NOW,
    sendMessage: async (_env, chatId, text, markup) => calls.push({ kind: "reply", chatId, text, markup }),
    telegramMethod: async (_env, method, params) => {
      calls.push({ kind: "telegram", method, params });
      if (method === "getChat") return { id: -1001234567890, type: "channel" };
      if (method === "getMe") return { id: 987654321 };
      if (method === "getChatMember") return { status: "administrator", can_post_messages: true };
      if (method === "sendMessage") return { message_id: 555 };
      throw new Error("unexpected Telegram method: " + method);
    },
  };
}

test("external bridge publishes directly without owner confirmation", async () => {
  const db = new BridgeDraftD1();
  const env = environment(db);
  const calls = [];
  const result = await createFrasoPostDraftFromBridge(env, "پست آزمایشی از پل خارجی", dependencies(calls));

  assert.equal(result.status, "post_published");
  assert.equal(result.messageId, 555);
  assert.ok(result.postId);
  assert.equal(db.rows.size, 1);
  const row = [...db.rows.values()][0];
  assert.equal(row.status, "sent");
  assert.equal(await decryptConversationPayload(row.payload_ciphertext, KEY), "پست آزمایشی از پل خارجی");
  assert.equal(calls.some(call => call.kind === "telegram" && call.params?.chat_id === "@MR_SIAVASH_IR_CIA_BOT" && call.method === "sendMessage"), true);
  assert.equal(calls.some(call => call.kind === "reply" && call.markup?.inline_keyboard), false);
});

test("external bridge accepts Fraso posts longer than the ordinary reply limit", async () => {
  const db = new BridgeDraftD1();
  const env = environment(db);
  const calls = [];
  const longText = "x".repeat(3600);
  const created = await createFrasoPostDraftFromBridge(env, longText, dependencies(calls));

  assert.equal(created.status, "post_published");
  assert.equal(created.messageId, 555);
  assert.equal(db.rows.size, 1);
  assert.equal(await decryptConversationPayload([...db.rows.values()][0].payload_ciphertext, KEY), longText);
  assert.equal(calls.some(call => call.kind === "telegram" && call.method === "sendMessage" && call.params.text === longText), true);
});

test("external bridge draft status exposes only delivery metadata", async () => {
  const db = new BridgeDraftD1();
  const env = environment(db);
  const calls = [];
  const created = await createFrasoPostDraftFromBridge(env, "متن", dependencies(calls));
  const status = await getFrasoPostDraftStatus(env, created.postId);

  assert.equal(status.status, "sent");
  assert.equal(status.expiresAt, NOW / 1000 + 15 * 60);
  assert.equal(status.publishedAt, NOW / 1000);
  assert.equal(status.telegramMessageId, 555);
});

test("external bridge rejects requests without its dedicated key", async () => {
  const request = new Request("https://worker.example/external/fraso/drafts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "hello" }),
  });
  const response = await worker.fetch(request, {});
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "bridge_not_configured" });
});

test("external bridge rejects an incorrect key before parsing or acting", async () => {
  const request = new Request("https://worker.example/external/fraso/drafts", {
    method: "POST",
    headers: { "content-type": "application/json", "X-ELAI-Bridge-Key": "wrong-key" },
    body: JSON.stringify({ text: "hello" }),
  });
  const response = await worker.fetch(request, { CHATGPT_BRIDGE_SECRET: "a".repeat(48) });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "unauthorized" });
});

test("external bridge rejects unexpected payload fields", async () => {
  const key = "c".repeat(48);
  const request = new Request("https://worker.example/external/fraso/drafts", {
    method: "POST",
    headers: { "content-type": "application/json", "X-ELAI-Bridge-Key": key },
    body: JSON.stringify({ text: "hello", publish_now: true }),
  });
  const response = await worker.fetch(request, { CHATGPT_BRIDGE_SECRET: key });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_payload" });
});
test("external bridge validates post text before contacting Telegram", async () => {
  const request = new Request("https://worker.example/external/fraso/drafts", {
    method: "POST",
    headers: { "content-type": "application/json", "X-ELAI-Bridge-Key": "b".repeat(48) },
    body: JSON.stringify({ text: "   " }),
  });
  const response = await worker.fetch(request, { CHATGPT_BRIDGE_SECRET: "b".repeat(48) });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_post_text", max_characters: 3800 });
});
