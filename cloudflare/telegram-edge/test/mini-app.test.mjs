import assert from "node:assert/strict";
import test from "node:test";
import { Script } from "node:vm";
import { createHmac } from "node:crypto";

import worker from "../src/index.js";
import { buildMiniAppPage } from "../src/mini_app.js";
import { decryptConversationPayload, decryptNativeTaskPayload, decryptNativeMemoryPayload, encryptConversationPayload } from "../src/native.js";

const OWNER_ID = 123456789;
const BOT_TOKEN = "123456789:" + "B".repeat(35);
const KEY = Buffer.alloc(32, 7).toString("base64url");

function initData(userId = OWNER_ID) {
  const values = new URLSearchParams();
  values.set("auth_date", String(Math.floor(Date.now() / 1000)));
  values.set("query_id", "AAEAAExampleQuery");
  values.set("user", JSON.stringify({ id: userId, first_name: "Test" }));
  const dataCheckString = [...values.entries()]
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => key + "=" + value)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  values.set("hash", createHmac("sha256", secret).update(dataCheckString).digest("hex"));
  return values.toString();
}

class MiniAppD1 {
  constructor() {
    this.tasks = [];
    this.memories = [];
    this.reminders = [];
    this.channelDrafts = new Map();
    this.sessions = new Map([["default", { session_id: "default", owner_scope: "owner", name: "گفت‌وگوی اصلی", created_at: 0, updated_at: 0 }]]);
    this.activeSessionId = "default";
    this.modelId = null;
    this.responseStyle = "balanced";
    this.toolAudits = [];
    this.rateLimits = new Map();
  }
  prepare(sql) {
    const db = this;
    return {
      values: [],
      bind(...values) { this.values = values; return this; },
      async first() {
        if (sql.includes("FROM native_channel_post_drafts WHERE post_id = ?")) {
          const row = db.channelDrafts.get(this.values[0]);
          if (!row) return null;
          return { post_id: row.post_id, payload_ciphertext: row.payload_ciphertext, status: row.status, expires_at: row.expires_at, published_at: row.published_at, telegram_message_id: row.telegram_message_id };
        }
        if (sql.includes("SELECT model_id FROM native_model_preferences")) return db.modelId ? { model_id: db.modelId } : null;
        if (sql.includes("SELECT response_style FROM native_owner_preferences")) return { response_style: db.responseStyle };
        if (sql.includes("SELECT active_session_id FROM native_owner_session_state")) return { active_session_id: db.activeSessionId };
        if (sql.includes("SELECT task_id FROM native_tasks")) {
          const [taskId, scope] = this.values;
          const row = db.tasks.find(item => item.task_id === taskId && item.owner_scope === scope);
          return row ? { task_id: row.task_id } : null;
        }
        if (sql.includes("SELECT session_id FROM native_conversation_sessions")) {
          const row = db.sessions.get(this.values[1]);
          return row && this.values[0] === "owner" ? { session_id: row.session_id } : null;
        }
        if (sql.includes("SELECT 1 FROM native_tool_audit")) return { ready: true };
        if (sql.includes("INSERT INTO native_rate_limits")) {
          const [scope, windowStart] = this.values;
          const previous = db.rateLimits.get(scope);
          const next = !previous || previous.window_start !== windowStart
            ? { window_start: windowStart, request_count: 1 }
            : { window_start: windowStart, request_count: previous.request_count + 1 };
          db.rateLimits.set(scope, next);
          return { request_count: next.request_count };
        }
        throw new Error("unexpected first query: " + sql);
      },
      async all() {
        if (sql.includes("FROM native_tasks")) return { results: db.tasks.filter(row => row.owner_scope === "owner").sort((a, b) => (a.status === b.status ? b.created_at - a.created_at : a.status === "open" ? -1 : 1)).slice(0, 100).map(row => ({ ...row })) };
        if (sql.includes("FROM native_memory_items")) return { results: db.memories.filter(row => row.owner_scope === "owner").slice(0, 20) };
        if (sql.includes("FROM native_reminders")) return { results: db.reminders.filter(row => row.owner_scope === "owner" && row.status === "pending").slice(0, 20) };
        if (sql.includes("FROM native_conversation_sessions")) return { results: [...db.sessions.values()].map(row => ({ ...row })) };
        throw new Error("unexpected all query: " + sql);
      },
      async run() {
        if (sql.includes("INSERT INTO native_channel_post_drafts")) {
          const [post_id, owner_scope, payload_ciphertext, expires_at, created_at, updated_at] = this.values;
          db.channelDrafts.set(post_id, { post_id, owner_scope, payload_ciphertext, status: "pending", telegram_message_id: null, expires_at, published_at: null, created_at, updated_at });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("UPDATE native_channel_post_drafts SET status = 'sending'")) {
          const [updated_at, post_id, owner_scope, now] = this.values;
          const row = db.channelDrafts.get(post_id);
          if (!row || row.owner_scope !== owner_scope || row.status !== "pending" || row.expires_at <= now) return { meta: { changes: 0 } };
          row.status = "sending"; row.updated_at = updated_at;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("UPDATE native_channel_post_drafts SET status = 'sent'")) {
          const [telegram_message_id, published_at, updated_at, post_id, owner_scope] = this.values;
          const row = db.channelDrafts.get(post_id);
          if (!row || row.owner_scope !== owner_scope || row.status !== "sending") return { meta: { changes: 0 } };
          row.status = "sent"; row.telegram_message_id = telegram_message_id; row.published_at = published_at; row.updated_at = updated_at;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("UPDATE native_channel_post_drafts SET status = 'delivery_unknown'")) {
          const [updated_at, post_id, owner_scope] = this.values;
          const row = db.channelDrafts.get(post_id);
          if (!row || row.owner_scope !== owner_scope || row.status !== "sending") return { meta: { changes: 0 } };
          row.status = "delivery_unknown"; row.updated_at = updated_at;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("INSERT INTO native_model_preferences")) { db.modelId = this.values[1]; return { meta: { changes: 1 } }; }
        if (sql.includes("INSERT INTO native_owner_preferences")) { db.responseStyle = this.values[1]; return { meta: { changes: 1 } }; }
        if (sql.includes("INSERT INTO native_conversation_sessions")) {
          const [session_id, owner_scope, name, created_at, updated_at] = this.values;
          db.sessions.set(session_id, { session_id, owner_scope, name, created_at, updated_at });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("INSERT INTO native_owner_session_state")) { db.activeSessionId = this.values[1]; return { meta: { changes: 1 } }; }
        if (sql.includes("UPDATE native_conversation_sessions SET name")) {
          const [name, updated_at, scope, sessionId] = this.values;
          const row = db.sessions.get(sessionId);
          if (!row || scope !== "owner") return { meta: { changes: 0 } };
          row.name = name; row.updated_at = updated_at;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("INSERT INTO native_tool_audit")) {
          const [owner_scope, update_id, tool_id, status, duration_ms, created_at] = this.values;
          db.toolAudits.push({ owner_scope, update_id, tool_id, status, duration_ms, created_at });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("INSERT INTO native_tasks")) {
          const [task_id, owner_scope, title_ciphertext, created_at, updated_at] = this.values;
          db.tasks.push({ task_id, owner_scope, title_ciphertext, status: "open", created_at, updated_at });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("UPDATE native_tasks SET status = ?")) {
          const [status, updated_at, task_id, scope] = this.values;
          const row = db.tasks.find(item => item.task_id === task_id && item.owner_scope === scope);
          if (row) { row.status = status; row.updated_at = updated_at; }
          return { meta: { changes: row ? 1 : 0 } };
        }
        if (sql.includes("UPDATE native_tasks SET title_ciphertext = ?")) {
          const [title_ciphertext, updated_at, task_id, scope] = this.values;
          const row = db.tasks.find(item => item.task_id === task_id && item.owner_scope === scope);
          if (row) { row.title_ciphertext = title_ciphertext; row.updated_at = updated_at; }
          return { meta: { changes: row ? 1 : 0 } };
        }
        if (sql.includes("INSERT INTO native_memory_items")) {
          const [memory_id, owner_scope, content_ciphertext, created_at] = this.values;
          db.memories.push({ memory_id, owner_scope, content_ciphertext, created_at });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("UPDATE native_memory_items SET content_ciphertext = ?")) {
          const [content_ciphertext, memory_id, scope] = this.values;
          const row = db.memories.find(item => item.memory_id === memory_id && item.owner_scope === scope);
          if (row) row.content_ciphertext = content_ciphertext;
          return { meta: { changes: row ? 1 : 0 } };
        }
        if (sql.includes("DELETE FROM native_memory_items")) {
          const [memory_id, scope] = this.values;
          const before = db.memories.length;
          db.memories = db.memories.filter(item => !(item.memory_id === memory_id && item.owner_scope === scope));
          return { meta: { changes: before - db.memories.length } };
        }
        if (sql.includes("INSERT INTO native_reminders")) {
          const [reminder_id, owner_scope, payload_ciphertext, due_at, created_at, updated_at] = this.values;
          db.reminders.push({ reminder_id, owner_scope, payload_ciphertext, due_at, status: "pending", created_at, updated_at });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("UPDATE native_reminders SET payload_ciphertext = ?")) {
          const [payload_ciphertext, due_at, updated_at, reminder_id, scope] = this.values;
          const row = db.reminders.find(item => item.reminder_id === reminder_id && item.owner_scope === scope && item.status === "pending");
          if (row) { row.payload_ciphertext = payload_ciphertext; row.due_at = due_at; row.updated_at = updated_at; }
          return { meta: { changes: row ? 1 : 0 } };
        }
        if (sql.includes("UPDATE native_reminders SET status = 'cancelled'")) {
          const [updated_at, reminder_id, scope] = this.values;
          const row = db.reminders.find(item => item.reminder_id === reminder_id && item.owner_scope === scope && item.status === "pending");
          if (row) { row.status = "cancelled"; row.updated_at = updated_at; }
          return { meta: { changes: row ? 1 : 0 } };
        }
        throw new Error("unexpected run query: " + sql);
      },
    };
  }
}

function createEnv() {
  const DB = {
    lastSeenAt: null,
    hubStatus: null,
    prepare(sql) {
      return {
        async first() {
          if (sql.includes("FROM bridge_runtime_status")) {
            return DB.lastSeenAt === null ? null : { last_seen_at: DB.lastSeenAt };
          }
          if (sql.includes("FROM bridge_hub_status")) {
            return DB.hubStatus;
          }
          throw new Error("unexpected bridge status query: " + sql);
        },
      };
    },
  };
  return {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    ALLOWED_TELEGRAM_USER_ID: String(OWNER_ID),
    AI_MODEL: "@cf/meta/llama-3.1-8b-instruct-fast",
    AI_ALLOWED_MODELS: "@cf/meta/llama-3.1-8b-instruct-fast,@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    FRASO_CHANNEL_ID: "@MR_SIAVASH_IR_CIA_BOT",
    QUEUE_ENCRYPTION_KEY: KEY,
    NATIVE_DB: new MiniAppD1(),
    DB,
  };
}

async function call(env, path, method = "GET", payload, signed = initData()) {
  const headers = { "X-Telegram-Init-Data": signed };
  if (payload !== undefined) headers["content-type"] = "application/json";
  return worker.fetch(new Request("https://example.test" + path, {
    method, headers, body: payload === undefined ? undefined : JSON.stringify(payload),
  }), env);
}

test("serves the Mini App with Telegram-only framing and no-store headers", async () => {
  const response = await worker.fetch(new Request("https://example.test/app"), createEnv());
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /DANIK/);
  assert.match(html, /data-theme/);
  assert.match(html, /color-scheme:light dark/);
  assert.match(html, /--accent:#8978e8;/);
  assert.match(html, /--muted:#6e6a83/);
  assert.match(html, /color:#211744/);
  assert.match(html, /--accent:#b3a5ff;/);
  assert.match(html, /content="#f6f5fb"/);
  assert.doesNotMatch(html, /#16a995|#54d5bd|#08796f|#4ccdb5/);
  assert.doesNotMatch(html, /MR_SIAVASH_EL_AI|\bHUB\b|EL_AI/);
  assert.match(html, /telegram-web-app\.js/);
  assert.match(html, /راهنمای فرمان‌ها/);
  assert.match(html, /command-search/);
  assert.match(html, /workspace-grid/);
  assert.match(html, /hero-actions/);
  assert.match(html, /refresh-workspace/);
  assert.match(html, /aria-selected="true"/);
  assert.match(html, /nav button\[aria-selected="true"\]/);
  assert.match(html, /id="tab-overview"/);
  assert.match(html, /id="tab-assistant"/);
  assert.match(html, /id="panel-assistant"/);
  assert.match(html, /id="tab-tools"/);
  assert.match(html, /id="panel-tools"/);
  assert.match(html, /data-tool-form="calculator.evaluate"/);
  assert.match(html, /data-tool-form="text.count"/);
  assert.match(html, /data-tool-form="json.validate"/);
  assert.match(html, /data-tool-form="wikipedia.curated_lookup"/);
  assert.match(html, /data-action="rename-session"/);
  assert.match(html, /TASK PLANNER/);
  assert.match(html, /id="task-priority"/);
  assert.match(html, /id="task-category"/);
  assert.match(html, /id="task-due"/);
  assert.match(html, /id="task-filter"/);
  assert.match(html, /id="task-search"/);
  assert.match(html, /REMINDER MANAGER/);
  assert.match(html, /id="reminder-search"/);
  assert.match(html, /id="reminder-cancel-edit"/);
  assert.match(html, /PRIVATE KNOWLEDGE/);
  assert.match(html, /id="memory-search"/);
  assert.match(html, /id="memory-filter"/);
  assert.match(html, /id="memory-pinned"/);
  assert.match(html, /id="memory-cancel-edit"/);

  assert.match(html, /form\[data-session-rename\]/);
  assert.match(response.headers.get("content-security-policy"), /frame-ancestors https:\/\/web\.telegram\.org/);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("generated Mini App inline JavaScript parses after template escaping", async () => {
  const response = buildMiniAppPage();
  const html = await response.text();
  const match = html.match(/<script>\s*([\s\S]*?)<\/script>/);
  assert.ok(match, "expected the inline Mini App script");
  assert.doesNotThrow(() => new Script(match[1]));
});

test("blocks requests without valid Telegram owner initData", async () => {
  const env = createEnv();
  const response = await call(env, "/mini-app/api/dashboard", "GET", undefined, "");
  assert.equal(response.status, 401);
  const otherOwner = await call(env, "/mini-app/api/dashboard", "GET", undefined, initData(OWNER_ID + 1));
  assert.equal(otherOwner.status, 401);
});

test("returns the current command catalogue only to the authenticated owner", async () => {
  const env = createEnv();
  const response = await call(env, "/mini-app/api/commands");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.publicCommands.length, 10);
  assert.equal(body.ownerCommands.length, 63);
  for (const command of ["agents", "agent", "post", "chatgptconnect", "devices", "deviceopen", "devicestatus", "winprocesses", "telegramstatus", "telegramcheck", "bizread", "bizsuggest", "bizsummarize", "biztranslate", "bizsticker"]) {
    assert.ok(body.ownerCommands.some(item => item.command === command));
  }
  assert.ok(body.publicCommands.some(item => item.command === "help"));
  assert.ok(body.ownerCommands.some(item => item.command === "calc"));
  assert.ok(body.ownerCommands.some(item => item.command === "bizname"));
  const denied = await call(env, "/mini-app/api/commands", "GET", undefined, initData(OWNER_ID + 1));
  assert.equal(denied.status, 401);
});

test("reports Local Bridge liveness without claiming HUB pairing", async () => {
  const env = createEnv();
  let response = await call(env, "/mini-app/api/connection");
  assert.equal(response.status, 200);
  let body = await response.json();
  assert.equal(body.local_bridge.online, false);
  assert.equal(body.local_bridge.last_seen_at, null);
  assert.equal(body.hub_pairing.status, "unknown");
  assert.deepEqual(body.hub_pairing.scopes, []);

  env.DB.lastSeenAt = Math.floor(Date.now() / 1000) - 5;
  env.DB.hubStatus = {
    status: "authenticated",
    scopes_json: JSON.stringify(["status:read", "tasks:read"]),
    checked_at: Math.floor(Date.now() / 1000) - 3,
  };
  response = await call(env, "/mini-app/api/connection");
  body = await response.json();
  assert.equal(body.local_bridge.online, true);
  assert.ok(body.local_bridge.age_seconds <= 45);
  assert.equal(body.hub_pairing.status, "authenticated");
  assert.deepEqual(body.hub_pairing.scopes, ["status:read", "tasks:read"]);

  env.DB.hubStatus.checked_at = Math.floor(Date.now() / 1000) - 120;
  response = await call(env, "/mini-app/api/connection");
  body = await response.json();
  assert.equal(body.hub_pairing.status, "stale");
  assert.deepEqual(body.hub_pairing.scopes, ["status:read", "tasks:read"]);

  env.DB.lastSeenAt = Math.floor(Date.now() / 1000) - 60;
  response = await call(env, "/mini-app/api/connection");
  body = await response.json();
  assert.equal(body.local_bridge.online, false);

  const denied = await call(env, "/mini-app/api/connection", "GET", undefined, initData(OWNER_ID + 1));
  assert.equal(denied.status, 401);
});


test("Mini App Fraso Studio is owner-only and publishes directly without confirmation", async () => {
  const page = await buildMiniAppPage().text();
  assert.ok(page.includes("استودیوی انتشار فراسو"));
  assert.ok(page.includes("fraso-form"));
  const env = createEnv();
  const originalFetch = globalThis.fetch;
  const telegramCalls = [];
  globalThis.fetch = async (input, init = {}) => {
    const method = String(input).split("/").pop();
    const params = JSON.parse(init.body || "{}");
    telegramCalls.push({ method, params });
    let result = true;
    if (method === "getChat") result = { id: -1001234567890, type: "channel" };
    if (method === "getMe") result = { id: 987654321 };
    if (method === "getChatMember") result = { status: "administrator", can_post_messages: true };
    if (method === "sendMessage") result = { message_id: 555 };
    return new Response(JSON.stringify({ ok: true, result }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    let response = await call(env, "/mini-app/api/fraso/drafts", "POST", { text: "پست آزمایشی فراسو" });
    const created = await response.json();
    assert.equal(response.status, 200, JSON.stringify({ created, telegramCalls }));
    assert.equal(created.status, "post_published");
    assert.equal(created.message_id, 555);
    const row = env.NATIVE_DB.channelDrafts.get(created.post_id);
    assert.ok(row);
    assert.equal(row.status, "sent");
    assert.equal(await decryptConversationPayload(row.payload_ciphertext, KEY), "پست آزمایشی فراسو");
    const publication = telegramCalls.find(call => call.method === "sendMessage" && call.params.chat_id === "@MR_SIAVASH_IR_CIA_BOT");
    assert.ok(publication);
    assert.equal(publication.params.text, "پست آزمایشی فراسو");
    assert.equal(telegramCalls.some(call => call.method === "sendMessage" && call.params.chat_id === OWNER_ID && String(call.params.text).includes("پیش‌نمایش پست کانال فراسو")), false);
    response = await call(env, "/mini-app/api/fraso/drafts/" + created.post_id);
    const status = await response.json();
    assert.equal(response.status, 200);
    assert.equal(status.status, "sent");
    assert.equal(status.telegramMessageId, 555);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Mini App Fraso endpoint rejects non-owner and invalid text", async () => {
  const env = createEnv();
  let response = await call(env, "/mini-app/api/fraso/drafts", "POST", { text: "متن" }, initData(OWNER_ID + 1));
  assert.equal(response.status, 401);
  response = await call(env, "/mini-app/api/fraso/drafts", "POST", { text: " " });
  assert.equal(response.status, 400);
});
test("loads and updates owner assistant settings and safe sessions", async () => {
  const env = createEnv();
  let response = await call(env, "/mini-app/api/assistant");
  let body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.selectedModel, "@cf/meta/llama-3.1-8b-instruct-fast");
  assert.deepEqual(body.availableModels, [
    "@cf/meta/llama-3.1-8b-instruct-fast",
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  ]);
  assert.equal(body.responseStyle, "balanced");
  assert.equal(body.activeSessionId, "default");
  assert.equal(body.sessions.length, 1);

  response = await call(env, "/mini-app/api/assistant", "POST", {
    action: "model", value: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  });
  assert.equal(response.status, 200);
  body = await response.json();
  assert.equal(body.selectedModel, "@cf/meta/llama-3.3-70b-instruct-fp8-fast");

  response = await call(env, "/mini-app/api/assistant", "POST", { action: "style", value: "concise" });
  assert.equal(response.status, 200);
  body = await response.json();
  assert.equal(body.responseStyle, "concise");

  response = await call(env, "/mini-app/api/assistant", "POST", { action: "session.create", value: "پژوهش شبکه" });
  assert.equal(response.status, 200);
  body = await response.json();
  const created = body.sessions.find(item => item.name === "پژوهش شبکه");
  assert.ok(created);
  assert.equal(body.activeSessionId, created.id);
  assert.equal(created.active, true);

  response = await call(env, "/mini-app/api/assistant", "POST", { action: "session.rename", session_id: created.id, name: "مطالعه شبکه" });
  assert.equal(response.status, 200);
  body = await response.json();
  assert.ok(body.sessions.some(item => item.id === created.id && item.name === "مطالعه شبکه"));

  response = await call(env, "/mini-app/api/assistant", "POST", { action: "session.use", value: "default" });
  assert.equal(response.status, 200);
  body = await response.json();
  assert.equal(body.activeSessionId, "default");

  response = await call(env, "/mini-app/api/assistant", "POST", { action: "model", value: "unapproved/model" });
  assert.equal(response.status, 400);
  response = await call(env, "/mini-app/api/assistant", "POST", { action: "session.delete", value: created.id });
  assert.equal(response.status, 400);
  const denied = await call(env, "/mini-app/api/assistant", "GET", undefined, initData(OWNER_ID + 1));
  assert.equal(denied.status, 401);
});

test("runs only audited registered tools through the owner Mini App", async () => {
  const env = createEnv();
  let response = await call(env, "/mini-app/api/tools");
  let body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.tools.map(item => item.id), [
    "calculator.evaluate", "text.count", "json.validate", "wikipedia.curated_lookup",
  ]);

  response = await call(env, "/mini-app/api/tools", "POST", {
    tool: "calculator.evaluate", input: { expression: "12 * (3 + 4)" },
  });
  body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, "tool_completed");
  assert.match(body.message, /84/);
  assert.equal(env.NATIVE_DB.toolAudits.length, 1);
  assert.equal(env.NATIVE_DB.toolAudits[0].tool_id, "calculator.evaluate");
  assert.equal(env.NATIVE_DB.toolAudits[0].status, "succeeded");

  response = await call(env, "/mini-app/api/tools", "POST", {
    tool: "text.count", input: { text: "سلام دنیک\nپایتون" },
  });
  body = await response.json();
  assert.equal(response.status, 200);
  assert.match(body.message, /واژه‌ها: 3/);

  response = await call(env, "/mini-app/api/tools", "POST", {
    tool: "json.validate", input: { json: "{\"ok\":true}" },
  });
  body = await response.json();
  assert.equal(response.status, 200);
  assert.match(body.message, /معتبر است/);

  response = await call(env, "/mini-app/api/tools", "POST", {
    tool: "shell.execute", input: { command: "echo unsafe" },
  });
  assert.equal(response.status, 400);
  const denied = await call(env, "/mini-app/api/tools", "POST", {
    tool: "calculator.evaluate", input: { expression: "1+1" },
  }, initData(OWNER_ID + 1));
  assert.equal(denied.status, 401);
});

test("task planner stores encrypted metadata, supports editing, deadlines, filters and reopening", async () => {
  const env = createEnv();
  const dueAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  let response = await call(env, "/mini-app/api/tasks", "POST", {
    title: "تحویل پروژه شبکه", priority: "high", category: "project", due_at: dueAt,
  });
  assert.equal(response.status, 201);
  const created = await response.json();
  const row = env.NATIVE_DB.tasks.find(item => item.task_id === created.id);
  assert.ok(row);
  assert.notEqual(row.title_ciphertext, "تحویل پروژه شبکه");
  assert.deepEqual(await decryptNativeTaskPayload(row.title_ciphertext, KEY), {
    title: "تحویل پروژه شبکه",
    priority: "high",
    category: "project",
    due_at: Math.floor(Date.parse(dueAt) / 1000),
  });

  response = await call(env, "/mini-app/api/dashboard");
  let body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.tasks[0].priority, "high");
  assert.equal(body.tasks[0].category, "project");
  assert.equal(body.tasks[0].status, "open");

  response = await call(env, "/mini-app/api/tasks/" + created.id, "PATCH", {
    title: "تحویل نسخه نهایی پروژه شبکه",
    priority: "normal",
    category: "study",
    due_at: null,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await decryptNativeTaskPayload(row.title_ciphertext, KEY), {
    title: "تحویل نسخه نهایی پروژه شبکه",
    priority: "normal",
    category: "study",
    due_at: null,
  });

  response = await call(env, "/mini-app/api/tasks/" + created.id, "PATCH", { status: "done" });
  assert.equal(response.status, 200);
  assert.equal(row.status, "done");
  response = await call(env, "/mini-app/api/tasks/" + created.id, "PATCH", { status: "open" });
  assert.equal(response.status, 200);
  assert.equal(row.status, "open");

  response = await call(env, "/mini-app/api/tasks", "POST", {
    title: "کار نامعتبر", priority: "urgent", category: "project", due_at: null,
  });
  assert.equal(response.status, 400);
  response = await call(env, "/mini-app/api/tasks/" + created.id, "PATCH", { status: "deleted" });
  assert.equal(response.status, 400);
  response = await call(env, "/mini-app/api/tasks/" + created.id, "PATCH", {
    title: "x", priority: "normal", category: "unknown", due_at: null,
  });
  assert.equal(response.status, 400);
  response = await call(env, "/mini-app/api/tasks/" + "ffffffff", "PATCH", {
    title: "مورد ناموجود", priority: "normal", category: "study", due_at: null,
  });
  assert.equal(response.status, 404);
  const denied = await call(env, "/mini-app/api/tasks", "POST", {
    title: "مورد غیرمجاز", priority: "normal", category: "study", due_at: null,
  }, initData(OWNER_ID + 1));
  assert.equal(denied.status, 401);
});

test("notes manager encrypts category and pin metadata and keeps legacy rows readable", async () => {
  const env = createEnv();
  let response = await call(env, "/mini-app/api/memories", "POST", {
    content: "نکته مهم درباره شبکه",
    category: "study",
    pinned: true,
  });
  assert.equal(response.status, 201);
  const created = await response.json();
  const saved = env.NATIVE_DB.memories.find(item => item.memory_id === created.id);
  assert.ok(saved);
  assert.notEqual(saved.content_ciphertext, "نکته مهم درباره شبکه");
  assert.deepEqual(await decryptNativeMemoryPayload(saved.content_ciphertext, KEY), {
    content: "نکته مهم درباره شبکه", category: "study", pinned: true,
  });

  response = await call(env, "/mini-app/api/dashboard");
  let body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.memories[0].content, "نکته مهم درباره شبکه");
  assert.equal(body.memories[0].category, "study");
  assert.equal(body.memories[0].pinned, true);

  response = await call(env, "/mini-app/api/memories/" + created.id, "PATCH", {
    content: "نسخه ویرایش‌شده نکته شبکه",
    category: "project",
    pinned: false,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await decryptNativeMemoryPayload(saved.content_ciphertext, KEY), {
    content: "نسخه ویرایش‌شده نکته شبکه", category: "project", pinned: false,
  });

  const legacyCiphertext = await encryptConversationPayload("یادداشت قدیمی بدون metadata", KEY);
  env.NATIVE_DB.memories.push({
    memory_id: "legacy01", owner_scope: "owner", content_ciphertext: legacyCiphertext, created_at: 1,
  });
  response = await call(env, "/mini-app/api/dashboard");
  body = await response.json();
  const legacy = body.memories.find(item => item.id === "legacy01");
  assert.deepEqual(
    { content: legacy.content, category: legacy.category, pinned: legacy.pinned },
    { content: "یادداشت قدیمی بدون metadata", category: "other", pinned: false },
  );

  response = await call(env, "/mini-app/api/memories/" + created.id, "PATCH", {
    content: "یادداشت", category: "unknown", pinned: true,
  });
  assert.equal(response.status, 400);
  response = await call(env, "/mini-app/api/memories/" + created.id, "PATCH", {
    content: "یادداشت", category: "study", pinned: "yes",
  });
  assert.equal(response.status, 400);
  response = await call(env, "/mini-app/api/memories/ffffffff", "PATCH", {
    content: "یادداشت", category: "study", pinned: true,
  });
  assert.equal(response.status, 404);
  const denied = await call(env, "/mini-app/api/memories", "POST", {
    content: "یادداشت غیرمجاز", category: "personal", pinned: false,
  }, initData(OWNER_ID + 1));
  assert.equal(denied.status, 401);
});

test("creates encrypted tasks and memories and cancels reminders", async () => {
  const env = createEnv();
  const db = env.NATIVE_DB;

  let response = await call(env, "/mini-app/api/tasks", "POST", { title: "تمرین پایتون" });
  assert.equal(response.status, 201);
  const taskId = (await response.json()).id;
  assert.equal(db.tasks.length, 1);
  assert.notEqual(db.tasks[0].title_ciphertext, "تمرین پایتون");
  assert.deepEqual(await decryptNativeTaskPayload(db.tasks[0].title_ciphertext, KEY), {
    title: "تمرین پایتون", priority: "normal", category: "other", due_at: null,
  });

  response = await call(env, "/mini-app/api/tasks/" + taskId, "PATCH", { status: "done" });
  assert.equal(response.status, 200);
  assert.equal(db.tasks[0].status, "done");

  response = await call(env, "/mini-app/api/memories", "POST", { content: "یادداشت خصوصی" });
  assert.equal(response.status, 201);
  const memoryId = (await response.json()).id;
  assert.deepEqual(await decryptNativeMemoryPayload(db.memories[0].content_ciphertext, KEY), {
    content: "یادداشت خصوصی", category: "other", pinned: false,
  });

  response = await call(env, "/mini-app/api/memories/" + memoryId, "DELETE");
  assert.equal(response.status, 200);
  assert.equal(db.memories.length, 0);

  const dueAt = new Date(Date.now() + 10 * 60_000).toISOString();
  response = await call(env, "/mini-app/api/reminders", "POST", { content: "مرور درس شبکه", due_at: dueAt });
  assert.equal(response.status, 201);
  const reminderId = (await response.json()).id;
  assert.equal(await decryptConversationPayload(db.reminders[0].payload_ciphertext, KEY), "مرور درس شبکه");

  const rescheduledAt = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
  response = await call(env, "/mini-app/api/reminders/" + reminderId, "PATCH", {
    content: "مرور فصل دوم شبکه", due_at: rescheduledAt,
  });
  assert.equal(response.status, 200);
  assert.equal(await decryptConversationPayload(db.reminders[0].payload_ciphertext, KEY), "مرور فصل دوم شبکه");
  assert.equal(db.reminders[0].due_at, Math.floor(Date.parse(rescheduledAt) / 1000));

  response = await call(env, "/mini-app/api/reminders/" + reminderId, "PATCH", {
    content: "زمان نامعتبر", due_at: new Date(Date.now() - 10_000).toISOString(),
  });
  assert.equal(response.status, 400);

  response = await call(env, "/mini-app/api/reminders/" + reminderId, "PATCH", { status: "cancelled" });
  assert.equal(response.status, 200);
  assert.equal(db.reminders[0].status, "cancelled");
});

test("reschedules encrypted reminders and rejects unknown or non-owner updates", async () => {
  const env = createEnv();
  const dueAt = new Date(Date.now() + 20 * 60_000).toISOString();
  const created = await call(env, "/mini-app/api/reminders", "POST", { content: "جلسه مطالعه", due_at: dueAt });
  assert.equal(created.status, 201);
  const id = (await created.json()).id;
  const newDue = new Date(Date.now() + 60 * 60_000).toISOString();

  let response = await call(env, "/mini-app/api/reminders/" + id, "PATCH", {
    content: "جلسه مطالعه و تمرین", due_at: newDue,
  });
  assert.equal(response.status, 200);
  assert.equal(await decryptConversationPayload(env.NATIVE_DB.reminders[0].payload_ciphertext, KEY), "جلسه مطالعه و تمرین");

  response = await call(env, "/mini-app/api/reminders/ffffffff", "PATCH", {
    content: "یادآور ناموجود", due_at: newDue,
  });
  assert.equal(response.status, 404);
  response = await call(env, "/mini-app/api/reminders/" + id, "PATCH", {
    content: "دسترسی غیرمجاز", due_at: newDue,
  }, initData(OWNER_ID + 1));
  assert.equal(response.status, 401);
});

test("rejects invalid reminder times and oversized task titles", async () => {
  const env = createEnv();
  let response = await call(env, "/mini-app/api/reminders", "POST", { content: "past", due_at: new Date(Date.now() - 10_000).toISOString() });
  assert.equal(response.status, 400);
  response = await call(env, "/mini-app/api/tasks", "POST", { title: "x".repeat(501) });
  assert.equal(response.status, 400);
});

test("dashboard returns decrypted owner data only after Telegram validation", async () => {
  const env = createEnv();
  const dueAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const task = await call(env, "/mini-app/api/tasks", "POST", { title: "کار آزمایشی" });
  assert.equal(task.status, 201);
  const response = await call(env, "/mini-app/api/dashboard");
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.tasks[0].title, "کار آزمایشی");
  assert.equal(body.tasks.length, 1);
  assert.ok(Array.isArray(body.memories));
  assert.ok(Array.isArray(body.reminders));
});
