-- QUANTITY-DISCOUNT-DESIGN §7.1 (the owner, 2026-12-10 and 15): a product's one quantity rule, offers that start and
-- end by themselves, the free delivery offer and its least order, the অফার page switch, and what an order took off.
-- Expand-only: every column is new (null, or with a constant default), the checks are added NOT VALID, the offer cut's
-- check and its not-null are loosened. The release before this one names none of the new columns and never writes a
-- free delivery offer, so it reads and writes these tables as before.
ALTER TABLE "tenant"."products" ADD COLUMN "qty_rule_min" integer;--> statement-breakpoint
ALTER TABLE "tenant"."products" ADD COLUMN "qty_rule_kind" text;--> statement-breakpoint
ALTER TABLE "tenant"."products" ADD COLUMN "qty_rule_amount" integer;--> statement-breakpoint
ALTER TABLE "tenant"."products" ADD CONSTRAINT "products_qty_rule_check" CHECK (("qty_rule_min" IS NULL AND "qty_rule_kind" IS NULL AND "qty_rule_amount" IS NULL)
        OR ("qty_rule_min" BETWEEN 2 AND 999 AND (
          ("qty_rule_kind" = 'free_delivery' AND "qty_rule_amount" IS NULL)
          OR ("qty_rule_kind" = 'taka' AND "qty_rule_amount" >= 1)
          OR ("qty_rule_kind" = 'percent' AND "qty_rule_amount" BETWEEN 1 AND 90)))) NOT VALID;--> statement-breakpoint
ALTER TABLE "tenant"."orders" ADD COLUMN "delivery_waived" numeric(12, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."orders" ADD COLUMN "delivery_free_by" text;--> statement-breakpoint
ALTER TABLE "tenant"."orders" ADD COLUMN "quantity_rules" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."orders" ADD CONSTRAINT "orders_delivery_waived_check" CHECK ("delivery_waived" >= 0 AND ("delivery_free_by" IS NULL OR "delivery_free_by" IN ('rule', 'offer'))) NOT VALID;--> statement-breakpoint
ALTER TABLE "tenant"."order_lines" ADD COLUMN "rule_discount" numeric(12, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."order_lines" ADD CONSTRAINT "order_lines_rule_discount_check" CHECK ("rule_discount" >= 0) NOT VALID;--> statement-breakpoint
-- OD-7: a free delivery offer changes no price, so it has no cut amount; the cut's check gains its kind.
ALTER TABLE "tenant"."offers" ALTER COLUMN "cut_amount" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."offers" DROP CONSTRAINT "offers_cut_check";--> statement-breakpoint
ALTER TABLE "tenant"."offers" ADD CONSTRAINT "offers_cut_check" CHECK (
  (cut_kind = 'percent' AND cut_amount BETWEEN 1 AND 90) OR (cut_kind = 'taka' AND cut_amount >= 1)
  OR (cut_kind = 'free_delivery' AND cut_amount IS NULL)
) NOT VALID;--> statement-breakpoint
ALTER TABLE "tenant"."offers" ADD COLUMN "min_order" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "tenant"."offers" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tenant"."offers" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tenant"."offers" ADD COLUMN "in_sale_list" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."offers" ADD COLUMN "whole_shop" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."offers" ADD COLUMN "left_out" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."offers" ADD CONSTRAINT "offers_schedule_check" CHECK ((min_order IS NULL OR min_order >= 0) AND (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at) AND (NOT whole_shop OR cut_kind = 'free_delivery')) NOT VALID;--> statement-breakpoint
-- OD-2: the offers that start or end by themselves, read across shops by the every-minute job (offers are under each
-- shop's row-level security). A new table the release before this one never names.
CREATE TABLE "control"."offer_schedules" (
	"offer_id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "control"."offer_schedules" ADD CONSTRAINT "offer_schedules_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "control"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "offer_schedules_starts_idx" ON "control"."offer_schedules" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "offer_schedules_ends_idx" ON "control"."offer_schedules" USING btree ("ends_at");--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON control.offer_schedules TO lytronix_app;
  END IF;
END
$$;
