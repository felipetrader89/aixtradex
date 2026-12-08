CREATE TABLE IF NOT EXISTS "connector_events" (
	"login" text NOT NULL,
	"signal_id" integer NOT NULL,
	"code" text NOT NULL,
	"detail" text,
	"expired" boolean DEFAULT false NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connector_events_pk" PRIMARY KEY ("login","signal_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "connector_events_signal_idx" ON "connector_events" ("signal_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "account_prefs" (
	"login" text PRIMARY KEY NOT NULL,
	"user_id" uuid REFERENCES "users"("id") ON DELETE set null,
	"day_goal_pct" numeric(5, 2),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "news_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"login" text NOT NULL,
	"evt_at" timestamp with time zone,
	"currency" text,
	"symbol" text,
	"kind" text NOT NULL,
	"detail" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "news_events_login_idx" ON "news_events" ("login","at");
