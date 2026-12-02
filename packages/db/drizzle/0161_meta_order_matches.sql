-- MORE-ORDERS-PLAN MO-1, MO-2 (the owner, 2026-12-01): what Meta matches a shopper's order by -- Meta's own cookies,
-- the shopper's hashed mark, their address and browser, the page -- kept from its placing while its shop sends server
-- events, so its later news (confirmed, delivered, cancelled) names the same buyer; each news claimed once. Kind: add --
-- one new table, empty, with its own key and index. Single-step add: nothing is moved or dropped. The previous release
-- neither reads nor writes it; a rollback leaves rows nobody reads, which go with their orders or the nightly clean-up.
CREATE TABLE "control"."meta_order_matches" (
	"tenant_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"fbp" text,
	"fbc" text,
	"external_id" text,
	"client_ip" text,
	"user_agent" text,
	"page_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_sent_at" timestamp with time zone,
	"delivered_sent_at" timestamp with time zone,
	"cancelled_sent_at" timestamp with time zone,
	CONSTRAINT "meta_order_matches_pkey" PRIMARY KEY("tenant_id","order_id")
);
--> statement-breakpoint
ALTER TABLE "control"."meta_order_matches" ADD CONSTRAINT "meta_order_matches_order_fk" FOREIGN KEY ("tenant_id","order_id") REFERENCES "tenant"."orders"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meta_order_matches_created_idx" ON "control"."meta_order_matches" USING btree ("created_at");
--> statement-breakpoint
-- Lytro's own table, outside any shop's row-level security (the nightly clean-up reaches every shop's rows): kept with
-- an order, its news claimed by an update, read by the sender, and gone after 45 days or with its order.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lytronix_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON control.meta_order_matches TO lytronix_app;
  END IF;
END $$;
