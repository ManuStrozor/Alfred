CREATE TABLE alfred_snapshots (
  owner_id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  generated_at_ms INTEGER NOT NULL,
  stored_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  budget_day TEXT NOT NULL
);
