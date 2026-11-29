CREATE TABLE "robot_commands" (
	"id" serial PRIMARY KEY NOT NULL,
	"product" text NOT NULL,
	"login" text NOT NULL,
	"action" text NOT NULL,
	"ticket" bigint DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"done_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "robot_plans" ADD COLUMN "trade_target" text DEFAULT 'auto' NOT NULL;--> statement-breakpoint
CREATE INDEX "robot_commands_login_idx" ON "robot_commands" USING btree ("product","login","id");