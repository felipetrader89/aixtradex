CREATE TABLE "connector_trades" (
	"login" text NOT NULL,
	"ticket" bigint NOT NULL,
	"signal_id" integer,
	"symbol" text NOT NULL,
	"side" integer NOT NULL,
	"lots" numeric(12, 2) NOT NULL,
	"open_price" numeric(18, 6) NOT NULL,
	"close_price" numeric(18, 6) NOT NULL,
	"open_at" timestamp with time zone NOT NULL,
	"close_at" timestamp with time zone NOT NULL,
	"profit" numeric(14, 2) NOT NULL,
	"currency" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "max_risk_pct" numeric(5, 2) DEFAULT '3' NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "currency_guard" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "daily_loss_pct" numeric(5, 2) DEFAULT '3' NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "daily_goal_pct" numeric(5, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "cb_losses" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "cb_minutes" integer DEFAULT 120 NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "max_spread_pct" integer DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "weekend_close" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "avoid_rollover" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "max_hold_hours" integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "partial_pct" integer DEFAULT 50 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "connector_trades_uq" ON "connector_trades" USING btree ("login","ticket");--> statement-breakpoint
CREATE INDEX "connector_trades_login_idx" ON "connector_trades" USING btree ("login","close_at");