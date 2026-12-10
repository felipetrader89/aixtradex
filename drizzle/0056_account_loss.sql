-- 2026-12-10: limite de perda do dia da CONTA inteira (robô v7.9.16, chave aloss; o Connector para de abrir pelo portal)
ALTER TABLE "account_prefs" ADD COLUMN IF NOT EXISTS "day_loss_pct" numeric(5, 2);
