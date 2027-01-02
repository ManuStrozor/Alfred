/**
 * Schéma SQLite local-first (audit §5.4) : la base sur l'appareil est la
 * source de vérité, tout fonctionne hors ligne. Ce fichier ne contient
 * que du DDL et des interfaces — l'adaptateur expo-sqlite arrive avec le
 * branchement des écrans, le domaine n'en dépend pas.
 *
 * Conventions : montants en centimes entiers, dates civiles YYYY-MM-DD,
 * UUID texte, created_at/updated_at/version partout pour préparer une
 * éventuelle sync sans la subir dès le MVP.
 */

export const MIGRATION_V1 = `
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  institution TEXT,
  iban_masked TEXT,
  opening_balance_cents INTEGER NOT NULL,
  opening_date TEXT NOT NULL,
  color TEXT,
  icon TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS savings_rules (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  rate_bps INTEGER NOT NULL,
  effective_from TEXT NOT NULL,
  ceiling_cents INTEGER,
  interest_mode TEXT NOT NULL,
  capitalization TEXT NOT NULL,
  overflow_account_id TEXT REFERENCES accounts(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS pockets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  icon TEXT,
  parent_id TEXT REFERENCES pockets(id),
  target_cents INTEGER,
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS pocket_allocations (
  id TEXT PRIMARY KEY,
  pocket_id TEXT NOT NULL REFERENCES pockets(id),
  date TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  date TEXT NOT NULL,
  value_date TEXT,
  amount_cents INTEGER NOT NULL,
  label TEXT NOT NULL,
  raw_label TEXT,
  counterparty TEXT,
  category_id TEXT,
  note TEXT,
  source TEXT NOT NULL,
  external_id TEXT,
  status TEXT NOT NULL DEFAULT 'booked',
  forecast_occurrence_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
-- Déduplication bancaire : identifiant fournisseur d'abord (audit §3.9).
CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_external
  ON transactions(account_id, external_id) WHERE external_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_tx_account_date ON transactions(account_id, date);

CREATE TABLE IF NOT EXISTS pocket_assignments (
  transaction_id TEXT NOT NULL REFERENCES transactions(id),
  pocket_id TEXT NOT NULL REFERENCES pockets(id),
  amount_cents INTEGER NOT NULL,
  PRIMARY KEY (transaction_id, pocket_id)
);

CREATE TABLE IF NOT EXISTS transfers (
  id TEXT PRIMARY KEY,
  from_account_id TEXT NOT NULL REFERENCES accounts(id),
  to_account_id TEXT NOT NULL REFERENCES accounts(id),
  date TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  label TEXT NOT NULL,
  forecast_occurrence_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS recurring_forecasts (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  kind TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  account_id TEXT REFERENCES accounts(id),
  from_account_id TEXT REFERENCES accounts(id),
  to_account_id TEXT REFERENCES accounts(id),
  category_id TEXT,
  pocket_id TEXT REFERENCES pockets(id),
  interval_months INTEGER NOT NULL DEFAULT 1,
  day_of_month INTEGER,
  start_date TEXT NOT NULL,
  end_date TEXT,
  active_months TEXT,
  annual_indexation_bps INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

-- Connexion bancaire (phase 2) : l'appli ne connaît que cette abstraction,
-- le fournisseur d'agrégation vit côté mini-backend (audit §5.5, §6.4).
CREATE TABLE IF NOT EXISTS bank_connections (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  institution TEXT NOT NULL,
  status TEXT NOT NULL,
  consent_expires_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS bank_account_links (
  connection_id TEXT NOT NULL REFERENCES bank_connections(id),
  external_account_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  iban_masked TEXT,
  PRIMARY KEY (connection_id, external_account_id)
);
`;

/**
 * V2 (jalon 4) : pochettes-sous-comptes façon pockets, généralisées à
 * toute banque (compte de rattachement, alimentation automatique à la
 * paie, motifs de prélèvements rattachés), allocations de paie
 * idempotentes, et paie confirmée (déclarée ou détection confirmée —
 * jamais de bascule silencieuse ni de jour de paie par défaut).
 */
export const MIGRATION_V2 = `
ALTER TABLE pockets ADD COLUMN account_id TEXT REFERENCES accounts(id);
ALTER TABLE pockets ADD COLUMN payday_funding_cents INTEGER;
ALTER TABLE pockets ADD COLUMN merchant_patterns TEXT;
ALTER TABLE pocket_allocations ADD COLUMN source TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE pocket_allocations ADD COLUMN funds_month TEXT;
ALTER TABLE transactions ADD COLUMN pay_confirmed INTEGER NOT NULL DEFAULT 0;
`;

/** V3 (refonte UI fidèle) : préférences d'interface locales (thème,
 * masquage des montants, splash, aperçu transactions, objectif/jour…). */
export const MIGRATION_V3 = `
CREATE TABLE IF NOT EXISTS app_preferences (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

export const MIGRATIONS: { version: number; sql: string }[] = [
  { version: 1, sql: MIGRATION_V1 },
  { version: 2, sql: MIGRATION_V2 },
  { version: 3, sql: MIGRATION_V3 },
  { version: 4, sql: 'ALTER TABLE pockets ADD COLUMN budget_frequency TEXT;' },
  { version: 5, sql: `
ALTER TABLE pockets ADD COLUMN budget_cents INTEGER CHECK (budget_cents >= 0);
-- J3b displayed the configured budget as gross allocations, not the unspent amount.
UPDATE pockets SET budget_cents=MAX(0,COALESCE((SELECT SUM(a.amount_cents) FROM pocket_allocations a WHERE a.pocket_id=pockets.id),0))
 WHERE budget_frequency IS NOT NULL;
CREATE TABLE envelope_periods (
  account_id TEXT NOT NULL REFERENCES accounts(id), month TEXT NOT NULL, day TEXT NOT NULL,
  snapshot TEXT NOT NULL, PRIMARY KEY(account_id,month), UNIQUE(account_id,day)
);` },
  {version:6,sql:`CREATE TABLE salary_setup(singleton INTEGER PRIMARY KEY CHECK(singleton=1), account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, monthly_cents INTEGER NOT NULL CHECK(monthly_cents>=0));`},
  {version:7,sql:`
ALTER TABLE pockets ADD COLUMN calendar_rule TEXT;
ALTER TABLE pockets ADD COLUMN calendar_since TEXT;
CREATE TABLE calendar_openings (
 pocket_id TEXT NOT NULL REFERENCES pockets(id) ON DELETE CASCADE,
 day TEXT NOT NULL, target INTEGER NOT NULL, raw_funding INTEGER NOT NULL,
 PRIMARY KEY (pocket_id,day)
);`},
  {version:8,sql:`ALTER TABLE calendar_openings ADD COLUMN annual_legacy_cents INTEGER;`},
  {version:9,sql:`CREATE INDEX IF NOT EXISTS transfers_from_date ON transfers(from_account_id,date);
    CREATE INDEX IF NOT EXISTS transfers_to_date ON transfers(to_account_id,date);`},
  {version:10,sql:'ALTER TABLE accounts ADD COLUMN excluded_from_budget INTEGER NOT NULL DEFAULT 0;'},
  {version:11,sql:'ALTER TABLE recurring_forecasts ADD COLUMN budget_rule TEXT;'},
  {version:12,sql:`ALTER TABLE pocket_assignments ADD COLUMN goal_transfer INTEGER NOT NULL DEFAULT 0;
UPDATE pockets SET payday_funding_cents=0 WHERE budget_frequency='goal';`},
  {version:13,sql:'ALTER TABLE pockets ADD COLUMN commitment_json TEXT;'},
  {version:14,sql:'ALTER TABLE pocket_assignments ADD COLUMN retroactive_due TEXT;'},
];
