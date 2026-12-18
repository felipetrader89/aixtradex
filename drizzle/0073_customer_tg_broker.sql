-- 2026-12-18 (Alesson, ficha do cliente): @ do Telegram digitado no admin (liga o cliente ao bot/grupos quando ele aparecer)
-- e a corretora INFORMADA de cada conta MT4 adicionada à mão (antes do robô conectar e mostrar o servidor).
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "tg_username" text;
--> statement-breakpoint
ALTER TABLE "license_accounts" ADD COLUMN IF NOT EXISTS "broker_hint" text;
