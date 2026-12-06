# Badge designs — save later, after sign-off

This file is a proposal. Do not run the SQL. Do not create the storage bucket. The badge builder on the preview site does not write to the database. When an organizer locks a design, their browser downloads two PNG files. The owner reviews that locked sample before any sticker is printed.

## What the page does today

The organizer picks one of three flavours. That choice sets a thin rim at the edge of the sticker, and they cannot change the rim colour:

| Flavour | Ring |
| --- | --- |
| Original | `#EA580C` |
| Berry | `#DC2626` |
| Sour | `#84CC16` |

Everything inside the rim is theirs. The fundraiser name curves along the top and the group name curves along the bottom, both upright. The logo fills the centre. They also choose the background, accent, text colour, and text outline. They can upload a PNG or JPG, or paste a website so the server can suggest a logo and colours. They have to tick “I have the right to use this logo.” before a design with a logo can be locked.

Locking builds two files and offers them as downloads:

- Print file: 1050×1050 PNG at 600 dpi. The die-cut circle is 990×990 pixels, which is 1.65 inches. The rim is 42 pixels (0.07 inch) on the finished sticker, and that same colour continues through an extra 30 pixels (0.05 inch) outside the circle so a slightly off cut still shows the flavour. Pixels outside the full circle are transparent. This is the file to drop into the PTCreate four-up (2×2) template for the Primera LX610 sheet.
- Preview file: the same picture at 350×350, for a quick look.

No prices and no dates are drawn on either file.

## What we would add later

One small table, `badge_designs`, plus one private storage bucket, `badge-designs`.

Each row is one locked design, linked to the organizer and, when the fundraiser already has a campaign, to that campaign. Drafts are not stored. The ring colour is not a column. The flavour is stored, and the app keeps deriving the ring from it, so a saved row cannot override the colour.

The row would keep the names, the inside colours, whether the outline is on, the exact rights sentence they ticked, and the time they ticked it. The two PNGs would live in the private bucket. The table would store their object paths, not the image bytes.

Reading and writing would stay on the server, with the service role key, the same way the other private tables work. Row level security would be on, with no access for the public keys. A later admin screen can show the owner the locked print file. The organizer’s browser would still not talk to the table directly.

The website address they paste would not be stored. The logo they picked is already part of the print PNG.

## SQL to review

Do not apply this until the owner says so.

```sql
-- Proposal only. Not applied.

create table public.badge_designs (
  badge_design_id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.organizers (organizer_id) on delete cascade,
  campaign_id uuid references public.campaigns (campaign_id) on delete set null,
  flavour text not null check (flavour in ('original', 'berry', 'sour')),
  fundraiser_name text not null check (char_length(btrim(fundraiser_name)) between 1 and 22),
  group_name text not null default '' check (char_length(group_name) <= 22),
  background_color text not null check (background_color ~ '^#[0-9A-F]{6}$'),
  accent_color text not null check (accent_color ~ '^#[0-9A-F]{6}$'),
  text_color text not null check (text_color ~ '^#[0-9A-F]{6}$'),
  text_outline boolean not null default true,
  has_logo boolean not null default false,
  logo_rights_text text,
  logo_rights_at timestamptz,
  print_object_path text,
  preview_object_path text,
  locked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (
    has_logo = false
    or (logo_rights_at is not null and logo_rights_text is not null)
  )
);

comment on table public.badge_designs is
  'One locked bag-sticker design. The ring colour is not stored; it is derived from flavour.';

comment on column public.badge_designs.flavour is
  'original, berry, or sour. Ring colours stay #EA580C, #DC2626, and #84CC16 in the app.';

alter table public.badge_designs enable row level security;

revoke all on table public.badge_designs from anon, authenticated, public;
grant select, insert, update, delete on table public.badge_designs to service_role;

create index badge_designs_organizer_idx on public.badge_designs (organizer_id, locked_at desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('badge-designs', 'badge-designs', false, 5242880, array['image/png'])
on conflict (id) do nothing;
```

The bucket is private. Storage already starts with no public policies, so the service role is the only way in. Do not add a public read policy.
