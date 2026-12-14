-- The product form v2, PF-08 (the owner approved 2026-12-15): an add-on (a modifier group's option, MNU-01) may show a
-- picture, one of the shop's ready images. Expand-only, one step: a nullable column every existing row reads as none,
-- so the release before this one, which never names it, reads and writes the table as it did.
ALTER TABLE "tenant"."modifier_options" ADD COLUMN "image_id" uuid;--> statement-breakpoint
-- ---------------------------------------------------------------------------------------------
-- Hand-written, as the swatch's picture is (0065): its key and its trigger are not expressible in Drizzle.
-- ---------------------------------------------------------------------------------------------

-- DAT-02: the picture is the shop's own; deleting the image clears it from the add-on, which stays. NOT VALID: every
-- existing row's is null, and new rows are checked from now on.
ALTER TABLE tenant.modifier_options ADD CONSTRAINT modifier_options_image_fk
  FOREIGN KEY (tenant_id, image_id) REFERENCES tenant.media (tenant_id, id) ON DELETE SET NULL (image_id) NOT VALID;
--> statement-breakpoint
-- MED-03: only a ready image of the shop's, never one still uploading, refused, or a video (0065's check).
CREATE TRIGGER modifier_options_image_ready BEFORE INSERT OR UPDATE OF image_id ON tenant.modifier_options
  FOR EACH ROW WHEN (NEW.image_id IS NOT NULL) EXECUTE FUNCTION tenant.check_attached_image('image_id');
