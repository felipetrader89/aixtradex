-- 2026-12-11 DIÁRIO DO MERCADO do Ai X Cortex (ideia do Alesson): todo fim de dia a IA lê o dia de cada ativo (velas, viés do
-- trader sênior, operações do robô e sinais da sala), explica o que aconteceu, por que cada operação deu certo ou errado, os
-- padrões que apareceram e as lições (que viram TESTE no laboratório, nunca regra direto). O trader sênior lê as últimas lições.
CREATE TABLE IF NOT EXISTS "cortex_journal" (
  "id" serial PRIMARY KEY NOT NULL,
  "day" date NOT NULL,
  "symbol" text NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "summary" text,
  "bias_check" text,
  "trades_review" text,
  "patterns" text,
  "lessons" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "cortex_journal_day_symbol_uq" ON "cortex_journal" ("day", "symbol");
CREATE INDEX IF NOT EXISTS "cortex_journal_symbol_idx" ON "cortex_journal" ("symbol", "day");
