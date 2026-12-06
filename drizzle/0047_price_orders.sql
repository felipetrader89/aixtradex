CREATE TABLE IF NOT EXISTS "price_orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"login" text NOT NULL,
	"user_id" uuid REFERENCES "users"("id") ON DELETE set null,
	"symbol" text NOT NULL,
	"side" integer NOT NULL,
	"kind" integer NOT NULL,
	"price" numeric(18, 6) NOT NULL,
	"sl" numeric(18, 6) NOT NULL,
	"tp1" numeric(18, 6) NOT NULL,
	"tp2" numeric(18, 6) NOT NULL,
	"tp3" numeric(18, 6) NOT NULL,
	"risk_pct" numeric(6, 2) DEFAULT 0 NOT NULL,
	"lots" numeric(10, 2) DEFAULT 0 NOT NULL,
	"level" text,
	"expires_at" timestamp with time zone,
	"status" text DEFAULT 'pending' NOT NULL,
	"sent_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "price_orders_login_idx" ON "price_orders" ("login","created_at");
