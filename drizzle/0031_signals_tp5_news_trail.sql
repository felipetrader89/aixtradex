ALTER TABLE "signal_settings" ADD COLUMN "news_filter" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "news_medium" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "news_before" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "news_after" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "trail" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "signal_settings" ADD COLUMN "trail_mode" text DEFAULT 'half' NOT NULL;--> statement-breakpoint
ALTER TABLE "signals" ADD COLUMN "tp4" numeric(18, 6);--> statement-breakpoint
ALTER TABLE "signals" ADD COLUMN "tp5" numeric(18, 6);--> statement-breakpoint
ALTER TABLE "signals" ADD COLUMN "tp4_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "signals" ADD COLUMN "tp5_at" timestamp with time zone;