CREATE TABLE IF NOT EXISTS "user_notices" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"href" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_notices_uq" ON "user_notices" USING btree ("user_id","key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_notices_user_idx" ON "user_notices" USING btree ("user_id","created_at");
