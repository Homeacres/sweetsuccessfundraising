-- Saved team badge preview. Applied on the shared project. This file matches that change.

alter table public.campaigns
  add column if not exists badge_preview text;

comment on column public.campaigns.badge_preview is
  'Saved team badge preview. A label only. Packing, pricing, and inventory do not read it.';
