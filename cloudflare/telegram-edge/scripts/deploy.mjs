import { assertBridgeHubStatusSchema, assertBridgeRuntimeStatusSchema, assertTelegramJobFileSchema, findQueueDatabaseBinding } from "./d1-schema.mjs";
import { getPromotedDeploymentWithRetry, getUploadedVersionWithRetry } from "./deploy-retry.mjs";
import { assertNativeBusinessTable, assertNativeCoreSchema, assertNativeInteractionTable, assertNativeChannelPostTable, findNativeDatabaseBinding } from "./native-business-schema.mjs";
import { assertBindings, assertOptionalDnsHostnameBinding, withOptionalBindings } from "./deploy-bindings.mjs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const commitSha = process.env.GITHUB_SHA;
const workerName = "mr-siavash-el-ir-bot";
const compatibilityDate = "2026-11-30";
const expectedBindings = [
  ["AI", "ai"],
  ["AI_MODEL", "plain_text"],
  ["ALLOWED_TELEGRAM_USER_ID", "plain_text"],
  ["BRIDGE_SHARED_SECRET", "secret_text"],
  ["CHATGPT_BRIDGE_SECRET", "secret_text"],
  ["DB", "d1"],
  ["NATIVE_DB", "d1"],
  ["QUEUE_ENCRYPTION_KEY", "secret_text"],
  ["TELEGRAM_BOT_TOKEN", "secret_text"],
  ["TELEGRAM_BUSINESS_UPDATES_ENABLED", "plain_text"],
  ["TELEGRAM_RUNTIME_MODE", "plain_text"],
  ["TELEGRAM_WEBHOOK_SECRET", "secret_text"],
  ["TELEGRAM_WEBHOOK_URL", "plain_text"],
  ["FRASO_CHANNEL_ID", "plain_text"],
  ["FRASO_PUBLIC_URL", "plain_text"],
  ["WEBHOOK_SETUP_SECRET", "secret_text"],
];
const keepBindingTypes = ["ai", "d1", "plain_text", "secret_text"];

if (!accountId || !/^[a-f0-9]{32}$/i.test(accountId)) {
  throw new Error("CLOUDFLARE_ACCOUNT_ID is missing or malformed.");
}
if (!apiToken) throw new Error("CLOUDFLARE_API_TOKEN is not configured.");
if (!commitSha || !/^[a-f0-9]{40}$/i.test(commitSha)) {
  throw new Error("GITHUB_SHA is missing or malformed.");
}

const basePath = `/accounts/${accountId}/workers/scripts/${workerName}`;
async function api(method, path, body) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiToken}`,
      ...(body instanceof FormData ? {} : body ? { "content-type": "application/json" } : {}),
    },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Cloudflare API returned a non-JSON response (HTTP ${response.status}).`);
  }
  if (!response.ok || payload.success !== true) {
    const code = payload.errors?.[0]?.code;
    throw new Error(`Cloudflare API ${method} failed (HTTP ${response.status}${code ? `, code ${code}` : ""}).`);
  }
  return payload.result;
}
function activeVersion(deployments) {
  const latest = deployments?.[0];
  const versions = latest?.versions || [];
  if (!latest || versions.length !== 1 || versions[0].percentage !== 100) {
    throw new Error("Current production deployment is not a single 100% version; deployment stopped safely.");
  }
  return versions[0].version_id;
}

const settingsBefore = await api("GET", `${basePath}/settings`);
const previousBindings = expectedBindings.filter(([name]) => name !== "FRASO_CHANNEL_ID");
const preBusinessBindings = previousBindings.filter(([name]) => name !== "TELEGRAM_BUSINESS_UPDATES_ENABLED");
const mediaHostBindingName = "KHERADVAR_PUBLIC_MEDIA_HOST";
const mediaHostBindingPresentBefore = assertOptionalDnsHostnameBinding(
  settingsBefore.bindings,
  mediaHostBindingName,
);
const preDeployBindingInventories = withOptionalBindings(
  [preBusinessBindings, previousBindings, expectedBindings],
  [[mediaHostBindingName, "plain_text"]],
);
assertBindings(settingsBefore.bindings, "Pre-deploy check", preDeployBindingInventories);
const observabilityBefore = JSON.stringify(settingsBefore.observability || null);

// File-bridge routes select the durable output receipt columns. Never upload
// or promote a Worker until the exact queue D1 database has the additive schema.
const queueDatabaseId = findQueueDatabaseBinding(settingsBefore.bindings);
const queueSchema = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${queueDatabaseId}/query`,
  { sql: "PRAGMA table_info(telegram_jobs)" },
);
assertTelegramJobFileSchema(queueSchema);

// The authenticated Bridge heartbeat is additive and belongs only to DB.
// Apply it idempotently before promoting Worker code that writes this table.
const bridgeRuntimeMigrationSql = readFileSync(
  resolve("migrations/0006_bridge_runtime_status.sql"),
  "utf8",
);
if (!bridgeRuntimeMigrationSql.trim()) {
  throw new Error("Local Bridge runtime migration is empty; deployment stopped safely.");
}
const bridgeRuntimeMigrationResult = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${queueDatabaseId}/query`,
  { sql: bridgeRuntimeMigrationSql },
);
if (
  !Array.isArray(bridgeRuntimeMigrationResult) ||
  bridgeRuntimeMigrationResult.some((statement) => statement?.success !== true)
) {
  throw new Error("Local Bridge runtime migration did not complete successfully; Worker deployment stopped safely.");
}
const bridgeRuntimeSchema = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${queueDatabaseId}/query`,
  { sql: "PRAGMA table_info(bridge_runtime_status)" },
);
assertBridgeRuntimeStatusSchema(bridgeRuntimeSchema);
console.log("Local Bridge runtime heartbeat migration applied and verified on DB.");

const hubStatusMigrationSql = readFileSync(
  resolve("migrations/0007_bridge_hub_status.sql"),
  "utf8",
);
if (!hubStatusMigrationSql.trim()) {
  throw new Error("Hub pairing status migration is empty; deployment stopped safely.");
}
const hubStatusMigrationResult = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${queueDatabaseId}/query`,
  { sql: hubStatusMigrationSql },
);
if (
  !Array.isArray(hubStatusMigrationResult) ||
  hubStatusMigrationResult.some((statement) => statement?.success !== true)
) {
  throw new Error("Hub pairing status migration did not complete successfully; Worker deployment stopped safely.");
}
const hubStatusSchema = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${queueDatabaseId}/query`,
  { sql: "PRAGMA table_info(bridge_hub_status)" },
);
assertBridgeHubStatusSchema(hubStatusSchema);
console.log("Non-secret Hub pairing status migration applied and verified on DB.");

// Native Business schema belongs only to NATIVE_DB. Never run this additive
// migration against DB, which remains the independent legacy file-bridge store.
const nativeDatabaseId = findNativeDatabaseBinding(settingsBefore.bindings);
const nativeDatabase = await api(
  "GET",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}`,
);
if (nativeDatabase?.name !== "mr-siavash-el-ai-native-state") {
  throw new Error("NATIVE_DB does not resolve to the expected EL_AI Native database; deployment stopped safely.");
}
const nativeBookmark = await api(
  "GET",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/time_travel/bookmark`,
);
if (typeof nativeBookmark?.bookmark !== "string" || !nativeBookmark.bookmark) {
  throw new Error("Could not capture a pre-migration NATIVE_DB bookmark; deployment stopped safely.");
}
const nativeCoreSchema = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_owner_preferences)" },
);
assertNativeCoreSchema(nativeCoreSchema);

const businessMigrationSql = readFileSync(resolve("native-migrations/0010_telegram_business.sql"), "utf8");
if (!businessMigrationSql.trim()) throw new Error("Native Business migration is empty.");
const migrationResult = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: businessMigrationSql },
);
if (!Array.isArray(migrationResult) || migrationResult.some((statement) => statement?.success !== true)) {
  throw new Error("Native Business migration did not complete successfully; Worker deployment stopped safely.");
}
const businessTables = [
  "native_business_connections",
  "native_business_auto_reply_preferences",
  "native_business_auto_reply_attempts",
  "native_business_reply_drafts",
  "native_business_quick_replies",
];
for (const tableName of businessTables) {
  const columns = await api(
    "POST",
    `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
    { sql: "PRAGMA table_info(" + tableName + ")" },
  );
  assertNativeBusinessTable(tableName, columns);
}

const autonomyMigrationSql = readFileSync(resolve("native-migrations/0011_business_ai_autonomy.sql"), "utf8");
if (!autonomyMigrationSql.trim()) throw new Error("Native Business AI autonomy migration is empty.");
const autonomyMigrationResult = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: autonomyMigrationSql },
);
if (!Array.isArray(autonomyMigrationResult) || autonomyMigrationResult.some((statement) => statement?.success !== true)) {
  throw new Error("Native Business AI autonomy migration did not complete successfully; Worker deployment stopped safely.");
}
const autonomyTables = [
  "native_business_autonomy_preferences",
  "native_business_contact_policies",
  "native_business_customer_sessions",
  "native_business_style_examples",
  "native_business_automation_logs",
];
for (const tableName of autonomyTables) {
  const columns = await api(
    "POST",
    `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
    { sql: "PRAGMA table_info(" + tableName + ")" },
  );
  assertNativeBusinessTable(tableName, columns);
}
console.log("Native Business migrations 0010 and 0011 applied and verified on NATIVE_DB; the pre-migration time-travel bookmark was captured.");

const interactionMigrationSql = readFileSync(resolve("native-migrations/0012_interaction_suite.sql"), "utf8");
if (!interactionMigrationSql.trim()) throw new Error("Native interaction migration is empty.");
const interactionMigrationResult = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: interactionMigrationSql },
);
if (!Array.isArray(interactionMigrationResult) || interactionMigrationResult.some((statement) => statement?.success !== true)) {
  throw new Error("Native interaction migration did not complete successfully; Worker deployment stopped safely.");
}
for (const tableName of ["native_interaction_settings", "native_interaction_records"]) {
  const columns = await api(
    "POST",
    `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
    { sql: "PRAGMA table_info(" + tableName + ")" },
  );
  assertNativeInteractionTable(tableName, columns);
}
console.log("Native interaction migration 0012 applied and verified on NATIVE_DB.");
 
const channelPostMigrationSql = readFileSync(resolve("native-migrations/0013_native_channel_post_drafts.sql"), "utf8");
if (!channelPostMigrationSql.trim()) throw new Error("Native channel-post migration is empty.");
const channelPostMigrationResult = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: channelPostMigrationSql },
);
if (!Array.isArray(channelPostMigrationResult) || channelPostMigrationResult.some((statement) => statement?.success !== true)) {
  throw new Error("Native channel-post migration did not complete successfully; Worker deployment stopped safely.");
}
const channelPostColumns = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_channel_post_drafts)" },
);
assertNativeChannelPostTable(channelPostColumns);
console.log("Native channel-post migration 0013 applied and verified on NATIVE_DB.");

const chatgptOAuthMigrationSql = readFileSync(resolve("native-migrations/0014_chatgpt_oauth.sql"), "utf8");
if (!chatgptOAuthMigrationSql.trim()) throw new Error("ChatGPT OAuth migration is empty.");
const chatgptOAuthMigrationResult = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: chatgptOAuthMigrationSql },
);
if (!Array.isArray(chatgptOAuthMigrationResult) || chatgptOAuthMigrationResult.some((statement) => statement?.success !== true)) {
  throw new Error("ChatGPT OAuth migration did not complete successfully; Worker deployment stopped safely.");
}
for (const [tableName, requiredColumns] of [
  ["native_chatgpt_oauth_login_codes", ["code_hash", "owner_scope", "expires_at", "consumed_at", "created_at"]],
  ["native_chatgpt_oauth_authorization_codes", ["code_hash", "owner_scope", "client_id", "redirect_uri", "code_challenge", "resource", "scope", "expires_at", "consumed_at", "created_at"]],
  ["native_chatgpt_oauth_attempt_limits", ["ip_hash", "window_start", "request_count"]],
]) {
  const schema = await api(
    "POST",
    `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
    { sql: "PRAGMA table_info(" + tableName + ")" },
  );
  const columns = new Set((schema?.[0]?.results || []).map((column) => column.name));
  if (requiredColumns.some((column) => !columns.has(column))) {
    throw new Error("ChatGPT OAuth schema verification failed for " + tableName + "; Worker deployment stopped safely.");
  }
}
console.log("Native ChatGPT OAuth migration 0014 applied and verified on NATIVE_DB.");

const chatgptRefreshMigrationSql = readFileSync(resolve("native-migrations/0015_chatgpt_oauth_refresh_tokens.sql"), "utf8");
if (!chatgptRefreshMigrationSql.trim()) throw new Error("ChatGPT OAuth refresh-token migration is empty.");
const chatgptRefreshMigrationResult = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: chatgptRefreshMigrationSql },
);
if (!Array.isArray(chatgptRefreshMigrationResult) || chatgptRefreshMigrationResult.some((statement) => statement?.success !== true)) {
  throw new Error("ChatGPT OAuth refresh-token migration did not complete successfully; Worker deployment stopped safely.");
}
const refreshTokenSchema = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_chatgpt_oauth_refresh_tokens)" },
);
const refreshTokenColumns = new Set((refreshTokenSchema?.[0]?.results || []).map((column) => column.name));
if (["token_hash", "owner_scope", "client_id", "resource", "scope", "expires_at", "consumed_at", "created_at"].some((column) => !refreshTokenColumns.has(column))) {
  throw new Error("ChatGPT OAuth refresh-token schema verification failed; Worker deployment stopped safely.");
}
console.log("Native ChatGPT OAuth refresh-token migration 0015 applied and verified on NATIVE_DB.");

const chatgptPublishQueueMigrationSql = readFileSync(resolve("native-migrations/0016_chatgpt_publish_queue.sql"), "utf8");
if (!chatgptPublishQueueMigrationSql.trim()) throw new Error("ChatGPT publish-queue migration is empty.");
const chatgptPublishQueueMigrationResult = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: chatgptPublishQueueMigrationSql },
);
if (!Array.isArray(chatgptPublishQueueMigrationResult) || chatgptPublishQueueMigrationResult.some((statement) => statement?.success !== true)) {
  throw new Error("ChatGPT publish-queue migration did not complete successfully; Worker deployment stopped safely.");
}
const chatgptPublishQueueSchema = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_chatgpt_publish_queue)" },
);
const chatgptPublishQueueColumns = new Set((chatgptPublishQueueSchema?.[0]?.results || []).map((column) => column.name));
if (["request_id", "mode", "payload_text", "status", "result_code", "telegram_message_id", "expires_at", "created_at", "updated_at"].some((column) => !chatgptPublishQueueColumns.has(column))) {
  throw new Error("ChatGPT publish-queue schema verification failed; Worker deployment stopped safely.");
}

console.log("Native ChatGPT short-lived publish inbox migration 0016 applied and verified on NATIVE_DB.");

// Migration 0017 is additive but SQLite ALTER TABLE ADD COLUMN is not
// repeatable. Inspect the live NATIVE_DB first, apply only when missing, and
// verify the exact column before uploading code that selects it.
const chatgptVideoQueueBefore = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_chatgpt_publish_queue)" },
);
const chatgptVideoQueueBeforeColumns = new Set((chatgptVideoQueueBefore?.[0]?.results || []).map((column) => column.name));
if (!chatgptVideoQueueBeforeColumns.has("video_url")) {
  const chatgptVideoQueueMigrationSql = readFileSync(resolve("native-migrations/0017_chatgpt_video_publish_queue.sql"), "utf8");
  if (!chatgptVideoQueueMigrationSql.trim()) throw new Error("ChatGPT video-queue migration is empty.");
  const chatgptVideoQueueMigrationResult = await api(
    "POST",
    `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
    { sql: chatgptVideoQueueMigrationSql },
  );
  if (!Array.isArray(chatgptVideoQueueMigrationResult) || chatgptVideoQueueMigrationResult.some((statement) => statement?.success !== true)) {
    throw new Error("ChatGPT video-queue migration did not complete successfully; Worker deployment stopped safely.");
  }
}
const chatgptVideoQueueAfter = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_chatgpt_publish_queue)" },
);
const chatgptVideoQueueAfterColumns = new Set((chatgptVideoQueueAfter?.[0]?.results || []).map((column) => column.name));
if (!["request_id", "mode", "payload_text", "video_url", "status", "result_code", "telegram_message_id", "expires_at", "created_at", "updated_at"].every((column) => chatgptVideoQueueAfterColumns.has(column))) {
  throw new Error("ChatGPT video-queue schema verification failed; Worker deployment stopped safely.");
}
console.log("Native ChatGPT video-publish queue migration 0017 applied or already present and verified on NATIVE_DB.");

// Migration 0018 is additive and repeatable only after inspecting the live
// schema. Keep old text/video rows valid while adding the optional image URL.
const chatgptImageQueueBefore = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_chatgpt_publish_queue)" },
);
const chatgptImageQueueBeforeColumns = new Set((chatgptImageQueueBefore?.[0]?.results || []).map((column) => column.name));
if (!chatgptImageQueueBeforeColumns.has("image_url")) {
  const chatgptImageQueueMigrationSql = readFileSync(resolve("native-migrations/0018_chatgpt_image_publish_queue.sql"), "utf8");
  if (!chatgptImageQueueMigrationSql.trim()) throw new Error("ChatGPT image-queue migration is empty.");
  const chatgptImageQueueMigrationResult = await api(
    "POST",
    `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
    { sql: chatgptImageQueueMigrationSql },
  );
  if (!Array.isArray(chatgptImageQueueMigrationResult) || chatgptImageQueueMigrationResult.some((statement) => statement?.success !== true)) {
    throw new Error("ChatGPT image-queue migration did not complete successfully; Worker deployment stopped safely.");
  }
}
const chatgptImageQueueAfter = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_chatgpt_publish_queue)" },
);
const chatgptImageQueueAfterColumns = new Set((chatgptImageQueueAfter?.[0]?.results || []).map((column) => column.name));
if (!["request_id", "mode", "payload_text", "video_url", "image_url", "status", "result_code", "telegram_message_id", "expires_at", "created_at", "updated_at"].every((column) => chatgptImageQueueAfterColumns.has(column))) {
  throw new Error("ChatGPT image-publish queue schema verification failed; Worker deployment stopped safely.");
}

console.log("Native ChatGPT image-publish queue migration 0018 applied or already present and verified on NATIVE_DB.");

// Migration 0019 persists the explicit publishing contract version and an immutable
// payload fingerprint. Inspect first so the additive ALTER statements are never replayed.
const kheradvarMediaQueueBefore = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_chatgpt_publish_queue)" },
);
const kheradvarMediaQueueBeforeColumns = new Set((kheradvarMediaQueueBefore?.[0]?.results || []).map((column) => column.name));
if (!kheradvarMediaQueueBeforeColumns.has("contract_version") || !kheradvarMediaQueueBeforeColumns.has("payload_hash")) {
  const migrationSql = readFileSync(resolve("native-migrations/0019_kheradvar_media_publish_v2.sql"), "utf8");
  if (!migrationSql.trim()) throw new Error("KHERADVAR media queue migration is empty.");
  if (kheradvarMediaQueueBeforeColumns.has("contract_version") || kheradvarMediaQueueBeforeColumns.has("payload_hash")) {
    throw new Error("KHERADVAR media queue schema is partially migrated; manual reconciliation required.");
  }
  const migrationResult = await api(
    "POST",
    `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
    { sql: migrationSql },
  );
  if (!Array.isArray(migrationResult) || migrationResult.some((statement) => statement?.success !== true)) {
    throw new Error("KHERADVAR media queue migration did not complete successfully; Worker deployment stopped safely.");
  }
}
const kheradvarMediaQueueAfter = await api(
  "POST",
  `/accounts/${accountId}/d1/database/${nativeDatabaseId}/query`,
  { sql: "PRAGMA table_info(native_chatgpt_publish_queue)" },
);
const kheradvarMediaQueueAfterColumns = new Set((kheradvarMediaQueueAfter?.[0]?.results || []).map((column) => column.name));
if (!["request_id", "mode", "payload_text", "video_url", "image_url", "contract_version", "payload_hash", "status", "result_code", "telegram_message_id", "expires_at", "created_at", "updated_at"].every((column) => kheradvarMediaQueueAfterColumns.has(column))) {
  throw new Error("KHERADVAR media queue schema verification failed; Worker deployment stopped safely.");
}
const kheradvarMediaQueueColumnInfo = new Map(
  (kheradvarMediaQueueAfter?.[0]?.results || []).map((column) => [column.name, column]),
);
const contractVersionColumn = kheradvarMediaQueueColumnInfo.get("contract_version");
const payloadHashColumn = kheradvarMediaQueueColumnInfo.get("payload_hash");
if (
  contractVersionColumn?.type?.toUpperCase() !== "INTEGER" ||
  Number(contractVersionColumn?.notnull) !== 1 ||
  Number(contractVersionColumn?.dflt_value) !== 1 ||
  payloadHashColumn?.type?.toUpperCase() !== "TEXT" ||
  Number(payloadHashColumn?.notnull) !== 0
) {
  throw new Error("KHERADVAR media queue column types/defaults are unsafe; Worker deployment stopped.");
}
console.log("KHERADVAR media queue migration 0019 applied or already present and verified on NATIVE_DB.");






const schedulesBefore = await api("GET", `${basePath}/schedules`);
const cronBefore = (schedulesBefore.schedules || []).map((item) => item.cron).sort();

const deploymentsBefore = await api("GET", `${basePath}/deployments`);
const previousVersionId = activeVersion(deploymentsBefore.deployments);

const tempDir = mkdtempSync(join(tmpdir(), "el-ai-worker-"));
try {
  const outputFile = join(tempDir, "worker.js");
  const sourceFile = resolve("src/index.js");
  const build = spawnSync(
    "npx",
    ["--yes", "esbuild@0.25.12", sourceFile, "--bundle", "--format=esm", "--platform=browser", "--target=es2022", `--outfile=${outputFile}`],
    { cwd: process.cwd(), encoding: "utf8", stdio: "pipe" },
  );
  if (build.status !== 0) {
    throw new Error(`Worker bundle failed: ${(build.stderr || "esbuild failed").slice(0, 1200)}`);
  }

  const metadata = {
    main_module: "worker.js",
    compatibility_date: compatibilityDate,
    compatibility_flags: [],
    usage_model: "standard",
    keep_bindings: keepBindingTypes,
    bindings: [
      { name: "TELEGRAM_BUSINESS_UPDATES_ENABLED", type: "plain_text", text: "true" },
      { name: "FRASO_CHANNEL_ID", type: "plain_text", text: "@MR_SIAVASH_IR_CIA_BOT" },
    ],
    annotations: {
      "workers/commit_sha": commitSha,
      "workers/repository_url": "https://github.com/MRSIAVASSHIRBOT/MR_SIAVASH_EL_AI",
      "workers/message": `GitHub Actions production deploy ${commitSha.slice(0, 7)}`,
    },
  };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }), "metadata.json");
  form.append("worker.js", new Blob([readFileSync(outputFile)], { type: "application/javascript+module" }), "worker.js");

  const uploaded = await api("POST", `${basePath}/versions`, form);
  const versionId = uploaded?.id;
  if (!versionId) throw new Error("Cloudflare did not return a Worker version ID.");

  const version = await getUploadedVersionWithRetry(api, basePath, versionId);
  const mediaHostBindingPresentInVersion = assertOptionalDnsHostnameBinding(
    version.resources?.bindings,
    mediaHostBindingName,
  );
  if (mediaHostBindingPresentInVersion !== mediaHostBindingPresentBefore) {
    throw new Error("Uploaded-version verification failed: KHERADVAR media host binding was not preserved.");
  }
  assertBindings(
    version.resources?.bindings,
    "Uploaded-version verification",
    withOptionalBindings([expectedBindings], [[mediaHostBindingName, "plain_text"]]),
  );

  const deploymentsImmediatelyBefore = await api("GET", `${basePath}/deployments`);
  const stillActiveVersionId = activeVersion(deploymentsImmediatelyBefore.deployments);
  if (stillActiveVersionId !== previousVersionId) {
    throw new Error("Production changed during this run; uploaded version was not promoted.");
  }

  await api("POST", `${basePath}/deployments`, {
    strategy: "percentage",
    versions: [{ version_id: versionId, percentage: 100 }],
    annotations: {
      "workers/message": `GitHub Actions deploy ${commitSha.slice(0, 7)}`,
    },
  });

  try {
    const [deploymentsAfter, settingsAfter, schedulesAfter] = await Promise.all([
      getPromotedDeploymentWithRetry(api, basePath, versionId, previousVersionId),
      api("GET", `${basePath}/settings`),
      api("GET", `${basePath}/schedules`),
    ]);
    const latest = deploymentsAfter.deployments?.[0];
    if (latest?.versions?.length !== 1 || latest.versions[0].version_id !== versionId || latest.versions[0].percentage !== 100) {
      throw new Error("Post-deploy verification failed: new version is not serving 100% traffic.");
    }
    const mediaHostBindingPresentAfter = assertOptionalDnsHostnameBinding(
      settingsAfter.bindings,
      mediaHostBindingName,
    );
    if (mediaHostBindingPresentAfter !== mediaHostBindingPresentBefore) {
      throw new Error("Post-deploy verification failed: KHERADVAR media host binding changed unexpectedly.");
    }
    assertBindings(
      settingsAfter.bindings,
      "Post-deploy check",
      withOptionalBindings([expectedBindings], [[mediaHostBindingName, "plain_text"]]),
    );
    if (settingsAfter.compatibility_date !== compatibilityDate) {
      throw new Error("Post-deploy verification failed: compatibility date changed unexpectedly.");
    }
    if (JSON.stringify(settingsAfter.observability || null) !== observabilityBefore) {
      throw new Error("Post-deploy verification failed: observability settings changed unexpectedly.");
    }
    const cronAfter = (schedulesAfter.schedules || []).map((item) => item.cron).sort();
    if (JSON.stringify(cronBefore) !== JSON.stringify(cronAfter)) {
      throw new Error("Cron schedule changed unexpectedly; investigate the deployment.");
    }

    const health = await fetch("https://mr-siavash-el-ir-bot.mrsiavashirbot.workers.dev/health", { cache: "no-store" });
    if (!health.ok) throw new Error(`Post-deploy /health check failed (HTTP ${health.status}).`);
    const readiness = await fetch("https://mr-siavash-el-ir-bot.mrsiavashirbot.workers.dev/ready", { cache: "no-store" });
    let readinessBody;
    try {
      readinessBody = await readiness.json();
    } catch {
      throw new Error("Post-deploy /ready returned a non-JSON response.");
    }
    if (!readiness.ok || readinessBody?.status !== "ready") {
      throw new Error(`Post-deploy /ready check failed (HTTP ${readiness.status}).`);
    }

    console.log(`Deployed Worker version ${versionId} for commit ${commitSha.slice(0, 7)}; bindings, compatibility date, Cron, /health and /ready verified.`);
  } catch (verificationError) {
    await api("POST", `${basePath}/deployments`, {
      strategy: "percentage",
      versions: [{ version_id: previousVersionId, percentage: 100 }],
      annotations: {
        "workers/message": `Automatic rollback after failed verification for ${commitSha.slice(0, 7)}`,
      },
    });
    const rollback = await api("GET", `${basePath}/deployments`);
    const restored = rollback.deployments?.[0]?.versions;
    if (restored?.length !== 1 || restored[0].version_id !== previousVersionId || restored[0].percentage !== 100) {
      throw new Error("Deployment verification failed and automatic rollback could not be confirmed.");
    }
    throw new Error(`Deployment verification failed; previous version was restored. ${verificationError.message}`);
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
