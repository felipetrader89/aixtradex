-- 2026-12-16: desconto de corretora parceira da EXNESS conferido na API de parceiro (vínculo do cliente ao IB do Alesson).
-- broker_email = email do cliente na Exness (pode ser diferente do cadastro); broker_check = ok | no | error.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "broker_email" text;
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "broker_check" text;
