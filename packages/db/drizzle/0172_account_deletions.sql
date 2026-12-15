-- PLAY-RELEASE-PLAN §1 (the owner, 2026-12-14/15): an owner's request to delete their account. Its shops go offline at
-- once and everything is deleted seven days on unless the owner cancels; the row keeps the shops' earlier states for
-- that cancel. Expand-only, one step: a new table the release before this one never names.
CREATE TABLE "control"."account_deletions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subscriber_id" uuid NOT NULL,
	"shops" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"requested_at" timestamp with time zone NOT NULL,
	"deletes_at" timestamp with time zone NOT NULL,
	"reminded_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "control"."account_deletions" ADD CONSTRAINT "account_deletions_subscriber_id_subscribers_id_fk" FOREIGN KEY ("subscriber_id") REFERENCES "control"."subscribers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_deletions_open_idx" ON "control"."account_deletions" USING btree ("subscriber_id") WHERE "control"."account_deletions"."cancelled_at" IS NULL AND "control"."account_deletions"."done_at" IS NULL;--> statement-breakpoint
CREATE INDEX "account_deletions_due_idx" ON "control"."account_deletions" USING btree ("deletes_at") WHERE "control"."account_deletions"."cancelled_at" IS NULL AND "control"."account_deletions"."done_at" IS NULL;--> statement-breakpoint
-- The app's own role reads and writes the requests; a row is closed, never deleted.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE ON control.account_deletions TO lytronix_app;
  END IF;
END $$;
