CREATE TABLE IF NOT EXISTS contacts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  number VARCHAR(20) NOT NULL UNIQUE,
  info VARCHAR(150)
);

CREATE TABLE IF NOT EXISTS message_templates (
  id SERIAL PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  template VARCHAR(300) NOT NULL
);

CREATE TABLE IF NOT EXISTS schedule_configs (
  id SERIAL PRIMARY KEY,
  contact_id INT REFERENCES contacts(id) ON DELETE CASCADE,
  instance_key VARCHAR(100) NOT NULL,
  interval_days INT NOT NULL CHECK(interval_days >= 1),
  start_date VARCHAR(10) NOT NULL,
  next_send_date VARCHAR(10) NOT NULL,
  template_id INT REFERENCES message_templates(id) ON DELETE RESTRICT,
  status VARCHAR(10) NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused')),
  last_sent_at VARCHAR(20)
);

CREATE TABLE IF NOT EXISTS auto_reply_rules (
  id SERIAL PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  instance_key VARCHAR(100) NOT NULL,
  trigger_type VARCHAR(10) NOT NULL CHECK(trigger_type IN ('keyword','regex')),
  trigger_text VARCHAR(255) NOT NULL,
  template_id INT REFERENCES message_templates(id),
  status VARCHAR(10) NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused')),
  created_at VARCHAR(20) NOT NULL
);

CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  contact_id INT NOT NULL UNIQUE REFERENCES contacts(id) ON DELETE CASCADE,
  email VARCHAR(255),
  domicilio VARCHAR(255),
  localidad VARCHAR(100),
  provincia VARCHAR(100),
  cuit VARCHAR(13),
  razon_social VARCHAR(200),
  notas TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_methods (
  id SERIAL PRIMARY KEY,
  client_id INT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  type VARCHAR(30) NOT NULL CHECK(type IN ('cbu_debit','credit_card_subscription','whatsapp_link')),
  provider VARCHAR(20) NOT NULL CHECK(provider IN ('pagos360','mercadopago')),
  provider_token TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','cancelled')),
  meta JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS debit_batches (
  id SERIAL PRIMARY KEY,
  provider VARCHAR(20) NOT NULL,
  execution_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'generated' CHECK(status IN ('generated','submitted','partial','completed','failed')),
  total_amount NUMERIC(12,2) DEFAULT 0,
  total_items INT DEFAULT 0,
  success_count INT DEFAULT 0,
  failure_count INT DEFAULT 0,
  provider_batch_id VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id SERIAL PRIMARY KEY,
  payment_method_id INT REFERENCES payment_methods(id) ON DELETE SET NULL,
  client_id INT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  external_id VARCHAR(255),
  provider VARCHAR(20) NOT NULL,
  type VARCHAR(20) NOT NULL CHECK(type IN ('debit','link','subscription')),
  amount NUMERIC(12,2) NOT NULL,
  currency VARCHAR(3) NOT NULL DEFAULT 'ARS',
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','refunded','cancelled')),
  idempotency_key VARCHAR(255) UNIQUE,
  batch_id INT REFERENCES debit_batches(id) ON DELETE SET NULL,
  raw_webhook_payload JSONB,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS scheduled_jobs (
  id SERIAL PRIMARY KEY,
  job_name VARCHAR(100) NOT NULL UNIQUE,
  job_type VARCHAR(50) NOT NULL CHECK(job_type IN ('message_cron','debit_batch','payment_link')),
  cron_expression VARCHAR(50),
  next_run_at TIMESTAMPTZ,
  last_run_at TIMESTAMPTZ,
  status VARCHAR(20) DEFAULT 'active' CHECK(status IN ('active','paused','completed','failed')),
  payload JSONB DEFAULT '{}',
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contacts_number ON contacts(number);
CREATE INDEX IF NOT EXISTS idx_payment_methods_client_id_type ON payment_methods(client_id, type);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_external_id ON payment_transactions(external_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_client_id_status ON payment_transactions(client_id, status);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_batch_id ON payment_transactions(batch_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_jobs_job_name_status ON scheduled_jobs(job_name, status);
CREATE INDEX IF NOT EXISTS idx_schedule_configs_contact_id ON schedule_configs(contact_id);
CREATE INDEX IF NOT EXISTS idx_auto_reply_rules_instance_status ON auto_reply_rules(instance_key, status);
CREATE INDEX IF NOT EXISTS idx_schedule_configs_status_next_send ON schedule_configs(status, next_send_date);
CREATE INDEX IF NOT EXISTS idx_payment_methods_type_provider_status ON payment_methods(type, provider, status);

-- ============================================================
-- Mercado Pago Subscriptions (Preapprovals)
-- ============================================================
CREATE TABLE IF NOT EXISTS mp_subscriptions (
  id SERIAL PRIMARY KEY,
  client_id INT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  mp_preapproval_plan_id VARCHAR(255),
  mp_preapproval_id VARCHAR(255) UNIQUE,
  status VARCHAR(30) NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','authorized','paused','cancelled')),
  reason VARCHAR(255) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  frequency INT NOT NULL DEFAULT 1,
  frequency_type VARCHAR(10) NOT NULL DEFAULT 'months'
    CHECK(frequency_type IN ('months','days')),
  init_point TEXT,
  external_reference VARCHAR(255) NOT NULL,
  last_payment_status VARCHAR(30),
  last_payment_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mp_subs_client_id ON mp_subscriptions(client_id);
CREATE INDEX IF NOT EXISTS idx_mp_subs_preapproval_id ON mp_subscriptions(mp_preapproval_id);
CREATE INDEX IF NOT EXISTS idx_mp_subs_external_ref ON mp_subscriptions(external_reference);
CREATE INDEX IF NOT EXISTS idx_mp_subs_status ON mp_subscriptions(status);

ALTER TABLE clients ADD COLUMN IF NOT EXISTS mp_subscription_status VARCHAR(30) DEFAULT NULL;

-- ============================================================
-- WhatsApp / Baileys Persistent Session Store (Render-safe)
-- ============================================================
CREATE TABLE IF NOT EXISTS whatsapp_instances (
  instance_key VARCHAR(100) PRIMARY KEY,
  status VARCHAR(30) NOT NULL DEFAULT 'disconnected',
  registered BOOLEAN NOT NULL DEFAULT FALSE,
  last_disconnect_code INT DEFAULT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS whatsapp_auth_state (
  instance_key VARCHAR(100) NOT NULL REFERENCES whatsapp_instances(instance_key) ON DELETE CASCADE,
  key_id VARCHAR(255) NOT NULL,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (instance_key, key_id)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_instances_registered ON whatsapp_instances(registered);
CREATE INDEX IF NOT EXISTS idx_whatsapp_auth_state_instance ON whatsapp_auth_state(instance_key);


