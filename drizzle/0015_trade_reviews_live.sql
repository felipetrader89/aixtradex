CREATE TABLE "open_positions" (
	"product" text NOT NULL,
	"login" text NOT NULL,
	"ticket" bigint NOT NULL,
	"symbol" text NOT NULL,
	"side" integer NOT NULL,
	"lots" numeric(12, 2) NOT NULL,
	"open_at" timestamp with time zone NOT NULL,
	"open_price" numeric(18, 6) NOT NULL,
	"sl" numeric(18, 6),
	"tp" numeric(18, 6),
	"price" numeric(18, 6) NOT NULL,
	"profit" numeric(18, 2) NOT NULL,
	"mfe" numeric(18, 2),
	"mae" numeric(18, 2),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "open_positions_product_login_ticket_pk" PRIMARY KEY("product","login","ticket")
);
--> statement-breakpoint
CREATE TABLE "trade_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"product" text NOT NULL,
	"login" text NOT NULL,
	"ticket" bigint NOT NULL,
	"symbol" text NOT NULL,
	"event" text NOT NULL,
	"grade" integer,
	"analysis" jsonb NOT NULL,
	"model" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "robot_trades" ADD COLUMN "mfe" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "robot_trades" ADD COLUMN "mae" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "robot_trades" ADD COLUMN "sl" numeric(18, 6);--> statement-breakpoint
ALTER TABLE "robot_trades" ADD COLUMN "tp" numeric(18, 6);--> statement-breakpoint
CREATE UNIQUE INDEX "trade_reviews_event_uq" ON "trade_reviews" USING btree ("product","login","ticket","event");--> statement-breakpoint
CREATE INDEX "trade_reviews_login_idx" ON "trade_reviews" USING btree ("product","login","created_at");