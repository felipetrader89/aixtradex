-- 2026-12-14 PLANOS NOVOS (aprovados pelo Alesson): Grátis (sem prazo, só demo) -> Start $29 -> Pro $49 -> VIP $99 -> Vitalícia $499.
-- Clientes de hoje não perdem nada: a Mensal vira VIP (até 5 contas MT4) e a Vitalícia também vai a 5 contas (e 10 estratégias, no código).
UPDATE "licenses" SET "max_accounts" = 5 WHERE "plan" IN ('monthly', 'lifetime') AND "tier" = 'full' AND "max_accounts" < 5;
--> statement-breakpoint
-- o teste grátis de 3 dias vira o PLANO GRÁTIS sem prazo: quem testou e nunca assinou volta a ter o grátis (a 1ª semana recomeça
-- na próxima conexão do robô na demo)
UPDATE "licenses" l SET "expires_at" = NULL, "status" = 'active', "trial_started_at" = CASE WHEN l."expires_at" IS NOT NULL AND l."expires_at" < now() THEN NULL ELSE l."trial_started_at" END,
  "notes" = coalesce(l."notes", '') || ' · plano grátis sem prazo (14/12/2026)'
WHERE l."free_trial" = true
  AND NOT EXISTS (SELECT 1 FROM "licenses" p WHERE p."user_id" = l."user_id" AND p."free_trial" = false);
