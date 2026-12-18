-- 2026-12-18 (Alesson aprovou): ATENDIMENTO COM IA no privado do Telegram. A IA marca cada conversa (etiquetas), diz o
-- próximo passo pro Alesson, e sinaliza quando a conversa precisa dele (pagamento, reclamação, dúvida que ela não sabe).
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "tags" text[];--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "ai_note" text;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "needs_human" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN IF NOT EXISTS "followup_at" timestamp with time zone;
