ALTER TABLE "users" ADD COLUMN "password_set" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- Wizard accounts that never used their link have no password of their own yet.
UPDATE "users" SET "password_set" = false
WHERE "id" IN (SELECT "actor_id" FROM "audit_log" WHERE "action" = 'portal.wizard_signup' AND "actor_id" IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM "audit_log" a WHERE a."actor_id" = "users"."id" AND a."action" = 'portal.password_reset');
