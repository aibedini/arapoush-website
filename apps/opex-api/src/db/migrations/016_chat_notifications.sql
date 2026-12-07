-- Helpdesk notifications to Telegram and Bale (alongside the console and email). Each operator keeps
-- their chat ids in principals.prefs (telegramChatId, baleChatId); a super admin stores one bot
-- token per messenger here, encrypted like ticket data. Messages wait in chat_outbox and a worker
-- sends them with retries, as email_outbox does. Rolling back: the previous release ignores both
-- tables and the extra prefs keys.
CREATE TABLE notify_bots (
  tenant_id text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('telegram', 'bale')),
  token_enc text NOT NULL,
  key_id text NOT NULL,
  bot_name text,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (tenant_id, channel)
);

CREATE TABLE chat_outbox (
  id text PRIMARY KEY,
  tenant_id text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('telegram', 'bale')),
  ticket_id text REFERENCES tickets(id) ON DELETE CASCADE,
  -- {chatId, text}: encrypted, the row id bound as associated data.
  message_enc text NOT NULL,
  key_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'dead')),
  attempt integer NOT NULL DEFAULT 0,
  last_error text,
  next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX chat_outbox_due ON chat_outbox (status, next_attempt_at);

-- The contact page's departments become helpdesk teams, so a request reaches every member of the
-- department it names (members are added in the console: Helpdesk → Teams).
INSERT INTO teams (id, tenant_id, key, name)
SELECT 'team_' || k.key || '_' || substr(md5(random()::text), 1, 10), t.tenant_id, k.key, k.name
  FROM (SELECT DISTINCT tenant_id FROM teams) t
  CROSS JOIN (VALUES ('design', 'طراحی و گرافیک'), ('lab', 'آزمایشگاه'), ('qc', 'کنترل کیفیت')) AS k(key, name)
ON CONFLICT (tenant_id, key) DO NOTHING;
