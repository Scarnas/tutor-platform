CREATE TABLE "tutor_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tutor_profile_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"image" "bytea" NOT NULL,
	"bytes" integer NOT NULL,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tutor_photos_status_valid" CHECK ("tutor_photos"."status" IN ('pending', 'approved', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "tutor_photos" ADD CONSTRAINT "tutor_photos_tutor_profile_id_tutor_profiles_id_fk" FOREIGN KEY ("tutor_profile_id") REFERENCES "public"."tutor_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_photos" ADD CONSTRAINT "tutor_photos_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tutor_photos_approved_unique" ON "tutor_photos" USING btree ("tutor_profile_id") WHERE "tutor_photos"."status" = 'approved';--> statement-breakpoint
CREATE UNIQUE INDEX "tutor_photos_unreviewed_unique" ON "tutor_photos" USING btree ("tutor_profile_id") WHERE "tutor_photos"."status" <> 'approved';