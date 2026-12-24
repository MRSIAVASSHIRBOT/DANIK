import { createFrasoPostDraftFromBridge, getFrasoPostDraftStatus } from "./native.js";

const ISSUER = "https://mr-siavash-el-ir-bot.mrsiavashirbot.workers.dev";
const RESOURCE = ISSUER;
const CLIENT_ID = "danik-chatgpt-client";
const TOKEN_LIFETIME_SECONDS = 3600;
const REFRESH_TOKEN_LIFETIME_SECONDS = 90 * 24 * 60 * 60;
const AUTH_CODE_LIFETIME_SECONDS = 180;
const LOGIN_CODE_LIFETIME_SECONDS = 300;
const OAUTH_SCOPES = new Set(["fraso:publish", "fraso:status", "offline_access"]);

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function b64url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromB64url(value) {
  const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

async function sha256Hex(value) {
  return [...await digest(value)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
}

function safeRedirectUri(value) {
  if (typeof value !== "string" || value.length > 512) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "chatgpt.com" || url.username || url.password || url.hash) return false;
    return url.pathname === "/connector_platform_oauth_redirect" ||
      /^\/connector\/oauth\/[A-Za-z0-9_-]{1,128}$/.test(url.pathname);
  } catch {
    return false;
  }
}

function safeResource(value) {
  return typeof value === "string" && value === RESOURCE;
}

function htmlEscape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function authPage(fields, error = "") {
  const hidden = Object.entries(fields).map(([key, value]) =>
    '<input type="hidden" name="' + htmlEscape(key) + '" value="' + htmlEscape(value) + '">',
  ).join("");
  const errorHtml = error ? '<p class="error">' + htmlEscape(error) + "</p>" : "";
  const html = '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>اتصال DANIK به ChatGPT</title><style>body{font:16px system-ui;background:#101827;color:#f4f7fb;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px}.card{max-width:440px;width:100%;background:#1b2638;border:1px solid #35445c;border-radius:18px;padding:24px;box-sizing:border-box}h1{font-size:22px}p{line-height:1.9;color:#c7d2e2}input{width:100%;box-sizing:border-box;padding:14px;border-radius:10px;border:1px solid #60718a;background:#0e1725;color:white;font-size:22px;letter-spacing:4px;text-align:center}button{width:100%;padding:14px;margin-top:14px;border:0;border-radius:10px;background:#6fd2c1;color:#10221f;font-weight:700;font-size:16px}.error{color:#ff9ba8}</style><main class="card"><h1>اتصال امن DANIK به ChatGPT</h1><p>ابتدا در گفت‌وگوی خصوصی با ربات DANIK فرمان <b>/chatgptconnect</b> را اجرا کن. کد ۱۲ رقمی یک‌بارمصرفی که ربات برایت می‌فرستد را اینجا وارد کن. این کد پنج دقیقه اعتبار دارد.</p>' + errorHtml + '<form method="post" action="/oauth/authorize/complete">' + hidden + '<label for="login_code">کد یک‌بارمصرف تلگرام</label><p><input id="login_code" name="login_code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{12}" minlength="12" maxlength="12" required></p><button type="submit">اتصال حساب DANIK</button></form></main></html>';
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      "x-content-type-options": "nosniff",
    },
  });
}

function oauthError(error, status = 400) {
  return json({ error }, status, { "cache-control": "no-store" });
}

async function authorize(request, env, url) {
  const q = url.searchParams;
  const fields = {
    client_id: q.get("client_id") || "",
    redirect_uri: q.get("redirect_uri") || "",
    state: q.get("state") || "",
    code_challenge: q.get("code_challenge") || "",
    code_challenge_method: q.get("code_challenge_method") || "",
    resource: q.get("resource") || "",
    scope: q.get("scope") || "",
  };
  if (
    q.get("response_type") !== "code" ||
    fields.client_id !== CLIENT_ID ||
    !safeRedirectUri(fields.redirect_uri) ||
    !fields.state || fields.state.length > 512 ||
    !/^[A-Za-z0-9_-]{43,128}$/.test(fields.code_challenge) ||
    fields.code_challenge_method !== "S256" ||
    !safeResource(fields.resource)
  ) return oauthError("invalid_authorization_request");
  const scopes = fields.scope.split(/\s+/).filter(Boolean);
  if (!scopes.length || scopes.some(scope => !OAUTH_SCOPES.has(scope))) return oauthError("invalid_scope");
  return authPage(fields);
}

async function completeAuthorize(request, env) {
  const body = await request.text();
  if (body.length > 8192) return oauthError("invalid_request", 413);
  const form = new URLSearchParams(body);
  const fields = Object.fromEntries(["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "resource", "scope"].map(key => [key, form.get(key) || ""]));
  const loginCode = form.get("login_code") || "";
  if (
    fields.client_id !== CLIENT_ID ||
    !safeRedirectUri(fields.redirect_uri) ||
    !fields.state || fields.state.length > 512 ||
    !/^[A-Za-z0-9_-]{43,128}$/.test(fields.code_challenge) ||
    fields.code_challenge_method !== "S256" ||
    !safeResource(fields.resource) ||
    !/^[0-9]{12}$/.test(loginCode)
  ) return oauthError("invalid_authorization_request");

  const scopes = fields.scope.split(/\s+/).filter(Boolean);
  if (!scopes.length || scopes.some(scope => !OAUTH_SCOPES.has(scope))) return oauthError("invalid_scope");
  if (!env.NATIVE_DB || typeof env.NATIVE_DB.prepare !== "function") return oauthError("temporarily_unavailable", 503);

  const now = Math.floor(Date.now() / 1000);
  const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipHash = await sha256Hex(clientIp);
  const windowStart = Math.floor(now / 60) * 60;
  await env.NATIVE_DB.prepare(
    "INSERT INTO native_chatgpt_oauth_attempt_limits (ip_hash, window_start, request_count) VALUES (?, ?, 1) ON CONFLICT(ip_hash) DO UPDATE SET request_count = CASE WHEN native_chatgpt_oauth_attempt_limits.window_start = excluded.window_start THEN native_chatgpt_oauth_attempt_limits.request_count + 1 ELSE 1 END, window_start = excluded.window_start",
  ).bind(ipHash, windowStart).run();
  const attempt = await env.NATIVE_DB.prepare(
    "SELECT request_count FROM native_chatgpt_oauth_attempt_limits WHERE ip_hash = ?",
  ).bind(ipHash).first();
  if (Number(attempt?.request_count || 0) > 10) return oauthError("slow_down", 429);
  const loginHash = await sha256Hex(loginCode);
  const consumed = await env.NATIVE_DB.prepare(
    "UPDATE native_chatgpt_oauth_login_codes SET consumed_at = ? WHERE code_hash = ? AND owner_scope = 'owner' AND consumed_at IS NULL AND expires_at > ?",
  ).bind(now, loginHash, now).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) return authPage(fields, "کد نامعتبر، منقضی یا قبلاً استفاده‌شده است. از ربات کد تازه بگیر.");

  const authorizationCode = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const codeHash = await sha256Hex(authorizationCode);
  await env.NATIVE_DB.prepare(
    "INSERT INTO native_chatgpt_oauth_authorization_codes (code_hash, owner_scope, client_id, redirect_uri, code_challenge, resource, scope, expires_at, consumed_at, created_at) VALUES (?, 'owner', ?, ?, ?, ?, ?, ?, NULL, ?)",
  ).bind(codeHash, fields.client_id, fields.redirect_uri, fields.code_challenge, fields.resource, scopes.join(" "), now + AUTH_CODE_LIFETIME_SECONDS, now).run();

  const redirect = new URL(fields.redirect_uri);
  redirect.searchParams.set("code", authorizationCode);
  redirect.searchParams.set("state", fields.state);
  return new Response(null, { status: 302, headers: { location: redirect.href, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}

async function signAccessToken(env, claims) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.CHATGPT_BRIDGE_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const header = b64url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = b64url(new TextEncoder().encode(JSON.stringify(claims)));
  const unsigned = header + "." + payload;
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(unsigned));
  return unsigned + "." + b64url(signature);
}

async function verifyAccessToken(env, token) {
  if (typeof token !== "string" || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  let header;
  let claims;
  try {
    header = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
  } catch {
    return null;
  }
  if (header?.alg !== "HS256" || header?.typ !== "JWT") return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.CHATGPT_BRIDGE_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  let valid = false;
  try {
    valid = await crypto.subtle.verify("HMAC", key, fromB64url(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  } catch {
    valid = false;
  }
  const now = Math.floor(Date.now() / 1000);
  if (!valid || claims?.iss !== ISSUER || claims?.aud !== RESOURCE || claims?.sub !== String(env.ALLOWED_TELEGRAM_USER_ID) || !Number.isInteger(claims?.exp) || claims.exp <= now || !Number.isInteger(claims?.iat) || claims.iat > now + 60) return null;
  const scopes = typeof claims.scope === "string" ? claims.scope.split(/\s+/).filter(Boolean) : [];
  if (!scopes.length || scopes.some(scope => !OAUTH_SCOPES.has(scope))) return null;
  return { sub: claims.sub, scopes };
}

async function storeRefreshToken(db, clientId, resource, scope, now) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256Hex(token);
  await db.prepare(
    "INSERT INTO native_chatgpt_oauth_refresh_tokens (token_hash, owner_scope, client_id, resource, scope, expires_at, consumed_at, created_at) VALUES (?, 'owner', ?, ?, ?, ?, NULL, ?)",
  ).bind(tokenHash, clientId, resource, scope, now + REFRESH_TOKEN_LIFETIME_SECONDS, now).run();
  return token;
}

async function token(request, env) {
  const body = await request.text();
  if (body.length > 8192) return oauthError("invalid_request", 413);
  const form = new URLSearchParams(body);
  const grantType = form.get("grant_type") || "";
  const clientId = form.get("client_id") || "";
  const resource = form.get("resource") || "";
  if (clientId !== CLIENT_ID || !safeResource(resource)) return oauthError("invalid_grant");
  if (!env.NATIVE_DB || typeof env.NATIVE_DB.prepare !== "function" || typeof env.CHATGPT_BRIDGE_SECRET !== "string" || env.CHATGPT_BRIDGE_SECRET.length < 32) {
    return oauthError("temporarily_unavailable", 503);
  }

  const now = Math.floor(Date.now() / 1000);
  if (grantType === "refresh_token") {
    const refreshToken = form.get("refresh_token") || "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(refreshToken)) return oauthError("invalid_grant");
    const tokenHash = await sha256Hex(refreshToken);
    const row = await env.NATIVE_DB.prepare(
      "SELECT client_id, resource, scope, expires_at, consumed_at FROM native_chatgpt_oauth_refresh_tokens WHERE token_hash = ? AND owner_scope = 'owner'",
    ).bind(tokenHash).first();
    if (!row || row.consumed_at !== null || Number(row.expires_at) <= now || row.client_id !== clientId || row.resource !== resource || !String(row.scope || "").split(/\\s+/).includes("offline_access")) {
      return oauthError("invalid_grant");
    }
    const consumed = await env.NATIVE_DB.prepare(
      "UPDATE native_chatgpt_oauth_refresh_tokens SET consumed_at = ? WHERE token_hash = ? AND owner_scope = 'owner' AND consumed_at IS NULL AND expires_at > ?",
    ).bind(now, tokenHash, now).run();
    if (Number(consumed?.meta?.changes || 0) !== 1) return oauthError("invalid_grant");
    let nextRefreshToken;
    try {
      nextRefreshToken = await storeRefreshToken(env.NATIVE_DB, clientId, resource, row.scope, now);
    } catch {
      return oauthError("temporarily_unavailable", 503);
    }
    const accessToken = await signAccessToken(env, {
      iss: ISSUER, aud: RESOURCE, sub: String(env.ALLOWED_TELEGRAM_USER_ID),
      scope: row.scope, iat: now, exp: now + TOKEN_LIFETIME_SECONDS, jti: crypto.randomUUID(),
    });
    return json({
      access_token: accessToken, token_type: "Bearer", expires_in: TOKEN_LIFETIME_SECONDS,
      refresh_token: nextRefreshToken, scope: row.scope,
    });
  }

  if (grantType !== "authorization_code") return oauthError("unsupported_grant_type");
  const code = form.get("code") || "";
  const redirectUri = form.get("redirect_uri") || "";
  const verifier = form.get("code_verifier") || "";
  if (!code || !safeRedirectUri(redirectUri) || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return oauthError("invalid_grant");

  const codeHash = await sha256Hex(code);
  const row = await env.NATIVE_DB.prepare(
    "SELECT client_id, redirect_uri, code_challenge, resource, scope, expires_at, consumed_at FROM native_chatgpt_oauth_authorization_codes WHERE code_hash = ? AND owner_scope = 'owner'",
  ).bind(codeHash).first();
  if (!row || row.consumed_at !== null || Number(row.expires_at) <= now || row.client_id !== clientId || row.redirect_uri !== redirectUri || row.resource !== resource) return oauthError("invalid_grant");
  const challenge = b64url(await digest(verifier));
  if (!constantTimeEqual(challenge, row.code_challenge)) return oauthError("invalid_grant");

  const consumed = await env.NATIVE_DB.prepare(
    "UPDATE native_chatgpt_oauth_authorization_codes SET consumed_at = ? WHERE code_hash = ? AND owner_scope = 'owner' AND consumed_at IS NULL AND expires_at > ?",
  ).bind(now, codeHash, now).run();
  if (Number(consumed?.meta?.changes || 0) !== 1) return oauthError("invalid_grant");

  const accessToken = await signAccessToken(env, {
    iss: ISSUER, aud: RESOURCE, sub: String(env.ALLOWED_TELEGRAM_USER_ID),
    scope: row.scope, iat: now, exp: now + TOKEN_LIFETIME_SECONDS, jti: crypto.randomUUID(),
  });
  const response = { access_token: accessToken, token_type: "Bearer", expires_in: TOKEN_LIFETIME_SECONDS, scope: row.scope };
  if (String(row.scope || "").split(/\\s+/).includes("offline_access")) {
    try {
      response.refresh_token = await storeRefreshToken(env.NATIVE_DB, clientId, resource, row.scope, now);
    } catch {
      return oauthError("temporarily_unavailable", 503);
    }
  }
  return json(response);
}

const PUBLISH_TOOL = {
  name: "publish_fraso_post",
  title: "انتشار پست در کانال فراسو",
  description: "متن دقیق ارائه‌شده را بلافاصله در کانال رسمی فراسو منتشر می‌کند. فقط وقتی فراخوانی کن که کاربر صریحاً انتشار همین محتوا را خواسته باشد. پیش از انتشار تأیید دوم نخواه؛ محتوای آزمایشی یا حدس‌زده‌شده منتشر نکن. اگر نتیجه delivery_unknown بود، ارسال را خودکار تکرار نکن.",
  inputSchema: {
    type: "object",
    properties: { text: { type: "string", minLength: 1, maxLength: 3800, description: "متن دقیق پست برای انتشار." } },
    required: ["text"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  securitySchemes: [{ type: "oauth2", scopes: ["fraso:publish"] }],
};

const STATUS_TOOL = {
  name: "get_fraso_post_status",
  title: "بررسی وضعیت انتشار پست فراسو",
  description: "وضعیت یک پست قبلی را فقط با شناسه‌ای که ابزار انتشار برگردانده بررسی می‌کند.",
  inputSchema: {
    type: "object",
    properties: { post_id: { type: "string", format: "uuid" } },
    required: ["post_id"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  securitySchemes: [{ type: "oauth2", scopes: ["fraso:status"] }],
};

function rpcResult(id, result) {
  return json({ jsonrpc: "2.0", id, result });
}

function rpcError(id, code, message) {
  return json({ jsonrpc: "2.0", id, error: { code, message } });
}

function authChallenge() {
  return json(
    { error: "unauthorized" },
    401,
    { "www-authenticate": 'Bearer resource_metadata="' + RESOURCE + '/.well-known/oauth-protected-resource", scope="fraso:publish fraso:status"' },
  );
}

async function handleMcp(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const authorization = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) return authChallenge();
  const identity = await verifyAccessToken(env, match[1]);
  if (!identity) return authChallenge();

  let payload;
  try {
    const raw = await request.text();
    if (raw.length > 32768) return json({ error: "request_too_large" }, 413);
    payload = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!payload || payload.jsonrpc !== "2.0" || typeof payload.method !== "string") return rpcError(payload?.id ?? null, -32600, "Invalid Request");
  const id = payload.id ?? null;

  if (payload.method === "notifications/initialized" || payload.method === "notifications/cancelled") {
    return new Response(null, { status: 202, headers: { "cache-control": "no-store" } });
  }
  if (payload.method === "initialize") {
    return rpcResult(id, {
      protocolVersion: "2025-03-26",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "DANIK Fraso Publisher", version: "1.0.0" },
      instructions: "This server publishes exact user-provided content to the configured Fraso Telegram channel. Call publish_fraso_post only after an explicit user request to publish that exact content.",
    });
  }
  if (payload.method === "ping") return rpcResult(id, {});
  if (payload.method === "tools/list") {
    const tools = [];
    if (identity.scopes.includes("fraso:publish")) tools.push(PUBLISH_TOOL);
    if (identity.scopes.includes("fraso:status")) tools.push(STATUS_TOOL);
    return rpcResult(id, { tools });
  }
  if (payload.method === "tools/call") {
    const name = payload.params?.name;
    const args = payload.params?.arguments || {};
    if (name === "publish_fraso_post" && identity.scopes.includes("fraso:publish")) {
      if (Object.keys(args).sort().join(",") !== "text" || typeof args.text !== "string" || !args.text.trim() || args.text.length > 3800) {
        return rpcResult(id, { isError: true, content: [{ type: "text", text: "متن پست نامعتبر است؛ باید بین ۱ تا ۳۸۰۰ نویسه باشد." }] });
      }
      const result = await createFrasoPostDraftFromBridge(env, args.text);
      const isError = result.status !== "post_published";
      return rpcResult(id, {
        isError,
        content: [{ type: "text", text: JSON.stringify(result) }],
        structuredContent: result,
      });
    }
    if (name === "get_fraso_post_status" && identity.scopes.includes("fraso:status")) {
      const postId = args.post_id;
      const result = await getFrasoPostDraftStatus(env, postId);
      const isError = !["sent", "pending", "sending", "delivery_unknown", "cancelled", "expired"].includes(result.status);
      return rpcResult(id, { isError, content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result });
    }
    return rpcResult(id, { isError: true, content: [{ type: "text", text: "ابزار یا مجوز درخواستی در دسترس نیست." }] });
  }
  return rpcError(id, -32601, "Method not found");
}

export async function handleDANIKMcp(request, env, url = new URL(request.url)) {
  if (url.pathname === "/.well-known/oauth-protected-resource" && request.method === "GET") {
    return json({
      resource: RESOURCE,
      authorization_servers: [ISSUER],
      scopes_supported: ["fraso:publish", "fraso:status", "offline_access"],
      resource_documentation: "https://github.com/MRSIAVASSHIRBOT/DANIK",
    });
  }
  if (url.pathname === "/.well-known/oauth-authorization-server" && request.method === "GET") {
    return json({
      issuer: ISSUER,
      authorization_response_iss_parameter_supported: false,
      authorization_endpoint: ISSUER + "/oauth/authorize",
      token_endpoint: ISSUER + "/oauth/token",
      token_endpoint_auth_methods_supported: ["none"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["fraso:publish", "fraso:status", "offline_access"],
    });
  }
  if (url.pathname === "/oauth/authorize" && request.method === "GET") return authorize(request, env, url);
  if (url.pathname === "/oauth/authorize/complete" && request.method === "POST") return completeAuthorize(request, env);
  if (url.pathname === "/oauth/token" && request.method === "POST") return token(request, env);
  if (url.pathname === "/mcp") return handleMcp(request, env);
  return json({ error: "not_found" }, 404);
}

export const DANIK_OAUTH_CLIENT_ID = CLIENT_ID;
export const DANIK_OAUTH_LOGIN_CODE_TTL_SECONDS = LOGIN_CODE_LIFETIME_SECONDS;
