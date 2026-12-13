import assert from "node:assert/strict";
import test from "node:test";

import { handleNativeInteractionCommand } from "../src/interaction_suite.js";

const KEY = "A".repeat(43);

function fakeDb() {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      return {
        values: [],
        bind(...values) { this.values = values; return this; },
        async first() { return null; },
        async all() { return { results: [] }; },
        async run() {
          calls.push({ sql, values: this.values });
          return { meta: { changes: 1 } };
        },
      };
    },
  };
}

test("unrelated slash commands are left for the existing native router", async () => {
  const env = {};
  assert.equal(await handleNativeInteractionCommand(env, { text: "/help", chatId: 1 }), null);
  assert.equal(await handleNativeInteractionCommand(env, { text: "/website", chatId: 1 }), null);
  assert.equal(await handleNativeInteractionCommand(env, { text: "/start", chatId: 1 }), null);
  assert.equal(await handleNativeInteractionCommand(env, { text: "/quiz Q | A ; B", chatId: 1 }), null);
  assert.equal(await handleNativeInteractionCommand(env, { text: "/stop", chatId: 1 }), null);
});

test("stateless text effects respond without accessing persistent storage", async () => {
  const replies = [];
  const result = await handleNativeInteractionCommand({}, { text: ".hack demo", chatId: 7, isOwner: false }, {
    sendMessage: async (_env, chatId, text) => replies.push({ chatId, text }),
  }, 1797180000000);
  assert.equal(result.status, "interaction_replied");
  assert.match(replies[0].text, /شبیه‌ساز نمایشی/);
  assert.match(replies[0].text, /هیچ دستگاه یا حسابی/);
});

test("public stateless commands work without owner privileges", async () => {
  const replies = [];
  const result = await handleNativeInteractionCommand({}, { text: "/joke", chatId: 9, isOwner: false }, {
    sendMessage: async (_env, chatId, text) => replies.push({ chatId, text }),
  }, 1797180000000);
  assert.equal(result.status, "interaction_replied");
  assert.equal(replies.length, 1);
  assert.equal(replies[0].chatId, 9);
});

test("owner-only persistent commands reject non-owners", async () => {
  const replies = [];
  const result = await handleNativeInteractionCommand({ NATIVE_DB: fakeDb() }, { text: ".save secret", chatId: 9, isOwner: false }, {
    sendMessage: async (_env, _chatId, text) => replies.push(text),
  }, 1797180000000);
  assert.equal(result.status, "owner_only");
  assert.match(replies[0], /فقط در فضای خصوصی مالک/);
});

test("promise records are encrypted before being written to D1", async () => {
  const db = fakeDb();
  const replies = [];
  const result = await handleNativeInteractionCommand({ NATIVE_DB: db, QUEUE_ENCRYPTION_KEY: KEY }, {
    text: ".save private commitment", chatId: 1, isOwner: true,
  }, { sendMessage: async (_env, _chatId, text) => replies.push(text) }, 1797180000000);
  assert.equal(result.status, "promise_saved");
  assert.equal(db.calls.length, 1);
  assert.match(db.calls[0].sql, /INSERT INTO native_interaction_records/);
  assert.doesNotMatch(db.calls[0].values[3], /private commitment/);
  assert.match(replies[0], /ذخیره شد/);
});

test("platform-limited commands explain the real Bot API boundary", async () => {
  const replies = [];
  const result = await handleNativeInteractionCommand({ NATIVE_DB: fakeDb() }, {
    text: ".burn 10s", chatId: 1, isOwner: true,
  }, { sendMessage: async (_env, _chatId, text) => replies.push(text) }, 1797180000000);
  assert.equal(result.status, "platform_limited");
  assert.match(replies[0], /تضمین/);
});

test("fun hub dispatches supported public effects without a database", async () => {
  const replies = [];
  const result = await handleNativeInteractionCommand({}, {
    text: ".fun joke", chatId: 12, isOwner: false,
  }, { sendMessage: async (_env, chatId, text) => replies.push({ chatId, text }) }, 1797180000000);
  assert.equal(result.status, "interaction_replied");
  assert.equal(replies.length, 1);
  assert.equal(replies[0].chatId, 12);
});

test("interaction hub lists the consolidated private command family for the owner", async () => {
  const replies = [];
  const result = await handleNativeInteractionCommand({}, {
    text: ".interact status", chatId: 1, isOwner: true,
  }, { sendMessage: async (_env, _chatId, text) => replies.push(text) }, 1797180000000);
  assert.equal(result.status, "interaction_catalogue_shown");
  assert.match(replies[0], /محدودیت‌های Bot API/);
});

test("interaction hub rejects its management catalogue for non-owners", async () => {
  const replies = [];
  const result = await handleNativeInteractionCommand({}, {
    text: ".interact", chatId: 2, isOwner: false,
  }, { sendMessage: async (_env, _chatId, text) => replies.push(text) }, 1797180000000);
  assert.equal(result.status, "owner_only");
});
