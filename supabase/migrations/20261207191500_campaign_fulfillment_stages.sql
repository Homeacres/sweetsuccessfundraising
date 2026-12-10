-- Fulfillment after a campaign closes. Applied on the shared project as
-- campaign_fulfillment_stages. This file matches that change.
-- Enum order: applied, active, closed, packing, shipped, delivered, paid_out.

alter type campaign_status add value if not exists 'packing' after 'closed';
alter type campaign_status add value if not exists 'shipped' after 'packing';
alter type campaign_status add value if not exists 'delivered' after 'shipped';

alter table public.campaigns
  add column if not exists packing_at timestamptz,
  add column if not exists shipped_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists shipping_method text check (shipping_method in ('we_deliver', 'group_pickup', 'courier')),
  add column if not exists shipping_carrier text,
  add column if not exists tracking_number text,
  add column if not exists shipping_cost_cents integer check (shipping_cost_cents >= 0);
