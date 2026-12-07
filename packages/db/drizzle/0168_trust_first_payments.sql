-- TRUST-FIRST-PAYMENTS (the owner, 2026-12-07): a plan or add-on a shop pays Lytro for by a method on the listener or
-- manual way turns on when the seller types the TrxID; the check that follows only confirms it, and a rejection puts the
-- shop back as it stood.
-- Kind: add -- four new nullable columns on control.plan_payments (when it was trusted, what it changed, when its check
-- settled it, the listener's 15-minute flag), one on control.tenants (when Lytro turned trust back on for the shop), a
-- guard trigger, and two new platform settings. Single-step add: nothing is moved, narrowed or dropped, and no enum value
-- is added.
-- Rollback: the previous release ignores the new columns and settings. Its only danger is settling a payment it doesn't
-- know was trusted: approving it would turn the plan on a second time (a renewal's months twice), rejecting it would leave
-- the plan on. The trigger below refuses either -- a trusted payment's status may become verified or rejected only in the
-- update that also sets trust_settled_at, which only this release writes -- so during a rollback such a payment waits for
-- this release again, and nothing is applied twice.
ALTER TABLE "control"."tenants" ADD COLUMN "trust_restored_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "control"."plan_payments" ADD COLUMN "trusted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "control"."plan_payments" ADD COLUMN "trust" jsonb;--> statement-breakpoint
ALTER TABLE "control"."plan_payments" ADD COLUMN "trust_settled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "control"."plan_payments" ADD COLUMN "sms_missing_at" timestamp with time zone;--> statement-breakpoint
CREATE OR REPLACE FUNCTION control.plan_payments_trust_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.trusted_at IS NOT NULL
     AND OLD.trust_settled_at IS NULL
     AND NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('verified', 'rejected')
     AND NEW.trust_settled_at IS NULL THEN
    RAISE EXCEPTION 'a payment turned on before its check is settled only by a release that knows it was'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER plan_payments_trust_guard
  BEFORE UPDATE ON control.plan_payments
  FOR EACH ROW EXECUTE FUNCTION control.plan_payments_trust_guard();--> statement-breakpoint
-- reference-data: trust first on (TF-D1), and the day it started, today, so only rejections from now on take a shop's
-- trust away (TF-D6); new rows only.
INSERT INTO control.platform_settings (key, value, description) VALUES
  ('trust_first_payments', 'true', 'Whether a plan or add-on paid by a method on the listener or manual way turns on when the TrxID is typed (TF-D1).'),
  ('trust_first_since', to_jsonb(to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), 'The day trust first started: only rejections from then on take a shop''s trust away (TF-D6).')
ON CONFLICT (key) DO NOTHING;
