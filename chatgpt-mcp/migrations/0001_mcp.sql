-- New private MCP only. No import of legacy Site identities or keys.
CREATE TABLE pairs (
 owner TEXT PRIMARY KEY NOT NULL,
 pair_id TEXT UNIQUE NOT NULL,
 wrapped_key TEXT NOT NULL,
 claim_expiry INTEGER NOT NULL,
 pair_expiry INTEGER NOT NULL,
 watermark INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE login_transactions (
 state_hash TEXT PRIMARY KEY NOT NULL,
 nonce TEXT NOT NULL,
 verifier TEXT NOT NULL,
 expires INTEGER NOT NULL
);
CREATE TABLE web_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL,
 owner TEXT NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX session_expiry ON web_sessions(expires);
CREATE INDEX login_expiry ON login_transactions(expires);
CREATE TABLE owner_access (
 owner TEXT PRIMARY KEY NOT NULL,
 epoch INTEGER NOT NULL
);
