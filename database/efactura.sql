-- e-Factura ANAF: județ client, mediu de trimitere și facturi primite. Se poate rula de mai multe ori.

-- județul este obligatoriu în XML pentru clienții din România
ALTER TABLE account ADD COLUMN IF NOT EXISTS billing_county text;

-- mediul ANAF (test / prod) în care a fost trimisă factura
ALTER TABLE invoice ADD COLUMN IF NOT EXISTS anaf_env text;

CREATE TABLE IF NOT EXISTS efactura_received (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  env text NOT NULL CHECK (env IN ('test','prod')),
  message_ids text[] NOT NULL DEFAULT '{}', -- id-urile mesajelor ANAF; gol dacă XML-ul a fost încărcat manual
  type_code text NOT NULL,
  supplier_cif text NOT NULL,
  supplier_name text NOT NULL,
  invoice_number text NOT NULL,
  issue_date date NOT NULL,
  due_date date,
  currency text NOT NULL,
  total_net numeric(14,2) NOT NULL,
  total_tax numeric(14,2) NOT NULL,
  total_gross numeric(14,2) NOT NULL,
  xml text NOT NULL,
  zip bytea, -- arhiva originală, cu semnătura Ministerului Finanțelor
  goods_receipt_id uuid REFERENCES goods_receipt(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (env, supplier_cif, invoice_number, issue_date, type_code)
);
CREATE INDEX IF NOT EXISTS efactura_received_date_idx ON efactura_received (env, issue_date DESC);
ALTER TABLE efactura_received ENABLE ROW LEVEL SECURITY;
