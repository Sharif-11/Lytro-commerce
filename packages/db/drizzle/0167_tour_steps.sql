-- ONBOARDING-FLOW-DESIGN §7.11 (the owner, 2026-12-07): the steps of a new shop's tour its owner reached and what they
-- chose at each. Kind: add -- one new table, empty: tenant.tour_steps, held to its shop by row-level security. Single-step
-- add: nothing is moved or dropped. The previous release never reads it, and a rollback leaves rows nobody reads.
CREATE TABLE "tenant"."tour_steps" (
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"step" text NOT NULL,
	"choice" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tour_steps_tenant_id_user_id_step_choice_pk" PRIMARY KEY("tenant_id","user_id","step","choice")
);
--> statement-breakpoint
ALTER TABLE "tenant"."tour_steps" ADD CONSTRAINT "tour_steps_user_fk" FOREIGN KEY ("tenant_id","user_id") REFERENCES "tenant"."users"("tenant_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE tenant.tour_steps ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenant.tour_steps FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON tenant.tour_steps USING (tenant_id = tenant.current_tenant_id())
  WITH CHECK (tenant_id = tenant.current_tenant_id());
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, DELETE ON tenant.tour_steps TO lytronix_app;
  END IF;
END $$;
