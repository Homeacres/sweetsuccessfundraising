# Badge names before a fundraiser goes live

This is a plan. Do not run the SQL. The badge builder on the preview site still only downloads files. It does not write to the database.

## Plan

- After a group is approved and the campaign exists, naming the three products is a required step. The fundraiser cannot take orders until Original, Berry, and Sour each have a locked name.
- What gets saved is those three names on the campaign. Each one is 1 to 22 characters. Rim colours are not saved. Original, Berry, and Sour stay the way the app tells the bags apart, and the rim colour still comes from the flavour in the app.
- The organizer’s browser does not write the names. The server checks them first and refuses candy brand names and inappropriate words, including close misspellings. All three names are saved together.
- The organizer can rename the three names until that campaign’s first order. After any order exists, even a pending one, the server refuses the rename. The order keeps the name that was copied onto it.
- That copy is already stored. `orders.line_items` is JSON, and each item has `display_name`, written when the order is placed. On project `iblzoubevkpurzmimguk`, all 9 orders that have line items include that key. `order_lines` has no name column. This migration does not add one.
- Parents and buyers then see those names wherever a product is listed: the shop and order page, the parent order list, the receipt page, the receipt email, and the cash-order email.
- A card payment uses the same custom name on the Stripe test checkout line. The app already refuses a live Stripe key. No new product has to be created in Stripe.
- The organizer’s dashboard shows the three names. If any name is missing, the shop stays closed and the “you’re live” email does not go out, even when the sale dates have started.
- The DEMO campaign, if that row exists, and any campaign whose name or link starts with “test”, get Team Crunch, Club Crunch, and Group Crunch when their names are still empty. This fill does not run on production, and it does not touch any other campaign. There is no DEMO row today. Three test campaigns would be filled.
- Sticker artwork is not stored in this step. The print files still download in the browser. Packing lists keep the internal product name so the rim can be matched to the bag. None of this SQL is applied until you approve it.

## SQL to review

Do not apply this until you say so.

The three columns start empty. Empty means the fundraiser is not live yet. The length checks only run once a name is filled in. The database does not keep a list of candy brands or blocked words. Before any save, the server must run `blockedBadgeFields` in `lib/badge/brand-names.ts` and `inappropriateInText` in `lib/badge/blocked-words.ts`, and refuse the write when a name is blocked. A rename is allowed only when `productNamesLocked` in `lib/badge/spec.ts` is false, which is when the campaign has no `orders` row yet.

Row security is turned on for `campaigns`. No public read policy is added. The shop already reads this table from the server, with the service role, which bypasses row security. The browser is not given a database key.

```sql
-- Proposal only. Not applied.

alter table public.campaigns
  add column original_product_name text,
  add column berry_product_name text,
  add column sour_product_name text;

alter table public.campaigns
  add constraint campaigns_original_product_name_len
    check (original_product_name is null or char_length(btrim(original_product_name)) between 1 and 22),
  add constraint campaigns_berry_product_name_len
    check (berry_product_name is null or char_length(btrim(berry_product_name)) between 1 and 22),
  add constraint campaigns_sour_product_name_len
    check (sour_product_name is null or char_length(btrim(sour_product_name)) between 1 and 22),
  add constraint campaigns_product_names_together
    check (
      (original_product_name is null and berry_product_name is null and sour_product_name is null)
      or (original_product_name is not null and berry_product_name is not null and sour_product_name is not null)
    );

comment on column public.campaigns.original_product_name is
  'Locked public name for the Original flavour. The rim colour is not stored.';
comment on column public.campaigns.berry_product_name is
  'Locked public name for the Berry flavour. The rim colour is not stored.';
comment on column public.campaigns.sour_product_name is
  'Locked public name for the Sour flavour. The rim colour is not stored.';

alter table public.campaigns enable row level security;

-- Snapshot: do not add a display_name column.
-- public.orders.line_items (jsonb) already stores display_name on each item
-- at insert time (lib/checkout.ts). public.order_lines has no name column.
-- Checked read-only on iblzoubevkpurzmimguk: 9/9 orders with line items
-- have a display_name key, and 0 have a name key.

-- Seed empty names for the DEMO campaign and test campaigns.
-- No-op when the row is missing. Skips production. Does not replace a name
-- that is already set, and does not touch any other campaign.
do $seed$
begin
  if coalesce(current_setting('app.env', true), '') = 'production' then
    return;
  end if;

  update public.campaigns
  set
    original_product_name = 'Team Crunch',
    berry_product_name = 'Club Crunch',
    sour_product_name = 'Group Crunch'
  where original_product_name is null
    and berry_product_name is null
    and sour_product_name is null
    and (
      lower(btrim(campaign_name)) = 'demo'
      or lower(btrim(team_slug)) = 'demo'
      or campaign_name ilike 'test%'
      or team_slug ilike 'test-%'
    );
end
$seed$;
```

## Rollback

Do not run this until you say so. It removes only the three name columns and their checks. It leaves row security as it is.

```sql
-- Proposal only. Not applied.

alter table public.campaigns
  drop constraint if exists campaigns_product_names_together,
  drop constraint if exists campaigns_original_product_name_len,
  drop constraint if exists campaigns_berry_product_name_len,
  drop constraint if exists campaigns_sour_product_name_len;

alter table public.campaigns
  drop column if exists original_product_name,
  drop column if exists berry_product_name,
  drop column if exists sour_product_name;
```

## Stripe test checkout

Yes. A test-mode Checkout Session can show a custom line name. The app already sends `line_items[].price_data.product_data.name` in `lib/checkout.ts`, and `assertStripeTestKey` rejects any secret that does not start with `sk_test_`. Stripe treats that name as display text for the session. A locked name of at most 22 characters fits. The Stripe Dashboard does not need a new product. Today a card order is one line titled with the campaign name, not one line per flavour. The later code change would put each locked name on that test-mode line.

## Route design

`POST /api/badge/names` already refuses a candy brand (`code: "brand"`) and an inappropriate word (`code: "inappropriate"`). It does not write yet.

When saving is added, the same route does this, in order:

1. Refuse a brand name or an inappropriate word, as it does now.
2. Count `orders` for that campaign. If `productNamesLocked(orderCount)` is true, return `409` with `code: "rename_locked"` and do not write. Pending orders count. The first order locks the names.
3. Otherwise save the three columns together.

## Code to change later

The inappropriate-word check is already in the builder and on `POST /api/badge/names`. The name columns are not written yet. These are the files a later change would touch, after this SQL is approved and applied.

Save the names and block go-live:

- `components/BadgeBuilder.tsx` — locking the design sends the three names to the server. The brand and inappropriate-word messages are already shown here.
- `app/o/badge/page.tsx` — the builder becomes a step on the organizer’s campaign, after approval.
- `app/api/badge/names/route.ts` — keeps both text checks, then writes the three columns only when the campaign has no orders.
- `lib/badge/brand-names.ts` — the candy-brand list.
- `lib/badge/blocked-words.ts` — the inappropriate-word list. Matching is shared with the brand list in `lib/badge/near-text.ts`.
- `lib/badge/spec.ts` — the lock rules, including `productNamesLocked`.
- `lib/applications.ts` — a new campaign is still created at approval, with the three name columns left empty.
- `lib/flow-mail.ts` — after the sale window is agreed, the organizer is sent to name the products before orders open.
- `lib/checkout.ts` — `sellingError` refuses orders while any of the three names is empty. It already writes `display_name` into `orders.line_items` at purchase. That value becomes the locked name. No new order column.
- `lib/flow-run.ts` — the live email waits until the three names are saved.
- `lib/email/flow-copy.ts` — the “you’re live” note is the one that must wait.
- `app/o/dashboard/[token]/page.tsx` and `components/FlowScreens.tsx` — the dashboard shows the three names and that orders are closed until they are locked.

Show the names to parents and buyers:

- `lib/catalog.ts` — the shop title for each flavour comes from the campaign columns. `sport_product_names` stays the fallback only until a campaign has locked names.
- `lib/public-names.ts` — the cart line, the receipt label, and the Stripe line name use the locked name.
- `components/Shop.tsx` and `components/CampaignShop.tsx` — the order page.
- `app/t/[teamSlug]/page.tsx`, `app/t/[teamSlug]/[playerSlug]/page.tsx`, and `app/s/[shareToken]/page.tsx` — they load that shop.
- `app/p/ledger/[parentToken]/page.tsx` — the parent order list and ledger. It already prints `line_items.display_name`.
- `app/l/[parentToken]/page.tsx` — the parent leaderboard. It does not list products today.
- `app/checkout/success/page.tsx` — the card confirmation. It shows the total and bag count today, not each name.
- `app/r/[receiptToken]/page.tsx` — the receipt page.
- `lib/fulfill.ts` and `lib/email/copy.ts` — the card receipt email.
- `lib/cash-receipt-mail.ts` — the cash-order email.

Leave the internal packing name alone:

- `lib/pick-list.ts` and `app/admin/campaigns/[campaignId]/page.tsx` — production totals and the pick list keep the internal product name so packers can match the rim. They do not switch to the public badge name in this plan.
