-- Module licence and prepaid AI credit. The licence token (authz/modules.ts) is written only by the
-- CLI on the server, never by a console route. ai_credit_ledger holds top-ups (positive, from the CLI)
-- and the cost of every AI call (negative); the balance is their sum. Rolling back: the previous
-- release ignores both tables (every module runs and AI calls are not counted).
CREATE TABLE licenses (
  tenant_id text PRIMARY KEY,
  token text NOT NULL,
  installed_by text,
  installed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE ai_credit_ledger (
  id text PRIMARY KEY,
  tenant_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('topup', 'usage', 'adjust')),
  amount_usd numeric(14, 6) NOT NULL,
  feature text,
  provider text,
  model text,
  input_tokens bigint NOT NULL DEFAULT 0,
  output_tokens bigint NOT NULL DEFAULT 0,
  images integer NOT NULL DEFAULT 0,
  searches integer NOT NULL DEFAULT 0,
  actor text,
  note text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ai_credit_ledger_tenant_time ON ai_credit_ledger (tenant_id, created_at DESC);

-- Whether AI calls stop at a zero balance (turned on by the first top-up, off only from the CLI).
CREATE TABLE ai_credit_settings (
  tenant_id text PRIMARY KEY,
  enforced boolean NOT NULL DEFAULT false,
  warn_below_usd numeric(14, 6) NOT NULL DEFAULT 5,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
