-- Tag manager scripts and cookie consent log
CREATE TABLE IF NOT EXISTS site_script (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text NOT NULL,
  position text NOT NULL DEFAULT 'head' CHECK (position IN ('head','body_start','body_end')),
  cookie_category text NOT NULL DEFAULT 'analytics' CHECK (cookie_category IN ('necessary','functional','analytics','marketing')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cookie_consent_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  preferences jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Only the server (direct DB connection) may read or write; block the public Supabase API
ALTER TABLE site_script ENABLE ROW LEVEL SECURITY;
ALTER TABLE cookie_consent_log ENABLE ROW LEVEL SECURITY;
