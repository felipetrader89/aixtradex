-- 2026-12-17: cliente pediu pra não receber emails de divulgação (semanal, funil Exness) - link 'não quero mais receber'
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mail_opt_out_at" timestamp with time zone;
