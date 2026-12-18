-- 2026-12-18: régua interna em R - o stop de ENTRADA de cada ordem do robô (1ª vez que a ordem aparece com stop nas ordens
-- abertas que o robô manda a cada 30 s). O stop que chega com a operação fechada já pode ter ido pro zero a zero ou subido.
CREATE TABLE IF NOT EXISTS "trade_risk" (
  "product" text NOT NULL,
  "login" text NOT NULL,
  "ticket" bigint NOT NULL,
  "open_price" numeric(18, 6) NOT NULL,
  "sl0" numeric(18, 6) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "trade_risk_pk" PRIMARY KEY ("product", "login", "ticket")
);
