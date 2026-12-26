-- OVER-QUOTA-ORDERS-DESIGN (approved by the owner 2026-12-22): past a plan's limits -- orders past the month's quota
-- arrive locked and open for credits, products, MB and staff seats past the plan cost credits, and every renewal or
-- move to a smaller plan carries a fee for what stays past it. Kind: add. Single-step add: four ledger kinds, new
-- columns (null, or with constant defaults, no rewrite), a CHECK added NOT VALID, four new rates, and media's guard
-- letting a ready file's storage due be cleared once its product's save pays it. The previous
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
ON CONFLICT (key) DO NOTHING;--> statement-breakpoint
-- OQ-P8, OQ-P9: a product photo or video kept past the plan's storage is paid with its product's save, which clears its
-- storage_due_bytes. MED-03's guard (0065) keeps a ready or refused file as it ended; the one change it now lets
-- through is that clearing, on a ready file, with nothing else about the row changed.
CREATE OR REPLACE FUNCTION tenant.guard_media() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'media_objects' THEN
    IF NOT EXISTS (
      SELECT 1 FROM tenant.media m
      WHERE m.tenant_id = NEW.tenant_id AND m.id = NEW.media_id AND m.status = 'processing'
    ) THEN
      RAISE EXCEPTION 'media % is not being processed', NEW.media_id
        USING ERRCODE = 'check_violation', CONSTRAINT = 'media_objects_while_processing';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'uploading' THEN
      RAISE EXCEPTION 'a media item starts out uploading'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'media_moves_forward';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.kind IS DISTINCT FROM OLD.kind
     OR NEW.purpose IS DISTINCT FROM OLD.purpose OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR (OLD.status IN ('ready', 'failed') AND NOT (
       OLD.status = 'ready' AND OLD.storage_due_bytes IS NOT NULL AND NEW.storage_due_bytes IS NULL
       AND (to_jsonb(NEW) - 'storage_due_bytes') = (to_jsonb(OLD) - 'storage_due_bytes')
     ))
     OR NOT (
       NEW.status = OLD.status
       OR (OLD.status = 'uploading' AND NEW.status IN ('processing', 'failed'))
       OR (OLD.status = 'processing' AND NEW.status IN ('ready', 'failed'))
     ) THEN
    RAISE EXCEPTION 'media % moves only forward, and is kept as it ended', OLD.id
      USING ERRCODE = 'check_violation', CONSTRAINT = 'media_moves_forward';
  END IF;
  RETURN NEW;
END $$;
