-- 2026-12-18 (Alesson): PROTEÇÃO DE BANCA PEQUENA, opcional por conta. % máximo do saldo que UMA operação pode arriscar.
-- null ou 0 = desligada. O robô v7.9.24+ recebe na chave mrk e não abre operação acima do limite.
ALTER TABLE "account_prefs" ADD COLUMN IF NOT EXISTS "max_risk_pct" numeric(5, 2);
