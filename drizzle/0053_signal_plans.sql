CREATE TABLE IF NOT EXISTS "signal_plans" (
	"id" serial PRIMARY KEY NOT NULL,
	"symbol" text NOT NULL,
	"side" integer NOT NULL,
	"level" numeric(18, 8) NOT NULL,
	"kind" text NOT NULL,
	"digits" integer DEFAULT 2 NOT NULL,
	"tp1" numeric(18, 8),
	"tp2" numeric(18, 8),
	"tp3" numeric(18, 8),
	"text" jsonb NOT NULL,
	"status" text DEFAULT 'armed' NOT NULL,
	"signal_id" integer,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signal_plans_status_idx" ON "signal_plans" USING btree ("status","created_at");
