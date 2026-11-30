ALTER TABLE "open_positions" ADD COLUMN "slot" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "robot_trades" ADD COLUMN "slot" integer DEFAULT 0 NOT NULL;