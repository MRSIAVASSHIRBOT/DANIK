CREATE TABLE IF NOT EXISTS native_chatgpt_oauth_refresh_tokens (
  token_hash TEXT PRIMARY KEY,
  owner_scope TEXT NOT NULL CHECK (owner_scope = 'owner'),
  client_id TEXT NOT NULL,
  resource TEXT NOT NULL,
  scope TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_native_chatgpt_oauth_refresh_tokens_expiry
  ON native_chatgpt_oauth_refresh_tokens(expires_at);
