ALTER TYPE "public"."site_hit_kind" ADD VALUE 'start';--> statement-breakpoint
ALTER TYPE "public"."site_hit_kind" ADD VALUE 'signup';--> statement-breakpoint
ALTER TABLE "seo_scans" ALTER COLUMN "site_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "site_hits" ALTER COLUMN "site_id" DROP NOT NULL;