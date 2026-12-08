-- MORE-ORDERS-PLAN MO-4 and MO-6 (the owner, 2026-12-07): incomplete orders and the funnel from visit to order. Kind: add --
-- one new table, empty: tenant.incomplete_orders, held to its shop by row-level security; and three counts on
-- control.shop_visit_days with defaults (form_people, phone_people, confirm_people); and the privacy version with
-- the order form line. Single-step add: nothing is moved or
-- dropped. The previous release never reads the table, and its flush never names the new columns, which keep their 0.
CREATE TABLE "tenant"."incomplete_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"visit_key" uuid NOT NULL,
	"phone" text NOT NULL,
	"name" text,
	"delivery" text,
	"address" text,
	"lines" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"page_kind" text NOT NULL,
	"channel" text NOT NULL,
	"confirm_tapped" boolean DEFAULT false NOT NULL,
	"converted_order_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "control"."shop_visit_days" ADD COLUMN "form_people" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."shop_visit_days" ADD COLUMN "phone_people" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."shop_visit_days" ADD COLUMN "confirm_people" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "incomplete_orders_visit_key_idx" ON "tenant"."incomplete_orders" USING btree ("tenant_id","visit_key");--> statement-breakpoint
CREATE INDEX "incomplete_orders_phone_idx" ON "tenant"."incomplete_orders" USING btree ("tenant_id","phone");--> statement-breakpoint
CREATE INDEX "incomplete_orders_updated_idx" ON "tenant"."incomplete_orders" USING btree ("tenant_id","updated_at");
--> statement-breakpoint
ALTER TABLE tenant.incomplete_orders ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenant.incomplete_orders FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON tenant.incomplete_orders USING (tenant_id = tenant.current_tenant_id())
  WITH CHECK (tenant_id = tenant.current_tenant_id());
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON tenant.incomplete_orders TO lytronix_app;
  END IF;
END $$;
--> statement-breakpoint
-- reference-data: privacy_version moves to 2026-12-05, the version with the line about the order form kept up to 7 days
-- (MO-4, PR 2 decision 2), so every account created from now on records it; an earlier account keeps the version it
-- accepted. As with 0166, after a rollback a new account would record 2026-12-05 while that release's website shows
-- 2026-12-04, its newest text.
UPDATE control.platform_settings SET value = '"2026-12-05"', updated_by = NULL, updated_at = now()
WHERE key = 'privacy_version';
