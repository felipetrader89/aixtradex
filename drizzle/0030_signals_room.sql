CREATE TABLE "signal_settings" (
	"login" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"mode" text DEFAULT 'split123' NOT NULL,
	"break_even" boolean DEFAULT true NOT NULL,
	"risk_pct" numeric(5, 2) DEFAULT '1' NOT NULL,
	"fixed_lot" numeric(8, 2) DEFAULT '0' NOT NULL,
	"markets" text[] DEFAULT ARRAY['forex','metals','indices','crypto','stocks','energy']::text[] NOT NULL,
	"max_open" integer DEFAULT 5 NOT NULL,
	"max_delay_min" integer DEFAULT 10 NOT NULL,
	"last_seen_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "signals" (
	"id" serial PRIMARY KEY NOT NULL,
	"symbol" text NOT NULL,
	"market" text NOT NULL,
	"side" integer NOT NULL,
	"entry" numeric(18, 6) NOT NULL,
	"sl" numeric(18, 6) NOT NULL,
	"tp1" numeric(18, 6) NOT NULL,
	"tp2" numeric(18, 6) NOT NULL,
	"tp3" numeric(18, 6) NOT NULL,
	"digits" integer DEFAULT 5 NOT NULL,
	"pip" numeric(18, 8) NOT NULL,
	"method" text,
	"timeframe" text,
	"analysis" jsonb,
	"source" text DEFAULT 'engine' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"tp1_at" timestamp with time zone,
	"tp2_at" timestamp with time zone,
	"tp3_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"close_price" numeric(18, 6),
	"result_pips" numeric(12, 1),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "signal_settings" ADD CONSTRAINT "signal_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "signals_created_idx" ON "signals" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "signals_status_idx" ON "signals" USING btree ("status");