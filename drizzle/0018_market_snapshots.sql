CREATE TABLE "market_snapshots" (
	"symbol" text PRIMARY KEY NOT NULL,
	"text" text NOT NULL,
	"source_login" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
