-- Double booking is prevented by the database, not by application checks.
-- A lesson occupies its tutor and its student while it is in one of the "active" statuses;
-- cancelled and expired lessons release the slot.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_tutor_no_overlap"
  EXCLUDE USING gist (
    "tutor_profile_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" IN ('requested', 'confirmed', 'completed', 'no_show'));
--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_student_no_overlap"
  EXCLUDE USING gist (
    "student_profile_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  ) WHERE ("status" IN ('requested', 'confirmed', 'completed', 'no_show'));
--> statement-breakpoint
CREATE SEQUENCE "invoice_number_seq" START WITH 1 INCREMENT BY 1;
