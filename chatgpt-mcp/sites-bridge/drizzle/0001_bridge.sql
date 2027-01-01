-- Separate Site D1; never stores a snapshot, operation or phone credential.
CREATE TABLE alfred_bridge (
  owner_hash TEXT PRIMARY KEY NOT NULL,
  generation TEXT NOT NULL,
  stage TEXT NOT NULL CHECK(stage IN ('pending','exchanging','active','refreshing')),
  expires_at INTEGER NOT NULL,
  state_hash TEXT,
  browser_hash TEXT,
  encrypted TEXT NOT NULL,
  lease_until INTEGER
);
