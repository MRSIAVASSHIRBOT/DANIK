-- Short-lived, owner-submitted inbox for ChatGPT-to-DANIK publishing.
-- The queue is written only through the authenticated Cloudflare account API.
-- Payload is cleared immediately after processing and never written to logs.
CREATE TABLE IF NOT EXISTS native_chatgpt_publish_queue (
    request_id TEXT PRIMARY KEY NOT NULL CHECK (length(request_id) = 36),
    mode TEXT NOT NULL CHECK (mode IN ('publish', 'dry_run')),
    payload_text TEXT CHECK (payload_text IS NULL OR length(payload_text) BETWEEN 1 AND 3800),
    status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'sent', 'dry_run_ok', 'delivery_unknown', 'failed', 'expired')),
    result_code TEXT CHECK (result_code IS NULL OR length(result_code) <= 64),
    telegram_message_id INTEGER,
    expires_at INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at >= 0),
    created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at >= 0),
    updated_at INTEGER NOT NULL CHECK (typeof(updated_at) = 'integer' AND updated_at >= 0),
    CHECK (
      (status IN ('pending', 'processing') AND payload_text IS NOT NULL) OR
      (status IN ('sent', 'dry_run_ok', 'delivery_unknown', 'failed', 'expired') AND payload_text IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_native_chatgpt_publish_queue_status
    ON native_chatgpt_publish_queue (status, expires_at, created_at);
