CREATE TABLE IF NOT EXISTS "news_briefs" (
	"key" text PRIMARY KEY NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"country" text NOT NULL,
	"title" text NOT NULL,
	"impact" text NOT NULL,
	"forecast" text,
	"previous" text,
	"brief" jsonb NOT NULL,
	"model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "news_briefs_at_idx" ON "news_briefs" ("at");
