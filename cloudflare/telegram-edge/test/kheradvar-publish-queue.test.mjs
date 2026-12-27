import { strict as assert } from "node:assert";
import test from "node:test";

import worker from "../src/index.js";

const SECRET = "kheradvar-publish-secret-".padEnd(40, "x");
const QUEUE_KEY = "A".repeat(43);
const REQUEST_ID = "a0b1c2d3-e4f5-4678-9abc-def012345678";

class FakeNativeDb {
  rows = new Map();

  prepare(sql) {
    const db = this;
    return {
      bind(...values) {
        return {
          async run() {
            if (sql.startsWith("INSERT OR IGNORE INTO native_chatgpt_publish_queue")) {
              const isV2 = sql.includes("contract_version, payload_hash");
              const [requestId, text, ...rest] = values;
              if (db.rows.has(requestId)) return { meta: { changes: 0 } };
              const [videoUrl, imageUrl, payloadHash, expiresAt, createdAt, updatedAt] = isV2
                ? rest
                : [null, null, null, ...rest];
              db.rows.set(requestId, {
                request_id: requestId,
                mode: "publish",
                payload_text: text,
                video_url: videoUrl,
                image_url: imageUrl,
                contract_version: isV2 ? 2 : 1,
                payload_hash: payloadHash,
                status: "pending",
                result_code: null,
                telegram_message_id: null,
                expires_at: expiresAt,
                created_at: createdAt,
                updated_at: updatedAt,
              });
              return { meta: { changes: 1 } };
            }
            throw new Error("Unexpected SQL run: " + sql);
          },
          async first() {
            if (sql.includes("FROM native_chatgpt_publish_queue WHERE request_id = ?")) {
              return db.rows.get(values[0]) || null;
            }
            throw new Error("Unexpected SQL first: " + sql);
          },
        };
      },
    };
  }
}

function environment(database = new FakeNativeDb()) {
  return {
    KHERADVAR_PUBLISH_SECRET: SECRET,
    QUEUE_ENCRYPTION_KEY: QUEUE_KEY,
    ALLOWED_TELEGRAM_USER_ID: "123456789",
    FRASO_CHANNEL_ID: "@fraso",
    KHERADVAR_PUBLIC_MEDIA_HOST: "media.example.com",
    NATIVE_DB: database,
  };
}

function postRequest(body, secret = SECRET) {
  return new Request("https://danik.example/external/kheradvar/publish-queue", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-KHERADVAR-PUBLISH-KEY": secret,
    },
    body: JSON.stringify({ contract_version: 1, ...body }),
  });
}

test("KHERADVAR queue ingress rejects missing or invalid authentication", async () => {
  const env = environment();
  const missing = await worker.fetch(
    new Request("https://danik.example/external/kheradvar/publish-queue", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ request_id: REQUEST_ID, text: "سلام" }),
    }),
    env,
  );
  assert.equal(missing.status, 401);

  const invalid = await worker.fetch(postRequest({ request_id: REQUEST_ID, text: "سلام" }, "wrong"), env);
  assert.equal(invalid.status, 401);
  assert.equal(env.NATIVE_DB.rows.size, 0);
});

test("KHERADVAR queue ingress stores a bounded text request and returns pending, not published", async () => {
  const env = environment();
  const response = await worker.fetch(postRequest({ request_id: REQUEST_ID, text: "متن آزمایشی" }), env);
  const body = await response.json();

  assert.equal(response.status, 202);
  assert.equal(body.status, "pending");
  assert.equal(body.contract_version, 1);
  assert.equal(body.request_id, REQUEST_ID);
  assert.equal(body.telegram_message_id, null);
  assert.equal(env.NATIVE_DB.rows.size, 1);
  assert.equal(env.NATIVE_DB.rows.get(REQUEST_ID).mode, "publish");
  assert.equal(env.NATIVE_DB.rows.get(REQUEST_ID).expires_at - env.NATIVE_DB.rows.get(REQUEST_ID).created_at, 900);
});

test("KHERADVAR queue ingress is idempotent and rejects changed pending payloads", async () => {
  const env = environment();
  const first = await worker.fetch(postRequest({ request_id: REQUEST_ID, text: "متن اول" }), env);
  const repeated = await worker.fetch(postRequest({ request_id: REQUEST_ID, text: "متن اول" }), env);
  const conflict = await worker.fetch(postRequest({ request_id: REQUEST_ID, text: "متن دوم" }), env);

  assert.equal(first.status, 202);
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).duplicate, true);
  assert.equal(conflict.status, 409);
  assert.equal(env.NATIVE_DB.rows.size, 1);
});

test("KHERADVAR queue ingress rejects media fields until a separate media contract exists", async () => {
  const env = environment();
  const response = await worker.fetch(
    postRequest({ request_id: REQUEST_ID, text: "کپشن", video_url: "https://media.example/video.mp4" }),
    env,
  );
  assert.equal(response.status, 400);
  assert.equal(env.NATIVE_DB.rows.size, 0);

  const oversized = await worker.fetch(
    postRequest({ request_id: REQUEST_ID, text: "x".repeat(3801) }),
    env,
  );
  assert.equal(oversized.status, 400);
  assert.equal(env.NATIVE_DB.rows.size, 0);
});

test("KHERADVAR status endpoint returns the real sent receipt without returning content", async () => {
  const env = environment();
  await worker.fetch(postRequest({ request_id: REQUEST_ID, text: "متن محرمانه" }), env);
  const row = env.NATIVE_DB.rows.get(REQUEST_ID);
  row.status = "sent";
  row.result_code = "post_published";
  row.telegram_message_id = 987;
  row.payload_text = null;
  row.updated_at += 1;

  const statusEnv = {
    KHERADVAR_PUBLISH_SECRET: SECRET,
    NATIVE_DB: env.NATIVE_DB,
  };
  const response = await worker.fetch(
    new Request("https://danik.example/external/kheradvar/publish-queue/" + REQUEST_ID, {
      headers: { "X-KHERADVAR-PUBLISH-KEY": SECRET },
    }),
    statusEnv,
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.status, "sent");
  assert.equal(body.contract_version, 1);
  assert.equal(body.telegram_message_id, 987);
  assert.equal("text" in body, false);
  assert.equal("payload_text" in body, false);
});

test("KHERADVAR queue ingress rejects missing or unsupported contract versions", async () => {
  const env = environment();
  for (const body of [
    { request_id: REQUEST_ID, text: "بدون نسخه" },
    { contract_version: 2, request_id: REQUEST_ID, text: "نسخه ناسازگار" },
  ]) {
    const response = await worker.fetch(
      new Request("https://danik.example/external/kheradvar/publish-queue", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-KHERADVAR-PUBLISH-KEY": SECRET,
        },
        body: JSON.stringify(body),
      }),
      env,
    );
    assert.equal(response.status, 400);
  }
  assert.equal(env.NATIVE_DB.rows.size, 0);
});


test("KHERADVAR queue ingress counts Unicode code points consistently with the schema", async () => {
  const env = environment();
  const text = "😀".repeat(1901);
  const response = await worker.fetch(postRequest({ request_id: REQUEST_ID, text }), env);
  const body = await response.json();

  assert.equal(response.status, 202);
  assert.equal(body.status, "pending");
  assert.equal(env.NATIVE_DB.rows.get(REQUEST_ID).payload_text, text);
});
