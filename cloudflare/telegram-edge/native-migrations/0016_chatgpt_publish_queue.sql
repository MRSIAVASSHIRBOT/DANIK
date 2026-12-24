-- Encrypted inbox for ChatGPT-to-DANIK publishing requests.
-- Content is hybrid-encrypted with a public RSA key; only the Worker holds the private key.
CREATE TABLE IF NOT EXISTS native_chatgpt_publish_queue (
    request_id TEXT PRIMARY KEY NOT NULL CHECK (length(request_id) = 36),
    wrapped_key TEXT NOT NULL CHECK (length(wrapped_key) BETWEEN 300 AND 1024),
    iv TEXT NOT NULL CHECK (length(iv) = 16),
    ciphertext TEXT NOT NULL CHECK (length(ciphertext) BETWEEN 22 AND 26000),
    status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'sent', 'dry_run_ok', 'delivery_unknown', 'failed', 'expired')),
    result_code TEXT CHECK (result_code IS NULL OR length(result_code) <= 64),
    telegram_message_id INTEGER,
    expires_at INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at >= 0),
    created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at >= 0),
    updated_at INTEGER NOT NULL CHECK (typeof(updated_at) = 'integer' AND updated_at >= 0)
);

CREATE INDEX IF NOT EXISTS idx_native_chatgpt_publish_queue_status
    ON native_chatgpt_publish_queue (status, expires_at, created_at);
