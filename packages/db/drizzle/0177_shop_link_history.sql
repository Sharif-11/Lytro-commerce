-- SHOP-LINK-CHANGE-DESIGN §8 (approved by the owner 2026-12-29): a shop may change its link. Kind: add. Single-step add:
-- a new table the previous release never names, two new platform settings rows, and the slug trigger's function opened
-- for one transaction-local setting only the link change sets -- the previous release never sets it, so for it every
-- slug write is refused exactly as before (TEN-19), LIF-21's deleted-shop case still allowed by the trigger's WHEN.
-- One row for each change: the link a shop left, kept working for the shop until works_until (the hold, a console
-- setting), then stopped; kept after that, so tracking and payment links sent with the old link still find their shop.
CREATE TABLE "control"."tenant_slug_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"slug" varchar(30) NOT NULL,
	"to_slug" varchar(30) NOT NULL,
	"kind" text NOT NULL,
	"changed_by_kind" text NOT NULL,
	"changed_by_id" uuid,
	"reason" text,
	"changed_at" timestamp with time zone NOT NULL,
	"works_until" timestamp with time zone NOT NULL,
	"wait_until" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"reminded_at" timestamp with time zone,
	"released_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_slug_history_kind_check" CHECK ("control"."tenant_slug_history"."kind" in ('change','take_back')),
	CONSTRAINT "tenant_slug_history_changed_by_kind_check" CHECK ("control"."tenant_slug_history"."changed_by_kind" in ('owner','operator'))
);
--> statement-breakpoint
ALTER TABLE "control"."tenant_slug_history" ADD CONSTRAINT "tenant_slug_history_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "control"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tenant_slug_history_slug_idx" ON "control"."tenant_slug_history" USING btree ("slug","works_until");--> statement-breakpoint
CREATE INDEX "tenant_slug_history_tenant_idx" ON "control"."tenant_slug_history" USING btree ("tenant_id","changed_at");--> statement-breakpoint
CREATE INDEX "tenant_slug_history_working_idx" ON "control"."tenant_slug_history" USING btree ("works_until") WHERE "control"."tenant_slug_history"."ended_at" IS NULL;--> statement-breakpoint
-- TEN-19 as amended by SLC-3: a shop's slug is still refused every write, except LIF-21's (the trigger's WHEN) and the
-- shop link change's own, which sets lytro.shop_link_change for its transaction alone.
CREATE OR REPLACE FUNCTION control.reject_slug_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('lytro.shop_link_change', true) = 'on' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'tenant slug is immutable (tenant %)', OLD.id;
END;
$$;
--> statement-breakpoint
-- reference-data: the shop link change's two settings at the owner's numbers (SLC-3: an old link works 30 days; SLC-6:
-- 90 days between a shop's own changes); new rows only, never a change to one.
INSERT INTO control.platform_settings (key, value, description) VALUES
  ('shop_link_hold_days', '30', 'How many days a shop''s old link keeps working after a change, then stops; fixed on each link when it changes (SLC-3, SLC-5).'),
  ('shop_link_change_wait_days', '90', 'The wait, in days, between a shop''s own link changes; the console''s changes neither use it nor start it (SLC-6, SLC-16).')
ON CONFLICT (key) DO NOTHING;
--> statement-breakpoint
-- The app's own role reads and writes the history; a row is ended or marked, never deleted.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE ON control.tenant_slug_history TO lytronix_app;
  END IF;
END $$;
