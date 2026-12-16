-- 2026-12-16: histórico de contato com o cliente (email de retorno, WhatsApp/Telegram) + Central de Atendimento (Telegram e Contato do site)
CREATE TABLE IF NOT EXISTS "contact_log" (
  "id" serial PRIMARY KEY,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "channel" text NOT NULL,
  "kind" text NOT NULL,
  "key" text UNIQUE,
  "by" text NOT NULL,
  "note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "contact_log_user_idx" ON "contact_log" ("user_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "conversations" (
  "id" serial PRIMARY KEY,
  "channel" text NOT NULL,
  "external_id" text NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "name" text,
  "username" text,
  "email" text,
  "phone" text,
  "lang" text,
  "status" text DEFAULT 'new' NOT NULL,
  "unread" integer DEFAULT 0 NOT NULL,
  "last_text" text,
  "last_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "conversations_channel_ext_uq" ON "conversations" ("channel", "external_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversations_status_idx" ON "conversations" ("status", "last_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "messages" (
  "id" serial PRIMARY KEY,
  "conversation_id" integer NOT NULL REFERENCES "conversations"("id") ON DELETE cascade,
  "direction" text NOT NULL,
  "text" text NOT NULL,
  "by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "messages_conv_idx" ON "messages" ("conversation_id", "created_at");
