-- OPERATOR-CREATED-SHOPS-PLAN CS-13 (the owner, 2026-12-02: "i can create shop without seller's phone"): a shop Lytro
-- creates from the console may have no owner phone identity until its hand-over gives it one. Kind: relax -- the column
-- may be null; no row changes, and every existing shop keeps its identity. The previous release never writes null and
-- reads no shop that has one, since only this release creates a shop without a phone.
ALTER TABLE "control"."tenants" ALTER COLUMN "owner_identity_id" DROP NOT NULL;
