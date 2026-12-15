-- LEG-01 (the owner, 2026-12-15: "change lytro.app to match the ad"): terms of service version 2026-12-15 says the
-- free trial is 3 days, as the trial_days setting already gives every new shop and the ads say. Nothing else changes
-- from 2026-12-08. Every account created from now on records it; an earlier account keeps the version it accepted.
-- reference-data: terms_version moves to the newest published version, as 0170 moved it to 2026-12-08.
-- The previous release reads the setting without checking it (only an operator's change is checked). After a
-- rollback a new account would record 2026-12-15 while that release's website shows 2026-12-08, its newest text.
UPDATE control.platform_settings SET value = '"2026-12-15"', updated_by = NULL, updated_at = now()
WHERE key = 'terms_version';
