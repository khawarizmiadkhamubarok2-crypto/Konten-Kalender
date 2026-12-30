-- Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'content_planner',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS users_email_idx ON users(email);

-- Workspaces
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  created_by_id TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS workspaces_slug_idx ON workspaces(slug);

-- Workspace Members
CREATE TABLE IF NOT EXISTS workspace_members (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(workspace_id, user_id)
);

-- Brands
CREATE TABLE IF NOT EXISTS brands (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  tone_of_voice TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS brands_workspace_idx ON brands(workspace_id);

-- Products
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  brand_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  variant TEXT,
  description TEXT,
  target_audience TEXT,
  positioning TEXT,
  contents TEXT,
  reasoning TEXT,
  allowed_claims TEXT,
  banned_claims TEXT,
  usage_instructions TEXT,
  price REAL,
  active_promo TEXT,
  package_image TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS products_brand_idx ON products(brand_id);
CREATE INDEX IF NOT EXISTS products_workspace_idx ON products(workspace_id);

-- Content Styles
CREATE TABLE IF NOT EXISTS content_styles (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS content_styles_workspace_idx ON content_styles(workspace_id);

-- TikTok Accounts
CREATE TABLE IF NOT EXISTS tiktok_accounts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  handle TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS tiktok_accounts_workspace_idx ON tiktok_accounts(workspace_id);

-- Content Messages
CREATE TABLE IF NOT EXISTS content_messages (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  product_id TEXT,
  message TEXT NOT NULL,
  issue TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS content_messages_workspace_idx ON content_messages(workspace_id);

-- Content CEPs
CREATE TABLE IF NOT EXISTS content_ceps (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  cep TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS content_ceps_message_idx ON content_ceps(message_id);

-- Content Plans
CREATE TABLE IF NOT EXISTS content_plans (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  date TIMESTAMP NOT NULL,
  funnel TEXT NOT NULL,
  style_id TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS content_plans_workspace_idx ON content_plans(workspace_id);
CREATE INDEX IF NOT EXISTS content_plans_date_idx ON content_plans(date);

-- Content Details
CREATE TABLE IF NOT EXISTS content_details (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  content_type TEXT NOT NULL,
  kind TEXT NOT NULL,
  message TEXT,
  cep TEXT,
  hook TEXT,
  body TEXT,
  cta TEXT,
  estimated_duration INTEGER,
  keyword TEXT,
  angle TEXT,
  status TEXT NOT NULL DEFAULT 'planned',
  production_notes TEXT,
  talent_notes TEXT,
  editor_notes TEXT,
  properties TEXT,
  footage TEXT,
  photo_count INTEGER DEFAULT 0,
  video_count INTEGER DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS content_details_plan_idx ON content_details(plan_id);
CREATE INDEX IF NOT EXISTS content_details_workspace_idx ON content_details(workspace_id);

-- Content Scenes
CREATE TABLE IF NOT EXISTS content_scenes (
  id TEXT PRIMARY KEY,
  detail_id TEXT NOT NULL,
  scene_number INTEGER NOT NULL,
  timestamp TEXT,
  visual TEXT,
  vo_or_dialog TEXT,
  text_overlay TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS content_scenes_detail_idx ON content_scenes(detail_id);

-- Research Results
CREATE TABLE IF NOT EXISTS research_results (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  keyword TEXT,
  source TEXT NOT NULL,
  url TEXT,
  account_name TEXT,
  title TEXT,
  hook TEXT,
  style TEXT,
  funnel TEXT,
  insight TEXT,
  views INTEGER,
  likes INTEGER,
  comments INTEGER,
  shares INTEGER,
  classification TEXT NOT NULL,
  verified INTEGER DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS research_results_workspace_idx ON research_results(workspace_id);

-- Content References
CREATE TABLE IF NOT EXISTS content_references (
  id TEXT PRIMARY KEY,
  detail_id TEXT NOT NULL,
  research_id TEXT,
  tiktok_url TEXT,
  keyword TEXT,
  insight TEXT,
  reason TEXT,
  verified INTEGER DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS content_references_detail_idx ON content_references(detail_id);

-- Generation Jobs
CREATE TABLE IF NOT EXISTS generation_jobs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  created_by_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  job_type TEXT NOT NULL,
  config TEXT NOT NULL,
  result TEXT,
  error TEXT,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS generation_jobs_workspace_idx ON generation_jobs(workspace_id);
CREATE INDEX IF NOT EXISTS generation_jobs_status_idx ON generation_jobs(status);

-- Generation Steps
CREATE TABLE IF NOT EXISTS generation_steps (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  step_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  result TEXT,
  error TEXT,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS generation_steps_job_idx ON generation_steps(job_id);

-- Script Versions
CREATE TABLE IF NOT EXISTS script_versions (
  id TEXT PRIMARY KEY,
  detail_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  hook TEXT,
  body TEXT,
  cta TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS script_versions_detail_idx ON script_versions(detail_id);

-- AI Settings
CREATE TABLE IF NOT EXISTS ai_settings (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL DEFAULT 'openai',
  api_key TEXT NOT NULL,
  master_prompt TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Activity Logs
CREATE TABLE IF NOT EXISTS activity_logs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  details TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS activity_logs_workspace_idx ON activity_logs(workspace_id);
CREATE INDEX IF NOT EXISTS activity_logs_user_idx ON activity_logs(user_id);

-- Knowledge Documents
CREATE TABLE IF NOT EXISTS knowledge_documents (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  product_id TEXT,
  brand_id TEXT,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  content TEXT NOT NULL,
  file_name TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS knowledge_documents_workspace_idx ON knowledge_documents(workspace_id);
CREATE INDEX IF NOT EXISTS knowledge_documents_product_idx ON knowledge_documents(product_id);

-- Seed: Default Workspace & 5 Brands
INSERT OR IGNORE INTO workspaces (id, name, slug, created_by_id) VALUES ('default-ws', 'Default Workspace', 'default', 'system');

INSERT OR IGNORE INTO brands (id, workspace_id, name) VALUES 
  ('brand-vitameal', 'default-ws', 'Vitameal'),
  ('brand-youmilk', 'default-ws', 'You & Milk'),
  ('brand-eyebost', 'default-ws', 'Eyebost'),
  ('brand-eyebost-pro', 'default-ws', 'Eyebost Pro'),
  ('brand-vitummy', 'default-ws', 'Vitummy');
