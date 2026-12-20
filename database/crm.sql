-- CRM de vânzări. Se poate rula de mai multe ori.

-- agentul responsabil de fiecare client
CREATE TABLE IF NOT EXISTS crm_client (
  partner_id uuid PRIMARY KEY REFERENCES partner(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES partner(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('CALL','VISIT','EMAIL','NOTE')),
  notes text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_task (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES partner(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL,
  title text NOT NULL,
  due_at timestamptz NOT NULL,
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_opportunity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES partner(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL,
  title text NOT NULL,
  value numeric(14,2) NOT NULL DEFAULT 0 CHECK (value >= 0),
  stage text NOT NULL DEFAULT 'NEW' CHECK (stage IN ('NEW','CONTACTED','OFFER','NEGOTIATION','WON','LOST')),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_target (
  month date NOT NULL,
  agent_id uuid NOT NULL,
  calls integer NOT NULL DEFAULT 0 CHECK (calls >= 0),
  offers integer NOT NULL DEFAULT 0 CHECK (offers >= 0),
  sales_value numeric(14,2) NOT NULL DEFAULT 0 CHECK (sales_value >= 0),
  PRIMARY KEY (month, agent_id)
);

CREATE TABLE IF NOT EXISTS crm_offer_approval (
  offer_id uuid PRIMARY KEY REFERENCES offer(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  requested_by uuid NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid,
  decided_at timestamptz
);

CREATE INDEX IF NOT EXISTS crm_activity_partner_idx ON crm_activity (partner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crm_activity_agent_idx ON crm_activity (agent_id, created_at);
CREATE INDEX IF NOT EXISTS crm_task_open_idx ON crm_task (agent_id, due_at) WHERE done_at IS NULL;
CREATE INDEX IF NOT EXISTS crm_opportunity_agent_idx ON crm_opportunity (agent_id, stage);

-- acces doar de pe server; blochează API-ul public Supabase
ALTER TABLE crm_client ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_task ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_opportunity ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_target ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_offer_approval ENABLE ROW LEVEL SECURITY;

-- Firme noi (lead-uri) din datele deschise ONRC, importate cu scripts/import-onrc.mjs
CREATE TABLE IF NOT EXISTS crm_lead (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reg_code text NOT NULL UNIQUE,
  cui text,
  name text NOT NULL,
  registered_on date,
  county text,
  locality text,
  address text,
  caen text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','CONTACTED','INTERESTED','REJECTED','CLIENT')),
  agent_id uuid,
  phone text,
  notes text,
  partner_id uuid REFERENCES partner(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_lead_list_idx ON crm_lead (agent_id, status, registered_on DESC);
ALTER TABLE crm_lead ENABLE ROW LEVEL SECURITY;
