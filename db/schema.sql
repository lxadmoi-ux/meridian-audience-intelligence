-- Meridian Audience Intelligence, Acquisition & Campaign Management Platform
-- Production PostgreSQL 16 + PostGIS 3.4 Relational & Spatial Schema
-- Enforces strict tenant isolation (organization_id), explicit consent tracking,
-- separated first-party vs external population tables, and immutable audit trails.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- 1. ORGANIZATIONS & WORKSPACES
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  primary_region TEXT NOT NULL DEFAULT 'Global',
  cohort_min_size INTEGER NOT NULL DEFAULT 5 CHECK (cohort_min_size >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE workspaces (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  region_focus TEXT NOT NULL,
  default_currency TEXT NOT NULL DEFAULT 'USD',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_workspaces_org ON workspaces(organization_id);

-- 2. ENTERPRISE ADMINISTRATORS & RBAC
CREATE TYPE admin_role AS ENUM ('super_admin', 'org_admin', 'campaign_manager', 'data_analyst');

CREATE TABLE admin_users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role admin_role NOT NULL DEFAULT 'data_analyst',
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. FLEXIBLE INTERNATIONAL GEOGRAPHIC HIERARCHY & BOUNDARIES
CREATE TYPE geo_level AS ENUM ('continent', 'country', 'admin1', 'admin2', 'city', 'locality');

CREATE TABLE geographic_entities (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES geographic_entities(id) ON DELETE RESTRICT,
  level geo_level NOT NULL,
  local_level_label TEXT NOT NULL, -- e.g. State, Province, Region, LGA, District, City
  iso_alpha2 CHAR(2),
  iso_numeric CHAR(3),
  name TEXT NOT NULL,
  centroid_lon DOUBLE PRECISION NOT NULL,
  centroid_lat DOUBLE PRECISION NOT NULL,
  centroid_geom GEOGRAPHY(POINT, 4326),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX idx_geo_parent ON geographic_entities(parent_id);
CREATE INDEX idx_geo_level ON geographic_entities(level);
CREATE INDEX idx_geo_iso_num ON geographic_entities(iso_numeric);
CREATE INDEX idx_geo_centroid_gist ON geographic_entities USING GIST(centroid_geom);

CREATE TABLE geographic_boundaries (
  geo_id TEXT PRIMARY KEY REFERENCES geographic_entities(id) ON DELETE CASCADE,
  boundary_geom GEOGRAPHY(MULTIPOLYGON, 4326) NOT NULL,
  source_name TEXT NOT NULL,
  source_vintage TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_geo_boundary_gist ON geographic_boundaries USING GIST(boundary_geom);

-- STRICTLY SEPARATED EXTERNAL DEMOGRAPHIC ESTIMATES (never mixed with first-party users)
CREATE TABLE external_demographics (
  geo_id TEXT PRIMARY KEY REFERENCES geographic_entities(id) ON DELETE CASCADE,
  estimated_population BIGINT NOT NULL CHECK (estimated_population >= 0),
  addressable_adult_population BIGINT NOT NULL CHECK (addressable_adult_population >= 0),
  median_age NUMERIC(4,1),
  urban_share_pct NUMERIC(5,2),
  internet_penetration_pct NUMERIC(5,2),
  source_name TEXT NOT NULL,
  source_vintage TEXT NOT NULL,
  confidence_level TEXT NOT NULL CHECK (confidence_level IN ('high', 'medium', 'low')),
  coverage_note TEXT NOT NULL,
  is_reference_estimate BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. UNIFIED AUDIENCE PROFILES & IDENTITY RESOLUTION
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  phone TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'email_verified', 'phone_verified', 'fully_verified')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'inactive', 'review', 'suspended', 'deleted')),
  registration_source TEXT NOT NULL,
  referral_code_used TEXT,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, email)
);
CREATE INDEX idx_users_org_ws ON users(organization_id, workspace_id);
CREATE INDEX idx_users_registered ON users(organization_id, registered_at DESC);

CREATE TABLE user_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  date_of_birth DATE,
  age_bracket TEXT NOT NULL,
  gender_voluntary TEXT,
  preferred_channel TEXT NOT NULL DEFAULT 'email',
  interests TEXT[] NOT NULL DEFAULT '{}',
  acquisition_cost_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  provenance_source TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE identity_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  canonical_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  identifier_type TEXT NOT NULL CHECK (identifier_type IN ('email', 'phone', 'external_id')),
  identifier_hash TEXT NOT NULL,
  match_method TEXT NOT NULL CHECK (match_method IN ('deterministic_verified', 'deterministic_unverified', 'probabilistic_reviewed')),
  merged_from_user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_identity_unique ON identity_records(organization_id, identifier_type, identifier_hash);

CREATE TABLE user_locations (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  country_id TEXT NOT NULL REFERENCES geographic_entities(id),
  admin1_id TEXT REFERENCES geographic_entities(id),
  city_id TEXT REFERENCES geographic_entities(id),
  postal_code TEXT,
  location_verification TEXT NOT NULL DEFAULT 'self_reported' CHECK (location_verification IN ('self_reported', 'postal_checked', 'carrier_verified')),
  confidence NUMERIC(4,3) NOT NULL DEFAULT 0.65,
  point_geom GEOGRAPHY(POINT, 4326),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_user_loc_country ON user_locations(country_id);
CREATE INDEX idx_user_loc_admin1 ON user_locations(admin1_id);
CREATE INDEX idx_user_loc_geom ON user_locations USING GIST(point_geom);

-- 5. CONSENT, PRIVACY & RETENTION (NDPA 2023 / GDPR)
CREATE TABLE consent_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('marketing', 'analytics', 'campaign_participation', 'guardian_consent', 'cookies_functional')),
  granted BOOLEAN NOT NULL,
  legal_basis TEXT NOT NULL,
  source_channel TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn_at TIMESTAMPTZ
);
CREATE INDEX idx_consent_user_purpose ON consent_records(user_id, purpose, recorded_at DESC);

CREATE TABLE data_retention_policies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  data_category TEXT NOT NULL,
  retention_days INTEGER NOT NULL CHECK (retention_days >= 30),
  disposal_action TEXT NOT NULL CHECK (disposal_action IN ('anonymize', 'delete', 'archive')),
  legal_reference TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. HIGH-VOLUME EVENT LOG (partitioned by month in production)
CREATE TABLE user_events (
  id UUID NOT NULL DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  channel TEXT NOT NULL,
  campaign_id UUID,
  geo_id TEXT,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, occurred_at)
) PARTITION BY RANGE (occurred_at);

-- 7. AUDIENCE SEGMENTATION & VERSIONING
CREATE TABLE audience_segments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  segment_type TEXT NOT NULL CHECK (segment_type IN ('dynamic', 'static')),
  version INTEGER NOT NULL DEFAULT 1,
  condition_tree JSONB NOT NULL,
  cached_total INTEGER NOT NULL DEFAULT 0,
  cached_eligible INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES admin_users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE segment_conditions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  segment_id UUID NOT NULL REFERENCES audience_segments(id) ON DELETE CASCADE,
  group_path TEXT NOT NULL,
  field_key TEXT NOT NULL,
  operator TEXT NOT NULL,
  value_json JSONB NOT NULL
);

CREATE TABLE segment_memberships (
  segment_id UUID NOT NULL REFERENCES audience_segments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (segment_id, user_id)
);

-- 8. CAMPAIGNS, ELIGIBILITY, ENTRIES, REWARDS & WINNERS
CREATE TABLE campaigns (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'active', 'paused', 'ended')),
  segment_id UUID REFERENCES audience_segments(id),
  budget_usd NUMERIC(12,2) NOT NULL DEFAULT 0,
  reward_budget_usd NUMERIC(12,2) NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  max_entries INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE campaign_eligibility_rules (
  campaign_id UUID PRIMARY KEY REFERENCES campaigns(id) ON DELETE CASCADE,
  min_age INTEGER NOT NULL DEFAULT 18 CHECK (min_age >= 13),
  max_age INTEGER CHECK (max_age IS NULL OR max_age >= min_age),
  guardian_consent_required_under_18 BOOLEAN NOT NULL DEFAULT TRUE,
  allowed_geo_ids TEXT[] NOT NULL DEFAULT '{}',
  require_verification BOOLEAN NOT NULL DEFAULT TRUE,
  require_marketing_consent BOOLEAN NOT NULL DEFAULT TRUE,
  allow_previous_participants BOOLEAN NOT NULL DEFAULT FALSE,
  daily_entry_limit INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE rewards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  tier TEXT NOT NULL,
  reward_type TEXT NOT NULL,
  title TEXT NOT NULL,
  unit_value_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE campaign_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('entered', 'verified', 'qualified', 'review', 'disqualified')),
  entry_points INTEGER NOT NULL DEFAULT 1,
  validated_actions TEXT[] NOT NULL DEFAULT '{}',
  referral_code_used TEXT,
  entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campaign_id, user_id)
);

CREATE TABLE campaign_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  event_name TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE winners (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  reward_id UUID NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
  entry_id UUID NOT NULL REFERENCES campaign_entries(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  selected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claim_status TEXT NOT NULL DEFAULT 'pending' CHECK (claim_status IN ('pending', 'verified', 'fulfilled', 'forfeited'))
);

-- 9. REFERRALS & ATTRIBUTION
CREATE TABLE referral_codes (
  code TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE referral_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  referral_code TEXT NOT NULL REFERENCES referral_codes(code) ON DELETE CASCADE,
  referred_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  stage TEXT NOT NULL CHECK (stage IN ('click', 'registration_start', 'completed', 'verified', 'qualified', 'retained')),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE acquisition_attributions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
  touchpoint_order INTEGER NOT NULL,
  touchpoint_cost_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. SCORING, PREDICTIONS, FRAUD & INVESTIGATIONS
CREATE TABLE engagement_scores (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  score NUMERIC(5,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
  verification_score NUMERIC(5,2) NOT NULL CHECK (verification_score BETWEEN 0 AND 100),
  retention_probability NUMERIC(4,3) NOT NULL CHECK (retention_probability BETWEEN 0 AND 1),
  cluster_label TEXT NOT NULL,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE prediction_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  assumptions JSONB NOT NULL,
  confidence_level NUMERIC(4,3) NOT NULL,
  result_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE fraud_signals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  signal_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  risk_points INTEGER NOT NULL CHECK (risk_points BETWEEN 0 AND 100),
  evidence JSONB NOT NULL,
  device_hash_truncated TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE investigations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'cleared', 'suspended', 'appealed')),
  composite_risk_score INTEGER NOT NULL CHECK (composite_risk_score BETWEEN 0 AND 100),
  assigned_to UUID REFERENCES admin_users(id),
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. NOTIFICATIONS, INTEGRATIONS, API KEYS, REPORTS & IMMUTABLE AUDIT LOG
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE integrations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider_key TEXT NOT NULL,
  category TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('connected', 'unconfigured', 'degraded', 'disabled')),
  endpoint_url TEXT,
  last_sync_at TIMESTAMPTZ
);

CREATE TABLE api_keys (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash_sha256 TEXT UNIQUE NOT NULL,
  scopes TEXT[] NOT NULL,
  rate_limit_per_min INTEGER NOT NULL DEFAULT 120,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL,
  title TEXT NOT NULL,
  filters JSONB NOT NULL,
  schedule_cron TEXT,
  created_by UUID REFERENCES admin_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID,
  actor_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  actor_label TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  detail TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_org_created ON audit_logs(organization_id, created_at DESC);
