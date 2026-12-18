-- 2026-12-18: bot do Telegram nos GRUPOS (aberto e de clientes), posts diários com imagem, funil de conversão e grupo de clientes pela licença
CREATE TABLE IF NOT EXISTS "tg_groups" (
  "chat_id" text PRIMARY KEY NOT NULL,
  "title" text,
  "username" text,
  "type" text,
  "is_forum" boolean DEFAULT false NOT NULL,
  "role" text,
  "lang" text DEFAULT 'pt' NOT NULL,
  "bot_status" text,
  "rights" jsonb,
  "settings" jsonb,
  "members" integer,
  "members_at" timestamp with time zone,
  "invite_link" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tg_group_days" (
  "chat_id" text NOT NULL,
  "day" date NOT NULL,
  "members" integer,
  "joins" integer DEFAULT 0 NOT NULL,
  "leaves" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "tg_group_days_pk" PRIMARY KEY ("chat_id", "day")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tg_members" (
  "chat_id" text NOT NULL,
  "tg_user" text NOT NULL,
  "status" text NOT NULL,
  "first_name" text,
  "username" text,
  "via" text,
  "by_license" boolean DEFAULT false NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "joined_at" timestamp with time zone,
  "left_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "tg_members_pk" PRIMARY KEY ("chat_id", "tg_user")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tg_members_user_idx" ON "tg_members" ("user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tg_leads" (
  "tg_user" text PRIMARY KEY NOT NULL,
  "first_name" text,
  "username" text,
  "lang" text,
  "source" text,
  "last_source" text,
  "started_at" timestamp with time zone,
  "joined_at" timestamp with time zone,
  "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "signed_at" timestamp with time zone,
  "paid_at" timestamp with time zone,
  "drip_step" integer DEFAULT 0 NOT NULL,
  "drip_at" timestamp with time zone,
  "blocked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tg_leads_source_idx" ON "tg_leads" ("source");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tg_posts" (
  "id" serial PRIMARY KEY NOT NULL,
  "key" text NOT NULL,
  "chat_id" text NOT NULL,
  "kind" text NOT NULL,
  "lang" text,
  "message_id" integer,
  "status" text DEFAULT 'sending' NOT NULL,
  "error" text,
  "caption" text,
  "starts" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tg_posts_key_uq" ON "tg_posts" ("key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tg_posts_chat_idx" ON "tg_posts" ("chat_id", "created_at");
