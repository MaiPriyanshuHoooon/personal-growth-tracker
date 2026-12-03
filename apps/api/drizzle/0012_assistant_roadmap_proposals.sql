ALTER TYPE "public"."proposal_kind" ADD VALUE 'roadmap';--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "source_conversation_id" uuid;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_source_conversation_id_conversations_id_fk" FOREIGN KEY ("source_conversation_id") REFERENCES "public"."conversations"("id") ON DELETE set null ON UPDATE no action;