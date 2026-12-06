CREATE TABLE IF NOT EXISTS "calendar_events" (
	"key" text PRIMARY KEY NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"country" text NOT NULL,
	"title" text NOT NULL,
	"impact" text NOT NULL,
	"forecast" text,
	"previous" text,
	"actual" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "calendar_events_at_idx" ON "calendar_events" ("at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "calendar_alerts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"event_key" text NOT NULL,
	"minutes" integer DEFAULT 15 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "calendar_alerts_user_event_uq" ON "calendar_alerts" ("user_id","event_key");
