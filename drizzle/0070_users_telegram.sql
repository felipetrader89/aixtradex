-- 2026-12-17: Telegram ligado ao cadastro (avisos pelo bot, recuperar pedido, mensagem em massa)
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "tg_chat" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "tg_notify" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_tg_chat_uq" ON "users" ("tg_chat") WHERE "tg_chat" IS NOT NULL;
