-- PREPAID-PLAN §10.3 (the owner, 2026-12-03 / 2026-12-07): plans carry a monthly platform fee; a payment and its invoice
-- record the prepaid credits it gives; credits sit in two pots behind one total. Expand-only: text + CHECK, no new pg
-- enum value; every existing ledger row reads 'topup' and every tenant holds 0 prepaid credits.
ALTER TABLE "control"."plan_versions" ADD COLUMN "platform_fee" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "control"."plans" ADD COLUMN "platform_fee" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "control"."tenants" ADD COLUMN "prepaid_amount" numeric(12, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant"."balance_ledger" ADD COLUMN "pot" text DEFAULT 'topup' NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."invoices" ADD COLUMN "prepaid_credit" numeric(10, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."plan_payments" ADD COLUMN "prepaid_credit" numeric(10, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."tenants" ADD CONSTRAINT "tenants_prepaid_amount_check" CHECK ("control"."tenants"."prepaid_amount" >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "tenant"."balance_ledger" ADD CONSTRAINT "balance_ledger_pot_check" CHECK ("tenant"."balance_ledger"."pot" in ('topup','prepaid')) NOT VALID;
--> statement-breakpoint
-- PREPAID-PLAN §10.3: the ledger's insert trigger also moves the prepaid pot. balance_amount stays the total both pots
-- make, so a release that knows nothing of pots reads the same total; prepaid_amount moves only with an entry whose pot is
-- 'prepaid', and its CHECK (>= 0) refuses any entry that would take the prepaid pot below zero.
CREATE OR REPLACE FUNCTION tenant.apply_balance_entry() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  held numeric(12, 2);
  held_prepaid numeric(12, 2);
BEGIN
  SELECT t.balance_amount, t.prepaid_amount INTO held, held_prepaid
    FROM control.tenants t WHERE t.id = NEW.tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'tenant % does not exist', NEW.tenant_id
      USING ERRCODE = 'foreign_key_violation', CONSTRAINT = 'balance_ledger_tenant';
  END IF;
  NEW.balance_after := held + NEW.amount;
  IF NEW.pot = 'prepaid' THEN
    UPDATE control.tenants
      SET balance_amount = NEW.balance_after, prepaid_amount = held_prepaid + NEW.amount
      WHERE id = NEW.tenant_id;
  ELSE
    UPDATE control.tenants SET balance_amount = NEW.balance_after WHERE id = NEW.tenant_id;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
-- BAL-02, PREPAID-PLAN §10.3: neither the total nor the prepaid pot changes except through a ledger entry, for every role.
CREATE OR REPLACE FUNCTION control.guard_balance_amount() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;
  IF (TG_OP = 'INSERT' AND (NEW.balance_amount <> 0 OR NEW.prepaid_amount <> 0))
     OR (TG_OP = 'UPDATE' AND (NEW.balance_amount IS DISTINCT FROM OLD.balance_amount
                               OR NEW.prepaid_amount IS DISTINCT FROM OLD.prepaid_amount)) THEN
    RAISE EXCEPTION 'a balance changes only through a balance-ledger entry'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'tenants_balance_through_ledger';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
-- reference-data: terms_version moves to 2026-12-08 (PREPAID-PLAN §11, the owner approved the wording 2026-12-03):
-- credits and the two pots, the trial ending into the lapse ladder, no pay-as-you-go. Every account created from now on
-- records it; an earlier account keeps the version it accepted. After a rollback a new account would record 2026-12-08
-- while that release's website shows 2026-11-20, its newest text.
UPDATE control.platform_settings SET value = '"2026-12-08"', updated_by = NULL, updated_at = now()
WHERE key = 'terms_version';
