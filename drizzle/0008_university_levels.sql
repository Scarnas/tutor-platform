-- University subjects (aukštoji matematika, programavimas) are taught at university level only.
-- Offers saved with school classes, and requests for them with a school class, move to level 13.
UPDATE "tutor_subjects" SET "min_level" = 13, "max_level" = 13, "exam_tracks" = '{}'
FROM "subjects"
WHERE "subjects"."id" = "tutor_subjects"."subject_id" AND "subjects"."category" = 'university';--> statement-breakpoint
UPDATE "requests" SET "level" = 13
FROM "subjects"
WHERE "subjects"."id" = "requests"."subject_id" AND "subjects"."category" = 'university';
