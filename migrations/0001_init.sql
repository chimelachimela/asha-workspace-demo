CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT 'Product Operations',
  currency TEXT NOT NULL DEFAULT 'USD',
  stack TEXT NOT NULL DEFAULT 'nextjs',
  ingest_key TEXT NOT NULL UNIQUE,
  webhook_secret TEXT NOT NULL,
  logo_data_url TEXT,
  logo_auto_invert_dark INTEGER NOT NULL DEFAULT 1,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  state_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS org_memberships (
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'founder',
  department TEXT NOT NULL DEFAULT 'Executive',
  secondary_departments_json TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE IF NOT EXISTS org_connectors (
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  connector_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_connected',
  public_config_json TEXT NOT NULL DEFAULT '{}',
  secret_encrypted TEXT,
  secret_hint TEXT,
  last_synced_at TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (org_id, connector_id)
);

CREATE TABLE IF NOT EXISTS ingest_events (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ok',
  summary TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  received_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orgs_owner ON organizations(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_orgs_ingest_key ON organizations(ingest_key);
CREATE INDEX IF NOT EXISTS idx_memberships_user ON org_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_ingest_org_time ON ingest_events(org_id, received_at DESC);
