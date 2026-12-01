CREATE TABLE "control"."shop_visit_days" (
	"tenant_id" uuid NOT NULL,
	"day" date NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"views_home" integer DEFAULT 0 NOT NULL,
	"views_product" integer DEFAULT 0 NOT NULL,
	"views_landing" integer DEFAULT 0 NOT NULL,
	"views_category" integer DEFAULT 0 NOT NULL,
	"views_offers" integer DEFAULT 0 NOT NULL,
	"views_search" integer DEFAULT 0 NOT NULL,
	"views_other" integer DEFAULT 0 NOT NULL,
	"from_facebook" integer DEFAULT 0 NOT NULL,
	"from_messenger" integer DEFAULT 0 NOT NULL,
	"from_instagram" integer DEFAULT 0 NOT NULL,
	"from_whatsapp" integer DEFAULT 0 NOT NULL,
	"from_google" integer DEFAULT 0 NOT NULL,
	"from_copied" integer DEFAULT 0 NOT NULL,
	"from_direct" integer DEFAULT 0 NOT NULL,
	"from_other" integer DEFAULT 0 NOT NULL,
	"people" integer DEFAULT 0 NOT NULL,
	"people_7d" integer DEFAULT 0 NOT NULL,
	"facebook_previews" integer DEFAULT 0 NOT NULL,
	"last_visit_at" timestamp with time zone,
	"last_preview_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shop_visit_days_tenant_id_day_pk" PRIMARY KEY("tenant_id","day")
);
--> statement-breakpoint
CREATE TABLE "control"."shop_visit_products" (
	"tenant_id" uuid NOT NULL,
	"day" date NOT NULL,
	"product_id" uuid NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "shop_visit_products_tenant_id_day_product_id_pk" PRIMARY KEY("tenant_id","day","product_id")
);
--> statement-breakpoint
ALTER TABLE "control"."shop_visit_days" ADD CONSTRAINT "shop_visit_days_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "control"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "control"."shop_visit_products" ADD CONSTRAINT "shop_visit_products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "control"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shop_visit_days_day_idx" ON "control"."shop_visit_days" USING btree ("day");--> statement-breakpoint
CREATE INDEX "shop_visit_products_day_idx" ON "control"."shop_visit_products" USING btree ("day");--> statement-breakpoint
-- VISIT-COUNTER-PLAN VC-5: the app role adds the hourly flush's counts, reads them for the console, and deletes the
-- rows past their 90 days.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON control.shop_visit_days, control.shop_visit_products TO lytronix_app;
  END IF;
END $$;
