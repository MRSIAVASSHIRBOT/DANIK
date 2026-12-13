-- Owner-scoped interaction command state. Payloads are encrypted before storage.
CREATE TABLE IF NOT EXISTS native_interaction_settings (
    owner_scope TEXT PRIMARY KEY NOT NULL CHECK (owner_scope = 'owner'),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    updated_at INTEGER NOT NULL CHECK (typeof(updated_at) = 'integer' AND updated_at >= 0)
);

CREATE TABLE IF NOT EXISTS native_interaction_records (
    record_id TEXT PRIMARY KEY NOT NULL CHECK (length(record_id) = 10),
    owner_scope TEXT NOT NULL CHECK (owner_scope = 'owner'),
    kind TEXT NOT NULL CHECK (kind IN ('promise', 'contract', 'steps', 'ask', 'onreply', 'sync')),
    payload_ciphertext TEXT NOT NULL CHECK (length(payload_ciphertext) BETWEEN 1 AND 12000),
    status TEXT NOT NULL CHECK (status IN ('active', 'cancelled', 'deleted')),
    created_at INTEGER NOT NULL CHECK (typeof(created_at) = 'integer' AND created_at >= 0),
    updated_at INTEGER NOT NULL CHECK (typeof(updated_at) = 'integer' AND updated_at >= 0)
);

CREATE INDEX IF NOT EXISTS idx_native_interaction_records_owner_kind
    ON native_interaction_records (owner_scope, kind, status, created_at DESC);
