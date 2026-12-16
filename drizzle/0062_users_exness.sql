-- 2026-12-16: clientes no IB da Exness (conferidos pela API de parceiro a cada 3 dias) - Admin → Configurações
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "exness_ib" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "exness_accounts" text[] DEFAULT '{}'::text[] NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "exness_checked_at" timestamp with time zone;
