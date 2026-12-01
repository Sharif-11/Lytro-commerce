-- ONBOARDING-FLOW-DESIGN §7.2 (the owner, 2026-11-30): a shopper writes their address and chooses inside or outside
-- in place of a district and thana, so a delivery order holds the thana or the zone it was priced with. Kind: change
-- existing -- the delivery branch of orders_fulfilment_check widened from a thana to a thana or a zone. NOT VALID and
-- no VALIDATE: a wider rule can't fail an old row, and every old delivery has its thana. The previous release reads
-- an order with no thana (its takeaways have none) and never writes one.
ALTER TABLE "tenant"."orders" DROP CONSTRAINT "orders_fulfilment_check";--> statement-breakpoint
ALTER TABLE "tenant"."orders" ADD CONSTRAINT "orders_fulfilment_check" CHECK (CASE "tenant"."orders"."fulfilment_type"
        WHEN 'delivery' THEN ("tenant"."orders"."customer_erased_at" IS NOT NULL OR ("tenant"."orders"."customer_name" IS NOT NULL
          AND "tenant"."orders"."customer_phone" IS NOT NULL AND "tenant"."orders"."delivery_address" IS NOT NULL))
          AND ("tenant"."orders"."location_id" IS NOT NULL OR "tenant"."orders"."delivery_zone_id" IS NOT NULL) AND "tenant"."orders"."table_ref" IS NULL
        WHEN 'takeaway' THEN ("tenant"."orders"."customer_erased_at" IS NOT NULL OR ("tenant"."orders"."customer_name" IS NOT NULL
          AND "tenant"."orders"."customer_phone" IS NOT NULL))
          AND "tenant"."orders"."location_id" IS NULL AND "tenant"."orders"."delivery_address" IS NULL AND "tenant"."orders"."table_ref" IS NULL
        ELSE "tenant"."orders"."table_ref" IS NOT NULL AND "tenant"."orders"."location_id" IS NULL AND "tenant"."orders"."delivery_address" IS NULL
      END) NOT VALID;
