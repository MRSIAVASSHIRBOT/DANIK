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


function mediaUrl(expires = Math.floor(Date.now() / 1000) + 600, host = "media.example.com") {
  const assetId = "123e4567-e89b-42d3-a456-426614174000";
  return "https://" + host + "/public/media/" + assetId + "?expires=" + expires + "&signature=" + "a".repeat(64);
}

function mediaPostRequest(body, secret = SECRET) {
  return new Request("https://danik.example/external/kheradvar/media-publish-queue", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-KHERADVAR-PUBLISH-KEY": secret,
    },
    body: JSON.stringify({ contract_version: 2, ...body }),
  });
}

test("KHERADVAR media v2 accepts a signed image URL and persists version plus immutable fingerprint", async () => {
  const env = environment();
  const url = mediaUrl();
  const response = await worker.fetch(
    mediaPostRequest({ request_id: REQUEST_ID, text: "کپشن تصویر", image_url: url }),
    env,
  );
  const body = await response.json();
  const row = env.NATIVE_DB.rows.get(REQUEST_ID);

  assert.equal(response.status, 202);
  assert.equal(body.contract_version, 2);
  assert.equal(body.status, "pending");
  assert.equal(row.contract_version, 2);
  assert.match(row.payload_hash, /^[0-9a-f]{64}$/);
  assert.equal(row.image_url, url);
  assert.equal(row.video_url, null);
});

test("KHERADVAR media v2 rejects invalid URL authority, path, query, expiry, and media cardinality", async () => {
  const env = environment();
  const now = Math.floor(Date.now() / 1000);
  const badUrls = [
    mediaUrl(now + 600, "evilmedia.example.com"),
    mediaUrl(now - 1),
    mediaUrl(now + 1200),
    mediaUrl().replace("/public/media/", "/public/other/"),
    mediaUrl().replace("expires=", "ex%70ires="),
    mediaUrl() + "&extra=1",
    mediaUrl().replace("signature=", "signature=bad&signature=" + "a".repeat(64)),
    mediaUrl().replace("https://", "https://user:pass@"),
  ];
  for (let index = 0; index < badUrls.length; index += 1) {
    const id = REQUEST_ID.slice(0, 35) + String(index);
    const response = await worker.fetch(
      mediaPostRequest({ request_id: id, text: "کپشن", image_url: badUrls[index] }),
      env,
    );
    assert.equal(response.status, 400);
  }
  const both = await worker.fetch(
    mediaPostRequest({ request_id: REQUEST_ID, text: "کپشن", image_url: mediaUrl(), video_url: mediaUrl() }),
    env,
  );
  assert.equal(both.status, 400);
  const empty = await worker.fetch(
    mediaPostRequest({ request_id: REQUEST_ID, text: "کپشن" }),
    env,
  );
  assert.equal(empty.status, 400);
  const oversizedUtf16 = await worker.fetch(
    mediaPostRequest({
      request_id: REQUEST_ID,
      text: "😀".repeat(513),
      image_url: mediaUrl(),
    }),
    env,
  );
  assert.equal(oversizedUtf16.status, 400);
  assert.equal(env.NATIVE_DB.rows.size, 0);
});

test("KHERADVAR media v2 idempotency remains verifiable after terminal payload cleanup", async () => {
  const env = environment();
  const body = { request_id: REQUEST_ID, text: "کپشن ثابت", image_url: mediaUrl() };
  const first = await worker.fetch(mediaPostRequest(body), env);
  assert.equal(first.status, 202);
  const row = env.NATIVE_DB.rows.get(REQUEST_ID);
  row.status = "sent";
  row.telegram_message_id = 456;
  row.payload_text = null;
  row.image_url = null;
  row.updated_at += 1;

  const same = await worker.fetch(mediaPostRequest(body), env);
  assert.equal(same.status, 200);
  assert.equal((await same.json()).duplicate, true);
  const changed = await worker.fetch(
    mediaPostRequest({ ...body, text: "کپشن تغییر یافته" }),
    env,
  );
  assert.equal(changed.status, 409);
  assert.equal(env.NATIVE_DB.rows.size, 1);
});

test("KHERADVAR media v2 status endpoint returns correlated versioned receipt only", async () => {
  const env = environment();
  await worker.fetch(
    mediaPostRequest({ request_id: REQUEST_ID, text: "کپشن", video_url: mediaUrl() }),
    env,
  );
  const row = env.NATIVE_DB.rows.get(REQUEST_ID);
  row.status = "sent";
  row.telegram_message_id = 789;
  row.payload_text = null;
  row.video_url = null;

  const response = await worker.fetch(
    new Request("https://danik.example/external/kheradvar/media-publish-queue/" + REQUEST_ID, {
      headers: { "X-KHERADVAR-PUBLISH-KEY": SECRET },
    }),
    { KHERADVAR_PUBLISH_SECRET: SECRET, NATIVE_DB: env.NATIVE_DB },
  );
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.contract_version, 2);
  assert.equal(body.request_id, REQUEST_ID);
  assert.equal(body.status, "sent");
  assert.equal(body.telegram_message_id, 789);
  assert.equal("payload_text" in body, false);
  assert.equal("video_url" in body, false);
});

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
