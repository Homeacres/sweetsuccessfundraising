-- Rollback for campaign_fulfillment_stages.
-- Drops the seven fulfillment columns on campaigns.
-- The enum values packing, shipped, and delivered cannot be removed from
-- campaign_status. They stay on the type and are unused after this rollback.

alter table public.campaigns
  drop column if exists packing_at,
  drop column if exists shipped_at,
  drop column if exists delivered_at,
  drop column if exists shipping_method,
  drop column if exists shipping_carrier,
  drop column if exists tracking_number,
  drop column if exists shipping_cost_cents;
