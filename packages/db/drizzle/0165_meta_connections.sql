-- FACEBOOK-CONNECT-PLAN FC-1 to FC-15, FC-40 (the owner, 2026-12-02): a shop's one connection to its own Facebook page,
-- made in Meta's window (Meta Business Extension), and the one-time states that window hands back. Kind: add -- two new
-- tables, empty, with their own keys and indexes, four new platform settings, and the privacy version the Facebook page
-- paragraph brings. Single-step add: nothing is moved or dropped. The previous release neither reads nor writes the
-- tables, and ignores the new setting keys; a rollback leaves rows nobody reads.
CREATE TABLE "control"."meta_connect_states" (
	"state" text PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "control"."meta_connections" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"external_business_id" text NOT NULL,
	"business_id" text,
	"page_id" text,
	"page_name" text,
	"page_picture_url" text,
	"pixel_id" text,
	"catalog_id" text,
	"product_feed_id" text,
	"token_sealed" "bytea",
	"scopes" text[] DEFAULT '{}'::text[] NOT NULL,
	"steps" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text NOT NULL,
	"ended_reason" text,
	"last_error" text,
	"fb_user_id" text,
	"connected_by" uuid,
	"connected_at" timestamp with time zone,
	"last_checked_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meta_connections_status_check" CHECK ("control"."meta_connections"."status" IN ('setting_up', 'active', 'ended', 'disconnected'))
);
--> statement-breakpoint
ALTER TABLE "control"."meta_connect_states" ADD CONSTRAINT "meta_connect_states_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "control"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "control"."meta_connections" ADD CONSTRAINT "meta_connections_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "control"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meta_connect_states_tenant_idx" ON "control"."meta_connect_states" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meta_connections_page_live_idx" ON "control"."meta_connections" USING btree ("page_id") WHERE "control"."meta_connections"."status" IN ('setting_up', 'active') AND "control"."meta_connections"."page_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "meta_connections_fb_user_idx" ON "control"."meta_connections" USING btree ("fb_user_id");

--> statement-breakpoint
-- Lytro's own tables, outside any shop's row-level security: the daily check and Meta's data-deletion request reach
-- every shop's connection.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON control.meta_connections TO lytronix_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON control.meta_connect_states TO lytronix_app;
  END IF;
END $$;
--> statement-breakpoint
-- reference-data: Lytro's Meta app (the owner's app, 1697608545401547), no Business Login configuration yet, and the
-- connect card shown only to the listed shops until Meta's review (FC-40, the owner: "YES"); new rows only.
INSERT INTO control.platform_settings (key, value, description) VALUES
  ('meta_app_id', '"1697608545401547"', 'Lytro''s Meta app ID for Facebook connect; empty switches connect off (FC-40).'),
  ('meta_login_config_id', '""', 'The Business Login configuration ID Meta Business Extension opens with; empty switches connect off (FC-40).'),
  ('meta_connect_visibility', '"listed"', 'Who sees Facebook connect: off, listed (only the shops below) or all (FC-40).'),
  ('meta_connect_shops', '[]', 'The shop links that see Facebook connect while it is listed (FC-40).')
ON CONFLICT (key) DO NOTHING;
--> statement-breakpoint
-- reference-data: privacy_version moves to 2026-12-03, the version with the Facebook page paragraph, so every account
-- created from now on records it; an earlier account keeps the version it accepted. As with 0151, after a rollback a
-- new account would record 2026-12-03 while that release's website shows 2026-11-25, its newest text.
UPDATE control.platform_settings SET value = '"2026-12-03"', updated_by = NULL, updated_at = now()
WHERE key = 'privacy_version';
