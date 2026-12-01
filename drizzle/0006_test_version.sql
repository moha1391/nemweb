DROP INDEX "bookings_staff_start_uq";--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "is_test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_messages" ADD COLUMN "is_test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_staff_start_uq" ON "bookings" USING btree ("staff_id","starts_at") WHERE status = 'confirmed' and not is_test;