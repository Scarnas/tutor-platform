CREATE TABLE "promo_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"percent_off" smallint,
	"amount_off_cents" integer,
	"valid_from" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"max_redemptions" integer,
	"per_family_limit" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_codes_code_format" CHECK ("promo_codes"."code" ~ '^[A-Z0-9-]{3,32}$'),
	CONSTRAINT "promo_codes_single_kind" CHECK (num_nonnulls("promo_codes"."percent_off", "promo_codes"."amount_off_cents") = 1),
	CONSTRAINT "promo_codes_values_valid" CHECK (("promo_codes"."percent_off" IS NULL OR "promo_codes"."percent_off" BETWEEN 1 AND 100) AND ("promo_codes"."amount_off_cents" IS NULL OR "promo_codes"."amount_off_cents" > 0)),
	CONSTRAINT "promo_codes_limits_positive" CHECK (("promo_codes"."max_redemptions" IS NULL OR "promo_codes"."max_redemptions" > 0) AND "promo_codes"."per_family_limit" > 0)
);
--> statement-breakpoint
ALTER TABLE "guardians" ADD COLUMN "welcome_offer_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "discount_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "discount_source" text;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "promo_code_id" uuid;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD CONSTRAINT "promo_codes_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "promo_codes_code_unique" ON "promo_codes" USING btree ("code");--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_promo_code_id_promo_codes_id_fk" FOREIGN KEY ("promo_code_id") REFERENCES "public"."promo_codes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lessons_promo_code_idx" ON "lessons" USING btree ("promo_code_id");--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_discount_valid" CHECK ("lessons"."discount_cents" BETWEEN 0 AND "lessons"."price_cents" AND ("lessons"."discount_cents" = 0) = ("lessons"."discount_source" IS NULL) AND ("lessons"."discount_source" IS NULL OR "lessons"."discount_source" IN ('welcome', 'promo')));