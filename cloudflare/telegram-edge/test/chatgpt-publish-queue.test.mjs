import assert from "node:assert/strict";
import test from "node:test";

import { processChatGPTPublishQueue } from "../src/native.js";

const NOW = 1_800_000_000_000;
const NOW_SECONDS = Math.floor(NOW / 1000);

function row(mode, text, overrides = {}) {
  return {
    request_id: "12345678-1234-4234-8234-123456789abc",
    mode,
    payload_text: text,
    video_url: null,
    image_url: null,
    contract_version: 1,
    payload_hash: null,
    status: "pending",
    result_code: null,
    telegram_message_id: null,
    expires_at: NOW_SECONDS + 600,
    created_at: NOW_SECONDS,
    updated_at: NOW_SECONDS,
    ...overrides,
  };
}

class QueueD1 {
  constructor(rows) {
    this.rows = new Map(rows.map((item) => [item.request_id, { ...item }]));
  }

  prepare(sql) {
    const db = this;
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async all() {
        if (sql.includes("FROM native_chatgpt_publish_queue") && sql.includes("status = 'pending'")) {
          const [now, limit] = values;
          return {
            results: [...db.rows.values()]
              .filter((item) => item.status === "pending" && item.expires_at > now)
              .sort((a, b) => a.created_at - b.created_at)
              .slice(0, limit)
              .map((item) => ({ ...item })),
          };
        }
        throw new Error("unexpected queue all query: " + sql);
      },
      async run() {
        if (sql.startsWith("DELETE FROM native_chatgpt_publish_queue")) {
          const [cutoff] = values;
          let changes = 0;
          for (const [id, item] of db.rows) {
            if (["sent", "dry_run_ok", "delivery_unknown", "failed", "expired"].includes(item.status) && item.updated_at < cutoff) {
              db.rows.delete(id);
              changes++;
            }
          }
          return { meta: { changes } };
        }
        if (sql.includes("SET status = 'expired'")) {
          const [updatedAt, now] = values;
          let changes = 0;
          for (const item of db.rows.values()) {
            if (item.status === "pending" && item.expires_at <= now) {
              item.status = "expired";
              item.result_code = "request_expired";
              item.payload_text = null;
              item.video_url = null;
              item.image_url = null;
              item.updated_at = updatedAt;
              changes++;
            }
          }
          return { meta: { changes } };
        }
        if (sql.includes("SET status = 'delivery_unknown'") && sql.includes("worker_interrupted")) {
          const [updatedAt, before] = values;
          let changes = 0;
          for (const item of db.rows.values()) {
            if (item.status === "processing" && item.updated_at < before) {
              item.status = "delivery_unknown";
              item.result_code = "worker_interrupted";
              item.payload_text = null;
              item.video_url = null;
              item.image_url = null;
              item.updated_at = updatedAt;
              changes++;
            }
          }
          return { meta: { changes } };
        }
        if (sql.includes("SET status = 'processing'")) {
          const [updatedAt, requestId, now] = values;
          const item = db.rows.get(requestId);
          if (!item || item.status !== "pending" || item.expires_at <= now) return { meta: { changes: 0 } };
          item.status = "processing";
          item.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("SET status = ?, result_code = ?")) {
          const [status, resultCode, messageId, updatedAt, requestId] = values;
          const item = db.rows.get(requestId);
          if (!item || item.status !== "processing") return { meta: { changes: 0 } };
          item.status = status;
          item.result_code = resultCode;
          item.telegram_message_id = messageId;
          item.payload_text = null;
          item.video_url = null;
          item.image_url = null;
          item.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        throw new Error("unexpected queue run query: " + sql);
      },
    };
  }
}

function environment(db) {
  return {
    NATIVE_DB: db,
    QUEUE_ENCRYPTION_KEY: "configured-for-existing-publisher",
    ALLOWED_TELEGRAM_USER_ID: "123456789",
    KHERADVAR_PUBLIC_MEDIA_HOST: "media.example.com",
  };
}



function kheradvarMediaUrl(expires = NOW_SECONDS + 600, host = "media.example.com") {
  return "https://" + host + "/public/media/123e4567-e89b-42d3-a456-426614174000?expires=" + expires + "&signature=" + "b".repeat(64);
}

test("v2 signed KHERADVAR image uses the versioned allowlist and preserves fingerprint after send", async () => {
  const url = kheradvarMediaUrl();
  const request = row("publish", "کپشن تصویر", {
    image_url: url,
    contract_version: 2,
    payload_hash: "c".repeat(64),
  });
  const db = new QueueD1([request]);
  const calls = [];
  const result = await processChatGPTPublishQueue(environment(db), NOW, {
    publishImage: async (_env, caption, sourceUrl, publishDeps) => {
      calls.push({ caption, sourceUrl, accepted: publishDeps.isAllowedImageUrl(sourceUrl) });
      return { status: "post_published", messageId: 812 };
    },
  });

  assert.equal(result.processed, 1);
  assert.deepEqual(calls, [{ caption: "کپشن تصویر", sourceUrl: url, accepted: true }]);
  assert.equal(db.rows.get(request.request_id).status, "sent");
  assert.equal(db.rows.get(request.request_id).image_url, null);
  assert.equal(db.rows.get(request.request_id).payload_hash, "c".repeat(64));
});

test("v2 signed KHERADVAR video uses the versioned allowlist", async () => {
  const url = kheradvarMediaUrl();
  const request = row("publish", "کپشن ویدئو", {
    video_url: url,
    contract_version: 2,
    payload_hash: "d".repeat(64),
  });
  const db = new QueueD1([request]);
  const calls = [];
  const result = await processChatGPTPublishQueue(environment(db), NOW, {
    publishVideo: async (_env, caption, sourceUrl, publishDeps) => {
      calls.push({ caption, sourceUrl, accepted: publishDeps.isAllowedVideoUrl(sourceUrl) });
      return { status: "post_published", messageId: 813 };
    },
  });

  assert.equal(result.processed, 1);
  assert.deepEqual(calls, [{ caption: "کپشن ویدئو", sourceUrl: url, accepted: true }]);
  assert.equal(db.rows.get(request.request_id).status, "sent");
  assert.equal(db.rows.get(request.request_id).video_url, null);
});

test("v2 rows without a fingerprint or with a non-allowlisted media host fail closed", async () => {
  const missingHash = row("publish", "کپشن", {
    image_url: kheradvarMediaUrl(),
    contract_version: 2,
  });
  const wrongHost = row("publish", "کپشن", {
    request_id: "22345678-1234-4234-8234-123456789abc",
    image_url: kheradvarMediaUrl(NOW_SECONDS + 600, "attacker.example.com"),
    contract_version: 2,
    payload_hash: "e".repeat(64),
  });
  const db = new QueueD1([missingHash, wrongHost]);
  let publishCalls = 0;
  const result = await processChatGPTPublishQueue(environment(db), NOW, {
    publishImage: async () => { publishCalls++; return { status: "post_published", messageId: 814 }; },
  });

  assert.equal(result.processed, 2);
  assert.equal(publishCalls, 0);
  assert.equal(db.rows.get(missingHash.request_id).status, "failed");
  assert.equal(db.rows.get(wrongHost.request_id).status, "failed");
});

test("dry-run request is consumed without calling Telegram publisher", async () => {
  const request = row("dry_run", "این یک تست خصوصی است.");
  const db = new QueueD1([request]);
  let publishCalls = 0;

  const result = await processChatGPTPublishQueue(environment(db), NOW, {
    publish: async () => { publishCalls++; return { status: "post_published" }; },
  });

  assert.equal(result.processed, 1);
  assert.equal(db.rows.get(request.request_id).status, "dry_run_ok");
  assert.equal(db.rows.get(request.request_id).result_code, "dry_run_validated");
  assert.equal(db.rows.get(request.request_id).payload_text, null);
  assert.equal(publishCalls, 0);
});

test("publish request is sent once and payload is erased after delivery", async () => {
  const request = row("publish", "متن مجاز انتشار");
  const db = new QueueD1([request]);
  const calls = [];
  const deps = {
    publish: async (_env, text) => {
      calls.push(text);
      return { status: "post_published", messageId: 321 };
    },
  };

  const first = await processChatGPTPublishQueue(environment(db), NOW, deps);
  const second = await processChatGPTPublishQueue(environment(db), NOW + 60_000, deps);

  assert.equal(first.processed, 1);
  assert.equal(second.processed, 0);
  assert.deepEqual(calls, ["متن مجاز انتشار"]);
  assert.equal(db.rows.get(request.request_id).status, "sent");
  assert.equal(db.rows.get(request.request_id).telegram_message_id, 321);
  assert.equal(db.rows.get(request.request_id).payload_text, null);
});

test("ambiguous delivery is quarantined and never retried", async () => {
  const request = row("publish", "متن با نتیجه نامشخص");
  const db = new QueueD1([request]);
  let publishCalls = 0;
  const deps = {
    publish: async () => { publishCalls++; return { status: "post_delivery_unknown" }; },
  };

  await processChatGPTPublishQueue(environment(db), NOW, deps);
  await processChatGPTPublishQueue(environment(db), NOW + 60_000, deps);

  assert.equal(publishCalls, 1);
  assert.equal(db.rows.get(request.request_id).status, "delivery_unknown");
  assert.equal(db.rows.get(request.request_id).payload_text, null);
});

test("expired requests are discarded without calling publisher", async () => {
  const request = row("publish", "نباید منتشر شود", { expires_at: NOW_SECONDS - 1 });
  const db = new QueueD1([request]);
  let publishCalls = 0;

  await processChatGPTPublishQueue(environment(db), NOW, {
    publish: async () => { publishCalls++; return { status: "post_published" }; },
  });

  assert.equal(publishCalls, 0);
  assert.equal(db.rows.get(request.request_id).status, "expired");
  assert.equal(db.rows.get(request.request_id).payload_text, null);
});

test("invalid mode is rejected before the publisher is called", async () => {
  const request = row("unexpected", "نباید منتشر شود");
  const db = new QueueD1([request]);
  let publishCalls = 0;

  await processChatGPTPublishQueue(environment(db), NOW, {
    publish: async () => { publishCalls++; return { status: "post_published" }; },
  });

  assert.equal(publishCalls, 0);
  assert.equal(db.rows.get(request.request_id).status, "failed");
  assert.equal(db.rows.get(request.request_id).result_code, "invalid_payload");
  assert.equal(db.rows.get(request.request_id).payload_text, null);
});


test("video publish request calls the video publisher once and clears the temporary URL", async () => {
  const videoUrl = "https://cdn.zsky.ai/outputs/fraso-intro.mp4";
  const request = row("publish", "معرفی کوتاه فراسو", { video_url: videoUrl });
  const db = new QueueD1([request]);
  const calls = [];
  const deps = {
    publishVideo: async (_env, caption, url) => {
      calls.push({ caption, url });
      return { status: "post_published", messageId: 654 };
    },
  };

  const result = await processChatGPTPublishQueue(environment(db), NOW, deps);

  assert.equal(result.processed, 1);
  assert.deepEqual(calls, [{ caption: "معرفی کوتاه فراسو", url: videoUrl }]);
  assert.equal(db.rows.get(request.request_id).status, "sent");
  assert.equal(db.rows.get(request.request_id).telegram_message_id, 654);
  assert.equal(db.rows.get(request.request_id).payload_text, null);
  assert.equal(db.rows.get(request.request_id).video_url, null);
});

test("video publish rejects non-ZSky URLs before calling the publisher", async () => {
  const request = row("publish", "معرفی کوتاه فراسو", { video_url: "https://example.com/unsafe.mp4" });
  const db = new QueueD1([request]);
  let publishCalls = 0;

  const result = await processChatGPTPublishQueue(environment(db), NOW, {
    publishVideo: async () => { publishCalls++; return { status: "post_published", messageId: 655 }; },
  });

  assert.equal(result.processed, 1);
  assert.equal(publishCalls, 0);
  assert.equal(db.rows.get(request.request_id).status, "failed");
  assert.equal(db.rows.get(request.request_id).result_code, "invalid_payload");
  assert.equal(db.rows.get(request.request_id).payload_text, null);
  assert.equal(db.rows.get(request.request_id).video_url, null);
});

test("image publish request calls the image publisher once and clears the temporary URL", async () => {
  const imageUrl = "https://cdn.zsky.ai/outputs/fraso-cover.png";
  const request = row("publish", "کپشن تصویر فراسو", { image_url: imageUrl });
  const db = new QueueD1([request]);
  const calls = [];
  const result = await processChatGPTPublishQueue(environment(db), NOW, {
    publishImage: async (_env, caption, url) => {
      calls.push({ caption, url });
      return { status: "post_published", messageId: 701 };
    },
  });

  assert.equal(result.processed, 1);
  assert.deepEqual(calls, [{ caption: "کپشن تصویر فراسو", url: imageUrl }]);
  assert.equal(db.rows.get(request.request_id).status, "sent");
  assert.equal(db.rows.get(request.request_id).telegram_message_id, 701);
  assert.equal(db.rows.get(request.request_id).payload_text, null);
  assert.equal(db.rows.get(request.request_id).image_url, null);
});

test("image publish rejects non-ZSky URLs before calling the publisher", async () => {
  const request = row("publish", "کپشن تصویر فراسو", { image_url: "https://example.com/image.png" });
  const db = new QueueD1([request]);
  let publishCalls = 0;

  const result = await processChatGPTPublishQueue(environment(db), NOW, {
    publishImage: async () => { publishCalls++; return { status: "post_published", messageId: 702 }; },
  });

  assert.equal(result.processed, 1);
  assert.equal(publishCalls, 0);
  assert.equal(db.rows.get(request.request_id).status, "failed");
  assert.equal(db.rows.get(request.request_id).result_code, "invalid_payload");
  assert.equal(db.rows.get(request.request_id).payload_text, null);
  assert.equal(db.rows.get(request.request_id).image_url, null);
});

test("ambiguous image delivery is quarantined and never retried", async () => {
  const request = row("publish", "کپشن تصویر فراسو", { image_url: "https://cdn.zsky.ai/outputs/fraso-cover.png" });
  const db = new QueueD1([request]);
  let publishCalls = 0;
  const deps = {
    publishImage: async () => { publishCalls++; return { status: "post_delivery_unknown" }; },
  };

  await processChatGPTPublishQueue(environment(db), NOW, deps);
  await processChatGPTPublishQueue(environment(db), NOW + 60_000, deps);

  assert.equal(publishCalls, 1);
  assert.equal(db.rows.get(request.request_id).status, "delivery_unknown");
  assert.equal(db.rows.get(request.request_id).payload_text, null);
  assert.equal(db.rows.get(request.request_id).image_url, null);
});

test("published response without a Telegram message ID is quarantined and never retried", async () => {
  const request = row("publish", "رسید انتشار ناقص");
  const db = new QueueD1([request]);
  let publishCalls = 0;
  const deps = {
    publish: async () => { publishCalls++; return { status: "post_published" }; },
  };

  await processChatGPTPublishQueue(environment(db), NOW, deps);
  await processChatGPTPublishQueue(environment(db), NOW + 60_000, deps);

  assert.equal(publishCalls, 1);
  assert.equal(db.rows.get(request.request_id).status, "delivery_unknown");
  assert.equal(db.rows.get(request.request_id).result_code, "missing_message_id_receipt");
  assert.equal(db.rows.get(request.request_id).telegram_message_id, null);
  assert.equal(db.rows.get(request.request_id).payload_text, null);
});
