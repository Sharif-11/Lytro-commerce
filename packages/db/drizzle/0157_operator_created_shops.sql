CREATE TABLE "control"."operator_created_shops" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"plan_id" uuid NOT NULL,
	"plan_days" integer NOT NULL,
	"orders_paused" boolean DEFAULT true NOT NULL,
	"hidden_from_search" boolean DEFAULT true NOT NULL,
	"seller_signed_in_at" timestamp with time zone,
	"handed_over_at" timestamp with time zone,
	"link_opens" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "control"."setup_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"tenant_id" uuid NOT NULL,
	"operator_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	CONSTRAINT "setup_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "control"."sessions" ADD COLUMN "setup_operator_id" uuid;--> statement-breakpoint
ALTER TABLE "control"."operator_created_shops" ADD CONSTRAINT "operator_created_shops_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "control"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "control"."operator_created_shops" ADD CONSTRAINT "operator_created_shops_created_by_operator_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "control"."operator_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "control"."operator_created_shops" ADD CONSTRAINT "operator_created_shops_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "control"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "control"."setup_links" ADD CONSTRAINT "setup_links_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "control"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "control"."setup_links" ADD CONSTRAINT "setup_links_operator_id_operator_accounts_id_fk" FOREIGN KEY ("operator_id") REFERENCES "control"."operator_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "operator_created_shops_created_idx" ON "control"."operator_created_shops" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "control"."sessions" ADD CONSTRAINT "sessions_setup_operator_id_operator_accounts_id_fk" FOREIGN KEY ("setup_operator_id") REFERENCES "control"."operator_accounts"("id") ON DELETE no action ON UPDATE no action NOT VALID;--> statement-breakpoint
-- OPERATOR-CREATED-SHOPS-PLAN: the app role reads and writes the created shops and spends setup links; nothing deletes
-- a row (a deleted shop keeps its record, a spent link stays spent).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE ON control.operator_created_shops, control.setup_links TO lytronix_app;
  END IF;
END $$;
