CREATE TABLE "site_pageviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"visitor_id" text NOT NULL,
	"path" text NOT NULL,
	"referrer" text,
	"country" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_visitors" (
	"id" text PRIMARY KEY NOT NULL,
	"country" text,
	"user_id" uuid,
	"device" text,
	"browser" text,
	"os" text,
	"lang" text,
	"referrer" text,
	"landing" text,
	"current_path" text,
	"session_start" timestamp with time zone DEFAULT now() NOT NULL,
	"session_pages" integer DEFAULT 0 NOT NULL,
	"visits" integer DEFAULT 1 NOT NULL,
	"pages" integer DEFAULT 0 NOT NULL,
	"first_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_visitors" ADD CONSTRAINT "site_visitors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "site_pageviews_at_idx" ON "site_pageviews" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "site_pageviews_visitor_idx" ON "site_pageviews" USING btree ("visitor_id");--> statement-breakpoint
CREATE INDEX "site_visitors_last_idx" ON "site_visitors" USING btree ("last_seen");