-- Owner-approved, encrypted drafts for publishing text posts to the configured Fraso channel.
-- Delivery state prevents automatic retries after ambiguous Telegram outcomes.
CREATE TABLE IF NOT EXISTS native_channel_post_drafts (
    post_id TEXT PRIMARY KEY NOT NULL CHECK (length(post_id) = 36),
    owner_scope TEXT NOT NULL CHECK (owner_scope = 'owner'),
    payload_ciphertext TEXT NOT NULL CHECK (length(payload_ciphertext) BETWEEN 1 AND 20000),
    status TEXT NOT NULL CHECK (status IN ('pending', 'sending', 'sent', 'cancelled', 'delivery_unknown')),
    telegram_message_id INTEGER,
    expires_at INTEGER NOT NULL CHECK (typeof(expires_at) = 'integer' AND expires_at >= 0),
    published_at INTEGER,
    created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at >= 0),
    updated_at INTEGER NOT NULL CHECK (typeof(updated_at) = 'integer' AND updated_at >= 0)
);

CREATE INDEX IF NOT EXISTS idx_native_channel_post_drafts_status_expiry
    ON native_channel_post_drafts (owner_scope, status, expires_at);
