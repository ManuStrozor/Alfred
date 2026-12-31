-- Additive migration for the dedicated closed MCP. Includes no imported credentials or data.
CREATE TABLE device_owner (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 owner TEXT NOT NULL UNIQUE,
 token_hash TEXT NOT NULL UNIQUE,
 epoch INTEGER NOT NULL,
 authorized_epoch INTEGER,
 expires INTEGER NOT NULL
);
-- Keep consumed enrollment hashes even after expiry; an admin must provision a fresh code.
CREATE TABLE device_enrollments (
 code_hash TEXT PRIMARY KEY NOT NULL,
 claimed_at INTEGER NOT NULL
);
CREATE TABLE device_authorizations (
 handle_hash TEXT PRIMARY KEY NOT NULL,
 code_hash TEXT UNIQUE NOT NULL,
 owner TEXT NOT NULL,
 epoch INTEGER NOT NULL,
 expires INTEGER NOT NULL,
 client_name TEXT NOT NULL,
 client_id TEXT NOT NULL,
 redirect_uri TEXT NOT NULL,
 requested_propose INTEGER NOT NULL CHECK(requested_propose IN (0,1)),
 decision INTEGER NOT NULL DEFAULT 0 CHECK(decision IN (0,1,2)),
 allowed_propose INTEGER NOT NULL DEFAULT 0 CHECK(allowed_propose IN (0,1))
);
CREATE INDEX device_authorization_expiry ON device_authorizations(expires);
-- No decryption key: retry remote deletion when an earlier relay call failed.
CREATE TABLE revoked_pairs (
 pair_id TEXT PRIMARY KEY NOT NULL,
 owner TEXT NOT NULL,
 pair_expiry INTEGER NOT NULL
);
CREATE INDEX revoked_pairs_owner ON revoked_pairs(owner);
CREATE TABLE auth_rate_limits (
 bucket TEXT PRIMARY KEY NOT NULL,
 requests INTEGER NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX auth_rate_expiry ON auth_rate_limits(expires);
