import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync, webcrypto, randomUUID } from "node:crypto";

import { processChatGPTPublishQueue } from "../src/native.js";

const NOW = 1_800_000_000_000;
const NOW_SECONDS = Math.floor(NOW / 1000);

const pair = generateKeyPairSync("rsa", {
  modulusLength: 3072,
  publicKeyEncoding: { format: "jwk" },
  privateKeyEncoding: { format: "jwk" },
});
const publicJwk = { ...pair.publicKey, alg: "RSA-OAEP-256", key_ops: ["encrypt"], ext: true };
const privateJwk = { ...pair.privateKey, alg: "RSA-OAEP-256", key_ops: ["decrypt"], ext: true };

function base64url(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

async function makeEncryptedRow(mode, text) {
  const rawAesKey = webcrypto.getRandomValues(new Uint8Array(32));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const aesKey = await webcrypto.subtle.importKey("raw", rawAesKey, { name: "AES-GCM" }, false, ["encrypt"]);
  const rsaPublicKey = await webcrypto.subtle.importKey(
    "jwk",
    publicJwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
  const plaintext = new TextEncoder().encode(JSON.stringify({ version: 1, mode, text }));
  const ciphertext = await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, plaintext);
  const wrappedKey = await webcrypto.subtle.encrypt({ name: "RSA-OAEP" }, rsaPublicKey, rawAesKey);
  return {
    request_id: randomUUID(),
    wrapped_key: base64url(wrappedKey),
    iv: base64url(iv),
    ciphertext: base64url(ciphertext),
    status: "pending",
    result_code: null,
    telegram_message_id: null,
    expires_at: NOW_SECONDS + 600,
    created_at: NOW_SECONDS,
    updated_at: NOW_SECONDS,
  };
}

class QueueD1 {
  constructor(row) {
    this.rows = new Map([[row.request_id, { ...row }]]);
  }

  prepare(sql) {
    const db = this;
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async all() {
        if (sql.includes("FROM native_chatgpt_publish_queue") && sql.includes("status = 'pending'")) {
          const [now, limit] = values;
          const rows = [...db.rows.values()]
            .filter((row) => row.status === "pending" && row.expires_at > now)
            .sort((a, b) => a.created_at - b.created_at)
            .slice(0, limit)
            .map(({ request_id, wrapped_key, iv, ciphertext, expires_at }) => ({
              request_id, wrapped_key, iv, ciphertext, expires_at,
            }));
          return { results: rows };
        }
        throw new Error("unexpected queue all query: " + sql);
      },
      async run() {
        if (sql.startsWith("DELETE FROM native_chatgpt_publish_queue")) {
          const [cutoff] = values;
          let changes = 0;
          for (const [id, row] of db.rows) {
            if (["sent", "dry_run_ok", "delivery_unknown", "failed", "expired"].includes(row.status) && row.updated_at < cutoff) {
              db.rows.delete(id);
              changes++;
            }
          }
          return { meta: { changes } };
        }
        if (sql.includes("SET status = 'expired'")) {
          const [updatedAt, now] = values;
          let changes = 0;
          for (const row of db.rows.values()) {
            if (row.status === "pending" && row.expires_at <= now) {
              row.status = "expired"; row.result_code = "request_expired"; row.updated_at = updatedAt; changes++;
            }
          }
          return { meta: { changes } };
        }
        if (sql.includes("SET status = 'delivery_unknown'") && sql.includes("worker_interrupted")) {
          const [updatedAt, before] = values;
          let changes = 0;
          for (const row of db.rows.values()) {
            if (row.status === "processing" && row.updated_at < before) {
              row.status = "delivery_unknown"; row.result_code = "worker_interrupted"; row.updated_at = updatedAt; changes++;
            }
          }
          return { meta: { changes } };
        }
        if (sql.includes("SET status = 'processing'")) {
          const [updatedAt, requestId, now] = values;
          const row = db.rows.get(requestId);
          if (!row || row.status !== "pending" || row.expires_at <= now) return { meta: { changes: 0 } };
          row.status = "processing"; row.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("SET status = ?, result_code = ?")) {
          const [status, resultCode, messageId, updatedAt, requestId] = values;
          const row = db.rows.get(requestId);
          if (!row || row.status !== "processing") return { meta: { changes: 0 } };
          row.status = status; row.result_code = resultCode; row.telegram_message_id = messageId; row.updated_at = updatedAt;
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
    CHATGPT_PUBLISH_PRIVATE_JWK: JSON.stringify(privateJwk),
    ALLOWED_TELEGRAM_USER_ID: "123456789",
  };
}

test("dry-run request is decrypted and validated without sending to Telegram", async () => {
  const row = await makeEncryptedRow("dry_run", "این یک تست خصوصی است.");
  const db = new QueueD1(row);
  let publishCalls = 0;
  const result = await processChatGPTPublishQueue(environment(db), NOW, {
    publish: async () => { publishCalls++; return { status: "post_published" }; },
  });

  assert.equal(result.processed, 1);
  assert.equal(db.rows.get(row.request_id).status, "dry_run_ok");
  assert.equal(db.rows.get(row.request_id).result_code, "dry_run_validated");
  assert.equal(publishCalls, 0);
});

test("publish request is sent once and stores the Telegram receipt", async () => {
  const row = await makeEncryptedRow("publish", "متن مجاز انتشار");
  const db = new QueueD1(row);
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
  assert.equal(db.rows.get(row.request_id).status, "sent");
  assert.equal(db.rows.get(row.request_id).telegram_message_id, 321);
});

test("ambiguous Telegram delivery is never retried automatically", async () => {
  const row = await makeEncryptedRow("publish", "متن با نتیجه نامشخص");
  const db = new QueueD1(row);
  let publishCalls = 0;
  const deps = {
    publish: async () => { publishCalls++; return { status: "post_delivery_unknown" }; },
  };

  await processChatGPTPublishQueue(environment(db), NOW, deps);
  await processChatGPTPublishQueue(environment(db), NOW + 60_000, deps);

  assert.equal(publishCalls, 1);
  assert.equal(db.rows.get(row.request_id).status, "delivery_unknown");
});

test("invalid ciphertext is rejected before the publisher is called", async () => {
  const row = await makeEncryptedRow("publish", "نباید منتشر شود");
  row.ciphertext = row.ciphertext.slice(0, -2) + "AA";
  const db = new QueueD1(row);
  let publishCalls = 0;

  await processChatGPTPublishQueue(environment(db), NOW, {
    publish: async () => { publishCalls++; return { status: "post_published" }; },
  });

  assert.equal(publishCalls, 0);
  assert.equal(db.rows.get(row.request_id).status, "failed");
  assert.equal(db.rows.get(row.request_id).result_code, "invalid_envelope");
});
