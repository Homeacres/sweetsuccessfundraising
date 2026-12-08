# Saving the team badge

This is a plan. Do not run the SQL.

The badge builder on `/o/customize/[token]` draws the sticker in the browser and downloads the files. It does not write a table, a column, or a file bucket. There is nowhere to put the finished picture today.

Candy names are different. They already fit in `campaigns.product_names`. Each saved name is stored under that candy's product id. Older keys in the same object are left as they are. Supporters see the team name, or Original, Berry, or Sour when the team has not chosen one. Packing can show `Team name (house name)`. Pricing, inventory, and the real product do not change.

Until the sticker can be saved, the order page shows a round mark with the fundraiser's initials. That mark is not the print file.

## What to add later

One text column on `campaigns` is enough. After the organizer locks the design, the server saves the small preview picture in that column. The order page then shows that picture instead of the initials. No new table, no file bucket, and no new access rule. The shop already reads `campaigns` from the server.

```sql
-- Proposal only. Do not run.

alter table public.campaigns
  add column badge_preview text;

comment on column public.campaigns.badge_preview is
  'Saved team badge preview. A label only. Packing, pricing, and inventory do not read it.';
```

## Rollback

```sql
-- Proposal only. Do not run.

alter table public.campaigns
  drop column if exists badge_preview;
```
