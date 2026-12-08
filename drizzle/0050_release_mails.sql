CREATE TABLE IF NOT EXISTS "release_mails" (
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"product" text NOT NULL,
	"version" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "release_mails_pk" PRIMARY KEY("user_id","product","version")
);
