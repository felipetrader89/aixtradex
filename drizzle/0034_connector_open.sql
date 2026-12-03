CREATE TABLE IF NOT EXISTS "connector_open" (
	"login" text NOT NULL,
	"ticket" bigint NOT NULL,
	"signal_id" integer,
	"symbol" text NOT NULL,
	"side" integer NOT NULL,
	"lots" numeric(12, 2) NOT NULL,
	"open_price" numeric(18, 6) NOT NULL,
	"sl" numeric(18, 6),
	"tp" numeric(18, 6),
	"profit" numeric(14, 2) NOT NULL,
	"currency" text,
	"open_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "connector_open_uq" ON "connector_open" USING btree ("login","ticket");
