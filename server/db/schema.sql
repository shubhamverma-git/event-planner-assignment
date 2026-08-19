PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  authorized INTEGER NOT NULL DEFAULT 0,
  basis TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('EVENT_PLANNER', 'VENUE', 'OTHER')),
  business_name TEXT NOT NULL,
  normalized_business_name TEXT NOT NULL,
  website TEXT,
  normalized_domain TEXT,
  phone TEXT,
  normalized_phone TEXT,
  email TEXT,
  description TEXT,
  city TEXT,
  state TEXT,
  country TEXT NOT NULL DEFAULT 'US',
  venue_type TEXT,
  capacity INTEGER,
  services TEXT,
  source TEXT,
  source_url TEXT,
  content_hash TEXT,
  quality_score INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MERGED', 'REMOVED')),
  merged_into_id TEXT,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  last_changed_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_org_type ON organizations(type);
CREATE INDEX IF NOT EXISTS idx_org_status ON organizations(status);
CREATE INDEX IF NOT EXISTS idx_org_domain ON organizations(normalized_domain);
CREATE INDEX IF NOT EXISTS idx_org_phone ON organizations(normalized_phone);
CREATE INDEX IF NOT EXISTS idx_org_name ON organizations(normalized_business_name);
CREATE INDEX IF NOT EXISTS idx_org_city ON organizations(city);
CREATE INDEX IF NOT EXISTS idx_org_quality ON organizations(quality_score);
CREATE INDEX IF NOT EXISTS idx_org_updated ON organizations(updated_at);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  full_name TEXT,
  role TEXT,
  email TEXT,
  phone TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  address_line TEXT,
  city TEXT,
  state TEXT,
  country TEXT,
  postal_code TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organization_contacts (
  organization_id TEXT NOT NULL,
  contact_id TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (organization_id, contact_id),
  FOREIGN KEY (organization_id) REFERENCES organizations(id),
  FOREIGN KEY (contact_id) REFERENCES contacts(id)
);

CREATE TABLE IF NOT EXISTS organization_locations (
  organization_id TEXT NOT NULL,
  location_id TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (organization_id, location_id),
  FOREIGN KEY (organization_id) REFERENCES organizations(id),
  FOREIGN KEY (location_id) REFERENCES locations(id)
);

CREATE TABLE IF NOT EXISTS source_records (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  external_id TEXT,
  organization_id TEXT,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  FOREIGN KEY (source_id) REFERENCES sources(id),
  FOREIGN KEY (organization_id) REFERENCES organizations(id)
);

CREATE TABLE IF NOT EXISTS crawl_runs (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  job_kind TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  records_discovered INTEGER DEFAULT 0,
  records_created INTEGER DEFAULT 0,
  records_updated INTEGER DEFAULT 0,
  records_unchanged INTEGER DEFAULT 0,
  records_removed INTEGER DEFAULT 0,
  duplicates_found INTEGER DEFAULT 0,
  invalid_count INTEGER DEFAULT 0,
  error_count INTEGER DEFAULT 0,
  last_error TEXT,
  attempt INTEGER DEFAULT 1,
  FOREIGN KEY (source_id) REFERENCES sources(id)
);

CREATE TABLE IF NOT EXISTS change_history (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  run_id TEXT,
  change_type TEXT NOT NULL,
  field TEXT,
  old_value TEXT,
  new_value TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (organization_id) REFERENCES organizations(id)
);

CREATE TABLE IF NOT EXISTS dedup_candidates (
  id TEXT PRIMARY KEY,
  org_a_id TEXT NOT NULL,
  org_b_id TEXT NOT NULL,
  confidence REAL NOT NULL,
  reasons_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'merged', 'separate', 'later')),
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  FOREIGN KEY (org_a_id) REFERENCES organizations(id),
  FOREIGN KEY (org_b_id) REFERENCES organizations(id)
);

CREATE TABLE IF NOT EXISTS crm_sync_records (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  crm_id TEXT,
  crm_provider TEXT NOT NULL DEFAULT 'mock',
  sync_status TEXT NOT NULL,
  last_sync_at TEXT,
  error TEXT,
  FOREIGN KEY (organization_id) REFERENCES organizations(id)
);

CREATE TABLE IF NOT EXISTS job_schedule (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cadence TEXT NOT NULL,
  next_run_at TEXT,
  last_run_id TEXT,
  enabled INTEGER NOT NULL DEFAULT 1
);
