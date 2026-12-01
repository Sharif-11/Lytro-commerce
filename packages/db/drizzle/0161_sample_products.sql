-- ONBOARDING-FLOW-DESIGN §7.2, §7.3 (the owner, 2026-11-30): a shop's sample products in its seller's preview -- shown
-- from the day a new shop is made until the seller removes them, then removed for good. Kind: add -- one nullable column
-- on control.tenants; every shop made before it holds null, which shows no samples ("existing shops get none"). The
-- check is NOT VALID and needs no VALIDATE: every old row is null, which the rule allows. The previous release never
-- reads the column (its selects name their columns), so a 'shown' or 'removed' row is invisible to it.
ALTER TABLE "control"."tenants" ADD COLUMN "sample_products" text;--> statement-breakpoint
ALTER TABLE "control"."tenants" ADD CONSTRAINT "tenants_sample_products_check" CHECK ("control"."tenants"."sample_products" in ('shown','removed')) NOT VALID;
