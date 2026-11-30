CREATE TYPE "public"."application_stage" AS ENUM('wishlist', 'applied', 'screen', 'interview', 'offer', 'rejected');--> statement-breakpoint
ALTER TYPE "public"."card_source" ADD VALUE 'agent';--> statement-breakpoint
ALTER TYPE "public"."proposal_kind" ADD VALUE 'reschedule';--> statement-breakpoint
ALTER TYPE "public"."proposal_kind" ADD VALUE 'track';--> statement-breakpoint
ALTER TYPE "public"."proposal_kind" ADD VALUE 'application';--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"company" text NOT NULL,
	"role" text NOT NULL,
	"stage" "application_stage" NOT NULL,
	"referral" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"applied_on" date,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_user_id_stage_idx" ON "applications" USING btree ("user_id","stage");