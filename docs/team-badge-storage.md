# Team badge preview

`campaigns.badge_preview` is applied. The matching file is `supabase/migrations/20261209120000_campaign_badge_preview.sql`.

When an organizer locks the design on `/o/customize/[token]`, the browser sends a PNG data URL of about 512 pixels. The server keeps it only when it is `data:image/png;base64`, the bytes decode as a PNG, and the file is at most 200 KB. The shop shows that picture in an image tag. An empty value stays the initials circle.

The first order freezes the preview. A later save returns 409 `rename_locked`, and the customize page shows the locked message.

## Rollback

Do not run this unless the column should be removed.

```sql
alter table public.campaigns
  drop column if exists badge_preview;
```
