-- OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): past a plan's limits -- orders past the month's quota
-- arrive locked and open for credits, products, MB and staff seats past the plan cost credits, and every renewal or
-- move to a smaller plan carries a fee for what stays past it. Kind: add. Single-step add: four ledger kinds, new
-- columns (null, or with constant defaults, no rewrite), a CHECK added NOT VALID, and four new rates. The previous
-- release never names the new columns; its ledger reads answer kinds it doesn't know as they are (recipe 6, #437), and
-- nothing it writes is past a limit, so a rollback reads and writes these tables as before.
ALTER TYPE "tenant"."ledger_entry_type" ADD VALUE 'quota_unlock';--> statement-breakpoint
ALTER TYPE "tenant"."ledger_entry_type" ADD VALUE 'storage_over';--> statement-breakpoint
ALTER TYPE "tenant"."ledger_entry_type" ADD VALUE 'plan_over_limit';--> statement-breakpoint
ALTER TYPE "tenant"."ledger_entry_type" ADD VALUE 'seat_over';--> statement-breakpoint
ALTER TABLE "control"."tenants" ADD COLUMN "auto_unlock_over_quota" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."tenants" ADD COLUMN "auto_pay_storage" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."invoices" ADD COLUMN "over_limit_credit" numeric(10, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."plan_payments" ADD COLUMN "over_limit" jsonb;--> statement-breakpoint
ALTER TABLE "tenant"."orders" ADD COLUMN "lock_reason" text;--> statement-breakpoint
ALTER TABLE "tenant"."media" ADD COLUMN "over_limit_credits" integer;--> statement-breakpoint
ALTER TABLE "tenant"."media" ADD COLUMN "storage_due_bytes" bigint;--> statement-breakpoint
ALTER TABLE "tenant"."orders" ADD CONSTRAINT "orders_lock_reason_check" CHECK ("tenant"."orders"."lock_reason" IS NULL OR "tenant"."orders"."lock_reason" in ('payg','quota')) NOT VALID;--> statement-breakpoint
-- OQ-4, OQ-P2, OQ-S1, decision 22 (the owner, 2026-12-21/22): an order unlocked past the quota 10 TK (1,000 credits), a
-- product past the plan 2.50 TK (250), an MB past its storage 0.50 TK (50), a staff seat past its seats 49 TK (4,900).
-- Editable in the console; each also prices the renewal fee (RF-1).
INSERT INTO control.rates (key, value) VALUES
  ('quota_unlock', 10.00),
  ('over_limit_product', 2.50),
  ('storage_per_mb', 0.50),
  ('over_limit_seat', 49.00)
ON CONFLICT (key) DO NOTHING;
