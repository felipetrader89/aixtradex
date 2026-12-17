-- 2026-12-17: Ai X Cloud - função de cada conta (test = testes, signals = motor da sala de sinais, strategies = motor das estratégias em teste, approved = motor das estratégias aprovadas, client = conta de cliente)
ALTER TABLE "cloud_accounts" ADD COLUMN IF NOT EXISTS "role" text DEFAULT 'test' NOT NULL;
