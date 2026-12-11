-- 2026-12-11 Ai X CORTEX (o cérebro da Ai X, pedido do Alesson): uma ficha por estratégia (fundamento, ativos, horários,
-- confluências, entrada/saída, gerenciamento, ponto fraco, provas do laboratório e ao vivo, situação) + as fontes de onde veio
-- (vídeo, artigo, PDF, texto, pesquisa), lidas pela IA.
CREATE TABLE IF NOT EXISTS "cortex_strategies" (
  "id" serial PRIMARY KEY NOT NULL,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "status" text DEFAULT 'study' NOT NULL,
  "method" text,
  "assets" text[] DEFAULT '{}'::text[] NOT NULL,
  "timeframe" text,
  "sessions" text,
  "fundamentals" text,
  "confluences" text,
  "entry" text,
  "exits" text,
  "management" text,
  "weak" text,
  "bank_id" text,
  "signal_method" text,
  "lab" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "cortex_strategies_slug_uq" ON "cortex_strategies" ("slug");
CREATE TABLE IF NOT EXISTS "cortex_sources" (
  "id" serial PRIMARY KEY NOT NULL,
  "strategy_id" integer REFERENCES "cortex_strategies"("id") ON DELETE SET NULL,
  "kind" text NOT NULL,
  "title" text,
  "url" text,
  "summary" text,
  "extracted" jsonb,
  "status" text DEFAULT 'pending' NOT NULL,
  "error" text,
  "created_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "cortex_sources_strategy_idx" ON "cortex_sources" ("strategy_id");
