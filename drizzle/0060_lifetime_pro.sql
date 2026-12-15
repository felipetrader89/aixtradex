-- 2026-12-14 (Alesson): na VITALÍCIA as ferramentas Pro (sala de sinais completa, Mesa Pro, Price Action, notícias) ficam incluídas
-- por 3 meses e depois custam US$29/mês. Quem já tem a Vitalícia conta a partir de 18/12/2026 (lançamento da v8) = até 18/03/2027.
ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "pro_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "licenses" ADD COLUMN IF NOT EXISTS "pro_mail" text[] DEFAULT '{}'::text[] NOT NULL;
--> statement-breakpoint
UPDATE "licenses" SET "pro_until" = '2027-03-18T00:00:00Z' WHERE "plan" = 'lifetime' AND "free_trial" = false AND "pro_until" IS NULL;
