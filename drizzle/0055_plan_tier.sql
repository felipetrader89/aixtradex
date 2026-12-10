-- 2026-12-10: plano START (Mensal de entrada: US$49, 1 conta MT4, 3 estratégias, sem Ai X Signals) = plan monthly + tier start
ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "tier" text DEFAULT 'full' NOT NULL;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "tier" text DEFAULT 'full' NOT NULL;
