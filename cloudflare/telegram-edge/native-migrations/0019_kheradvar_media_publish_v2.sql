-- Persist explicit queue contract version and a non-reversible immutable payload fingerprint.
-- Existing queue rows remain contract v1; terminal payload cleanup must not erase idempotency evidence.
ALTER TABLE native_chatgpt_publish_queue
ADD COLUMN contract_version INTEGER NOT NULL DEFAULT 1
CHECK (contract_version IN (1, 2));

ALTER TABLE native_chatgpt_publish_queue
ADD COLUMN payload_hash TEXT
CHECK (payload_hash IS NULL OR (length(payload_hash) = 64 AND payload_hash NOT GLOB '*[^0-9a-f]*'));
