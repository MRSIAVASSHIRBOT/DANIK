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
  assert.deepEqual(resourceBody.scopes_supported, ["fraso:publish", "fraso:status"]);

  const authorization = await handleDANIKMcp(new Request(BASE + "/.well-known/oauth-authorization-server"), {});
  const authorizationBody = await authorization.json();
  assert.equal(authorization.status, 200);
  assert.equal(authorizationBody.issuer, BASE);
  assert.equal(authorizationBody.authorization_endpoint, BASE + "/oauth/authorize");
  assert.equal(authorizationBody.token_endpoint, BASE + "/oauth/token");
  assert.deepEqual(authorizationBody.code_challenge_methods_supported, ["S256"]);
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
    scope: "fraso:publish fraso:status",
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
