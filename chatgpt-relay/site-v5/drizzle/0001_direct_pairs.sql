CREATE TABLE alfred_direct_pairs (
  owner_id TEXT PRIMARY KEY NOT NULL,
  pair_id TEXT UNIQUE NOT NULL,
  aead_key TEXT NOT NULL,
  claim_expiry_ms INTEGER NOT NULL,
  pair_expiry_ms INTEGER NOT NULL,
  watermark_ms INTEGER NOT NULL DEFAULT 0
);
