-- FACEBOOK-CONNECT-PLAN FC-20 to FC-83, §7 (the owner, 2026-12-02): products from a shop's own Facebook page posts.
-- Kind: add -- three new tables, empty: the shop's imports and one record per Facebook post (tenant.facebook_import_runs,
-- tenant.facebook_posts, held to their shop by row-level security), and Lytro's own record of each AI read with its
-- real cost and what the shop was charged (control.ai_import_calls); eight new platform settings for the AI import;
-- and the privacy version with the Gemini sentence. Single-step add: nothing is moved or dropped. Kinds are text with a
-- CHECK, and the balance charge uses the existing `ai` ledger kind, so no enum value is added. The previous release
-- neither reads nor writes the tables and ignores the new setting keys; a rollback leaves rows nobody reads.
CREATE TABLE "control"."ai_import_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"run_id" uuid,
	"fb_post_id" text NOT NULL,
	"model" text NOT NULL,
	"prompt_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"thinking_tokens" integer DEFAULT 0 NOT NULL,
	"cost_usd" numeric(14, 8) NOT NULL,
	"usd_rate_bdt" numeric(10, 4) NOT NULL,
	"cost_bdt" numeric(14, 4) NOT NULL,
	"charged_bdt" numeric(12, 2) NOT NULL,
	"charged_from" text NOT NULL,
	"ledger_entry_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_import_calls_charged_from_check" CHECK ("control"."ai_import_calls"."charged_from" IN ('allowance', 'balance', 'trial', 'free_retry', 'reused', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "tenant"."facebook_import_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"started_by" uuid,
	"period_days" integer NOT NULL,
	"auto_publish" boolean NOT NULL,
	"status" text NOT NULL,
	"paused_reason" text,
	"without_ai" boolean DEFAULT false NOT NULL,
	"counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"undone_at" timestamp with time zone,
	CONSTRAINT "facebook_import_runs_status_check" CHECK ("tenant"."facebook_import_runs"."status" IN ('running', 'paused', 'stopped', 'done', 'undone'))
);
--> statement-breakpoint
CREATE TABLE "tenant"."facebook_posts" (
	"tenant_id" uuid NOT NULL,
	"fb_post_id" text NOT NULL,
	"run_id" uuid,
	"status" text NOT NULL,
	"skip_reason" text,
	"draft_reason" text,
	"product_id" uuid,
	"post_created_at" timestamp with time zone,
	"message" text,
	"permalink" text,
	"media_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"video_media_id" uuid,
	"text_hash" text,
	"photo_fingerprints" text[] DEFAULT '{}'::text[] NOT NULL,
	"ai_result" jsonb,
	"ai_model" text,
	"ai_read_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "facebook_posts_pkey" PRIMARY KEY("tenant_id","fb_post_id"),
	CONSTRAINT "facebook_posts_status_check" CHECK ("tenant"."facebook_posts"."status" IN ('new', 'reading', 'imported', 'draft', 'skipped', 'duplicate', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "control"."ai_import_calls" ADD CONSTRAINT "ai_import_calls_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "control"."tenants"("id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
CREATE INDEX "ai_import_calls_created_idx" ON "control"."ai_import_calls" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ai_import_calls_tenant_idx" ON "control"."ai_import_calls" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "facebook_import_runs_tenant_idx" ON "tenant"."facebook_import_runs" USING btree ("tenant_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "facebook_import_runs_one_open_idx" ON "tenant"."facebook_import_runs" USING btree ("tenant_id") WHERE "tenant"."facebook_import_runs"."status" IN ('running', 'paused', 'stopped');--> statement-breakpoint
CREATE INDEX "facebook_posts_run_idx" ON "tenant"."facebook_posts" USING btree ("tenant_id","run_id");--> statement-breakpoint
CREATE INDEX "facebook_posts_product_idx" ON "tenant"."facebook_posts" USING btree ("tenant_id","product_id");
--> statement-breakpoint
ALTER TABLE tenant.facebook_import_runs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenant.facebook_import_runs FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON tenant.facebook_import_runs USING (tenant_id = tenant.current_tenant_id())
  WITH CHECK (tenant_id = tenant.current_tenant_id());
--> statement-breakpoint
ALTER TABLE tenant.facebook_posts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenant.facebook_posts FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON tenant.facebook_posts USING (tenant_id = tenant.current_tenant_id())
  WITH CHECK (tenant_id = tenant.current_tenant_id());
--> statement-breakpoint
-- The shop's own tables in its context; Lytro's own AI read record outside any shop's row-level security, for the cap
-- (every shop together) and the console's spend report.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON tenant.facebook_import_runs, tenant.facebook_posts TO lytronix_app;
    GRANT SELECT, INSERT ON control.ai_import_calls TO lytronix_app;
  END IF;
END $$;
--> statement-breakpoint
-- reference-data: the AI import's settings as the console's sketch has them (FC-42, FC-61, FC-65): on, Gemini's pinned
-- model, Gemini's published rates, ৳120 a dollar, ৳0.50 a post, Lytro's cap $20 a month; new rows only.
INSERT INTO control.platform_settings (key, value, description) VALUES
  ('ai_import_enabled', 'true', 'Whether the AI reads Facebook posts on import; off, the free rules read them (FC-42).'),
  ('ai_import_provider', '"gemini"', 'The AI that reads Facebook posts on import (FC-42).'),
  ('ai_import_model', '"gemini-3.5-flash-lite"', 'The pinned model that reads Facebook posts on import (FC-42).'),
  ('ai_import_usd_per_million_in', '0.3', 'The AI''s price per million input tokens, in US dollars, for Lytro''s own cost report (FC-60).'),
  ('ai_import_usd_per_million_out', '2.5', 'The AI''s price per million output tokens (thinking included), in US dollars (FC-60).'),
  ('ai_import_bdt_per_usd', '120', 'Taka per US dollar, for the AI cost report (FC-60).'),
  ('ai_import_price_bdt', '0.5', 'What a seller pays for each Facebook post the AI reads, in taka (FC-61).'),
  ('ai_import_monthly_cap_usd', '20', 'Lytro''s monthly cap on AI import spend for every shop together, in US dollars; past it the rules read (FC-65).')
ON CONFLICT (key) DO NOTHING;
--> statement-breakpoint
-- reference-data: privacy_version moves to 2026-12-04, the version with the Gemini sentence for imported posts (§8, the
-- owner: "approved"), so every account created from now on records it; an earlier account keeps the version it
-- accepted. As with 0165, after a rollback a new account would record 2026-12-04 while that release's website shows
-- 2026-12-03, its newest text.
UPDATE control.platform_settings SET value = '"2026-12-04"', updated_by = NULL, updated_at = now()
WHERE key = 'privacy_version';
