-- Small-fixes batch 4 (2026-12-02).
-- 1. The setup sessions' operator link (0157) was added NOT VALID so its file took no long lock; every row has been
--    written through it since, so it is checked now, in a later file, as the migration rules ask.
ALTER TABLE "control"."sessions" VALIDATE CONSTRAINT "sessions_setup_operator_id_operator_accounts_id_fk";--> statement-breakpoint
-- reference-data: every shop type's new products start untracked (the owner, 2026-12-02: stock is counted only when the seller enters a count); products already made keep their tracking.
UPDATE "control"."business_type_presets" SET "default_not_tracked" = true;
