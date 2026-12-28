-- OVER-QUOTA-ORDERS-DESIGN OQ-D11 (approved by the owner 2026-12-22, answer 11): a plan's limits the operator lowers (a
-- newer version of the same plan) leave each shop on it what it held when that version reached it -- products, whole MB
-- and staff seats past each new limit, kept free; only past them do items and the renewal fee cost. Kind: add.
-- Single-step add: three columns with a constant default (no rewrite). The previous release never names them; a
-- rollback reads and writes the tenants table as before, and what the shops kept waits, unread, for the next release.
ALTER TABLE "control"."tenants" ADD COLUMN "kept_products" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."tenants" ADD COLUMN "kept_storage_mb" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "control"."tenants" ADD COLUMN "kept_seats" integer DEFAULT 0 NOT NULL;