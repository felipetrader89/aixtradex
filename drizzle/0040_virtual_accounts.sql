CREATE TABLE IF NOT EXISTS "virtual_accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"start_balance" numeric(14, 2) NOT NULL,
	"risk_pct" numeric(5, 2) DEFAULT '1' NOT NULL,
	"mode" text DEFAULT 'split12345' NOT NULL,
	"partial_pct" integer DEFAULT 50 NOT NULL,
	"markets" text[] NOT NULL,
	"max_open" integer DEFAULT 5 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "virtual_accounts_user_idx" ON "virtual_accounts" USING btree ("user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "virtual_trades" (
	"id" serial PRIMARY KEY NOT NULL,
	"account_id" integer NOT NULL,
	"signal_id" integer NOT NULL,
	"symbol" text NOT NULL,
	"side" integer NOT NULL,
	"market" text,
	"risk_usd" numeric(14, 2) NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"r" numeric(10, 4),
	"pnl" numeric(14, 2),
	"level" integer,
	"exit" text,
	"opened_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "virtual_trades_uq" ON "virtual_trades" USING btree ("account_id","signal_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "virtual_trades_acc_idx" ON "virtual_trades" USING btree ("account_id");
