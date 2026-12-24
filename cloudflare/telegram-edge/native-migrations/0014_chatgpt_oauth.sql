CREATE TABLE IF NOT EXISTS native_chatgpt_oauth_login_codes (
  code_hash TEXT PRIMARY KEY,
  owner_scope TEXT NOT NULL CHECK (owner_scope = 'owner'),
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_native_chatgpt_oauth_login_codes_expiry
  ON native_chatgpt_oauth_login_codes(expires_at);

CREATE TABLE IF NOT EXISTS native_chatgpt_oauth_authorization_codes (
  code_hash TEXT PRIMARY KEY,
  owner_scope TEXT NOT NULL CHECK (owner_scope = 'owner'),
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  resource TEXT NOT NULL,
  scope TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_native_chatgpt_oauth_authorization_codes_expiry
  ON native_chatgpt_oauth_authorization_codes(expires_at);

CREATE TABLE IF NOT EXISTS native_chatgpt_oauth_attempt_limits (
  ip_hash TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_native_chatgpt_oauth_attempt_limits_window
  ON native_chatgpt_oauth_attempt_limits(window_start);
