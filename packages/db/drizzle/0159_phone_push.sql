-- SELLER-APP-PLAN SA-8, SA-31 (Slice SA.1): the seller app's push token on each phone, held by the session that signed
-- the app in (an ended session takes it with it), and the photo a notification's push shows. Only additions: a new table
-- the previous release never reads, and a nullable column it doesn't select.
CREATE TABLE "control"."phone_push_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"session_id" uuid NOT NULL,
	"platform" text DEFAULT 'android' NOT NULL,
	"app_version" text,
	"failures" integer DEFAULT 0 NOT NULL,
	"last_pushed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "phone_push_tokens_token_unique" UNIQUE("token"),
	CONSTRAINT "phone_push_tokens_platform_check" CHECK ("control"."phone_push_tokens"."platform" IN ('android'))
);
--> statement-breakpoint
ALTER TABLE "tenant"."notifications" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "control"."phone_push_tokens" ADD CONSTRAINT "phone_push_tokens_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "control"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "phone_push_tokens_session_idx" ON "control"."phone_push_tokens" USING btree ("session_id");
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON control.phone_push_tokens TO lytronix_app;
  END IF;
END $$;
--> statement-breakpoint
-- reference-data: the oldest seller app version served (SA-16), 1.0.0 until the operator raises it; a new row only.
INSERT INTO control.platform_settings (key, value, description) VALUES
  ('seller_app_min_version', '"1.0.0"', 'The oldest seller app version still served, as 1.2.3; an older app shows only its Update screen (SA-16).')
ON CONFLICT (key) DO NOTHING;
