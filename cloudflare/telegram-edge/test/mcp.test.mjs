import assert from "node:assert/strict";
import test from "node:test";

import { handleDANIKMcp } from "../src/mcp.js";

const BASE = "https://mr-siavash-el-ir-bot.mrsiavashirbot.workers.dev";
const RESOURCE = BASE;
const CLIENT_ID = "danik-chatgpt-client";
const REDIRECT = "https://chatgpt.com/connector_platform_oauth_redirect";

test("publishes OAuth protected-resource and authorization-server metadata", async () => {
  const resource = await handleDANIKMcp(new Request(BASE + "/.well-known/oauth-protected-resource"), {});
  const resourceBody = await resource.json();
  assert.equal(resource.status, 200);
  assert.equal(resourceBody.resource, RESOURCE);
  assert.deepEqual(resourceBody.authorization_servers, [BASE]);
  assert.deepEqual(resourceBody.scopes_supported, ["fraso:publish", "fraso:status", "offline_access"]);

  const authorization = await handleDANIKMcp(new Request(BASE + "/.well-known/oauth-authorization-server"), {});
  const authorizationBody = await authorization.json();
  assert.equal(authorization.status, 200);
  assert.equal(authorizationBody.issuer, BASE);
  assert.equal(authorizationBody.authorization_endpoint, BASE + "/oauth/authorize");
  assert.equal(authorizationBody.token_endpoint, BASE + "/oauth/token");
  assert.deepEqual(authorizationBody.code_challenge_methods_supported, ["S256"]);
  assert.ok(authorizationBody.scopes_supported.includes("offline_access"));
  assert.deepEqual(authorizationBody.token_endpoint_auth_methods_supported, ["none"]);
});

test("OAuth authorize page accepts only ChatGPT callback URIs and S256", async () => {
  const query = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    state: "opaque-state",
    code_challenge: "A".repeat(43),
    code_challenge_method: "S256",
    resource: RESOURCE,
    scope: "fraso:publish fraso:status offline_access",
  });
  const response = await handleDANIKMcp(new Request(BASE + "/oauth/authorize?" + query), {});
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /اتصال امن DANIK به ChatGPT/);
  assert.match(html, /name="login_code"/);
  assert.match(html, /maxlength="12"/);
  assert.match(html, /name="code_challenge"/);

  query.set("redirect_uri", "https://attacker.example/callback");
  const rejected = await handleDANIKMcp(new Request(BASE + "/oauth/authorize?" + query), {});
  assert.equal(rejected.status, 400);
  assert.equal((await rejected.json()).error, "invalid_authorization_request");
});

test("token endpoint rejects invalid grants and MCP challenges missing bearer tokens", async () => {
  const tokenResponse = await handleDANIKMcp(new Request(BASE + "/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: "invalid",
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT,
      code_verifier: "A".repeat(43),
      resource: RESOURCE,
    }),
  }), { NATIVE_DB: { prepare() { return { bind() { return this; }, async first() { return null; } }; } }, CHATGPT_BRIDGE_SECRET: "x".repeat(48) });
  assert.equal(tokenResponse.status, 400);
  assert.equal((await tokenResponse.json()).error, "invalid_grant");

  const mcpResponse = await handleDANIKMcp(new Request(BASE + "/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
  }), {});
  assert.equal(mcpResponse.status, 401);
  assert.match(mcpResponse.headers.get("www-authenticate") || "", /oauth-protected-resource/);
});

class OAuthD1 {
  constructor() {
    this.loginCodes = new Map();
    this.authorizationCodes = new Map();
    this.attemptLimits = new Map();
    this.refreshTokens = new Map();
  }
  prepare(sql) {
    const db = this;
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first() {
        if (sql.includes("SELECT request_count FROM native_chatgpt_oauth_attempt_limits")) {
          return db.attemptLimits.get(values[0]) || null;
        }
        if (sql.includes("SELECT client_id, resource, scope, expires_at, consumed_at FROM native_chatgpt_oauth_refresh_tokens")) {
          return db.refreshTokens.get(values[0]) || null;
        }
        if (sql.includes("SELECT client_id, redirect_uri, code_challenge")) {
          return db.authorizationCodes.get(values[0]) || null;
        }
        throw new Error("unexpected OAuth first query: " + sql);
      },
      async run() {
        if (sql.includes("INSERT INTO native_chatgpt_oauth_attempt_limits")) {
          const [ipHash, windowStart] = values;
          const previous = db.attemptLimits.get(ipHash);
          db.attemptLimits.set(ipHash, {
            window_start: windowStart,
            request_count: previous?.window_start === windowStart ? previous.request_count + 1 : 1,
          });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("UPDATE native_chatgpt_oauth_login_codes SET consumed_at")) {
          const [consumedAt, codeHash, now] = values;
          const row = db.loginCodes.get(codeHash);
          if (!row || row.owner_scope !== "owner" || row.consumed_at !== null || row.expires_at <= now) return { meta: { changes: 0 } };
          row.consumed_at = consumedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("INSERT INTO native_chatgpt_oauth_refresh_tokens")) {
          const [tokenHash, clientId, resource, scope, expiresAt, createdAt] = values;
          db.refreshTokens.set(tokenHash, { client_id: clientId, resource, scope, expires_at: expiresAt, consumed_at: null, created_at: createdAt });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("UPDATE native_chatgpt_oauth_refresh_tokens SET consumed_at")) {
          const [consumedAt, tokenHash, now] = values;
          const row = db.refreshTokens.get(tokenHash);
          if (!row || row.consumed_at !== null || row.expires_at <= now) return { meta: { changes: 0 } };
          row.consumed_at = consumedAt;
          return { meta: { changes: 1 } };
        }
        if (sql.includes("INSERT INTO native_chatgpt_oauth_authorization_codes")) {
          const [codeHash, clientId, redirectUri, challenge, resource, scope, expiresAt, createdAt] = values;
          db.authorizationCodes.set(codeHash, {
            client_id: clientId, redirect_uri: redirectUri, code_challenge: challenge,
            resource, scope, expires_at: expiresAt, consumed_at: null, created_at: createdAt,
          });
          return { meta: { changes: 1 } };
        }
        if (sql.includes("UPDATE native_chatgpt_oauth_authorization_codes SET consumed_at")) {
          const [consumedAt, codeHash, now] = values;
          const row = db.authorizationCodes.get(codeHash);
          if (!row || row.consumed_at !== null || row.expires_at <= now) return { meta: { changes: 0 } };
          row.consumed_at = consumedAt;
          return { meta: { changes: 1 } };
        }
        throw new Error("unexpected OAuth run query: " + sql);
      },
    };
  }
}

async function sha256Hex(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function base64url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

test("owner one-time code completes OAuth PKCE and unlocks authenticated MCP tools", async () => {
  const db = new OAuthD1();
  const env = {
    NATIVE_DB: db,
    CHATGPT_BRIDGE_SECRET: "S".repeat(64),
    ALLOWED_TELEGRAM_USER_ID: "123456789",
  };
  const loginCode = "123456789012";
  const loginHash = await sha256Hex(loginCode);
  const now = Math.floor(Date.now() / 1000);
  db.loginCodes.set(loginHash, { owner_scope: "owner", expires_at: now + 300, consumed_at: null });

  const verifier = "a".repeat(43);
  const challenge = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const authorizeForm = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    state: "state-123",
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: RESOURCE,
    scope: "fraso:publish fraso:status offline_access",
    login_code: loginCode,
  });
  const completed = await handleDANIKMcp(new Request(BASE + "/oauth/authorize/complete", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "CF-Connecting-IP": "203.0.113.10" },
    body: authorizeForm,
  }), env);
  assert.equal(completed.status, 302);
  const callback = new URL(completed.headers.get("location"));
  assert.equal(callback.origin + callback.pathname, REDIRECT);
  assert.equal(callback.searchParams.get("state"), "state-123");
  assert.ok(callback.searchParams.get("code"));
  assert.equal(callback.searchParams.has("iss"), false);

  const exchanged = await handleDANIKMcp(new Request(BASE + "/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: callback.searchParams.get("code"),
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
      resource: RESOURCE,
    }),
  }), env);
  assert.equal(exchanged.status, 200);
  const tokenBody = await exchanged.json();
  assert.equal(tokenBody.token_type, "Bearer");
  assert.equal(tokenBody.scope, "fraso:publish fraso:status offline_access");
  assert.equal(typeof tokenBody.refresh_token, "string");
  assert.equal(tokenBody.refresh_token.length, 43);

  const refreshResponse = await handleDANIKMcp(new Request(BASE + "/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokenBody.refresh_token, client_id: CLIENT_ID, resource: RESOURCE }),
  }), env);
  assert.equal(refreshResponse.status, 200);
  const refreshed = await refreshResponse.json();
  assert.equal(refreshed.token_type, "Bearer");
  assert.equal(typeof refreshed.refresh_token, "string");
  assert.notEqual(refreshed.refresh_token, tokenBody.refresh_token);
  const replayedRefresh = await handleDANIKMcp(new Request(BASE + "/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokenBody.refresh_token, client_id: CLIENT_ID, resource: RESOURCE }),
  }), env);
  assert.equal(replayedRefresh.status, 400);

  const initialized = await handleDANIKMcp(new Request(BASE + "/mcp", {
    method: "POST",
    headers: { authorization: "Bearer " + tokenBody.access_token, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
  }), env);
  assert.equal(initialized.status, 200);
  assert.equal((await initialized.json()).result.serverInfo.name, "DANIK Fraso Publisher");

  const listed = await handleDANIKMcp(new Request(BASE + "/mcp", {
    method: "POST",
    headers: { authorization: "Bearer " + tokenBody.access_token, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
  }), env);
  const tools = (await listed.json()).result.tools;
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["get_fraso_post_status", "publish_fraso_post"]);

  const replayed = await handleDANIKMcp(new Request(BASE + "/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: callback.searchParams.get("code"),
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
      resource: RESOURCE,
    }),
  }), env);
  assert.equal(replayed.status, 400);
});
