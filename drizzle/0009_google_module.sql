CREATE TYPE "public"."site_hit_kind" AS ENUM('view', 'call', 'booking', 'form', 'email', 'directions');--> statement-breakpoint
CREATE TABLE "analytics_salts" (
	"day" date PRIMARY KEY NOT NULL,
	"salt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seo_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" text NOT NULL,
	"score" smallint NOT NULL,
	"keyword" text,
	"checks" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_hits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" text NOT NULL,
	"kind" "site_hit_kind" NOT NULL,
	"path" text NOT NULL,
	"source" text NOT NULL,
	"referrer" text,
	"device" text NOT NULL,
	"visitor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seo_scans" ADD CONSTRAINT "seo_scans_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_hits" ADD CONSTRAINT "site_hits_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seo_scans_site_idx" ON "seo_scans" USING btree ("site_id","created_at");--> statement-breakpoint
CREATE INDEX "site_hits_site_idx" ON "site_hits" USING btree ("site_id","created_at");