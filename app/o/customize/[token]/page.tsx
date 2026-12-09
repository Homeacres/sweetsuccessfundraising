import { notFound } from "next/navigation";
import { BadgeBuilder } from "@/components/BadgeBuilder";
import { flavourForSort, type FlavourBand } from "@/components/product-photos";
import { BADGE_COPY } from "@/lib/badge/copy";
import { supabaseConfigured } from "@/lib/env";
import { organizerActionSecret, signOrganizerAction, verifyOrganizerAction } from "@/lib/organizer-token";
import { productNamesLocked } from "@/lib/badge/spec";
import { HOUSE_CANDY_NAME, customerCandyName } from "@/lib/team-labels";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Name your fundraiser", robots: { index: false, follow: false } };

const ERRORS: Record<string, string> = {
  empty: "Enter a name for each candy.",
  long: "Each name can be at most 22 characters.",
  brand: "Use your own name. Candy brand names are not allowed.",
  inappropriate: "Choose a different name.",
  missing: "This fundraiser is not approved yet.",
};

export default async function CustomizePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  if (process.env.VERCEL_ENV === "production") notFound();
  const { token } = await params;
  const query = await searchParams;
  const secret = organizerActionSecret();
  const parsed = secret ? verifyOrganizerAction(token, "customize", secret) : null;
  if (!parsed || !supabaseConfigured()) {
    return <main className="page wrap"><h1>This link is not valid</h1></main>;
  }

  const db = supabaseAdmin();
  const { data: campaign, error } = await db
    .from("campaigns")
    .select("campaign_id, campaign_name, product_names")
    .eq("organizer_id", parsed.organizerId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!campaign) {
    return (
      <main className="page wrap">
        <h1>Name your fundraiser</h1>
        <p>This step opens after your group is approved.</p>
      </main>
    );
  }
  const { count: orderCount, error: orderError } = await db
    .from("orders")
    .select("order_id", { count: "exact", head: true })
    .eq("campaign_id", campaign.campaign_id);
  if (orderError) throw orderError;
  const badgeLocked = productNamesLocked(orderCount ?? 0);

  const { data: products, error: productError } = await db
    .from("products")
    .select("product_id, sort_order")
    .eq("is_active", true)
    .order("sort_order");
  if (productError) throw productError;
  const candies = (products ?? []).flatMap((product) => {
    const flavour = flavourForSort(product.sort_order);
    if (!flavour) return [];
    return [{ productId: product.product_id, flavour, house: HOUSE_CANDY_NAME[flavour] }];
  });
  const startingNames = {
    original: customerCandyName(campaign.product_names, idFor(candies, "original"), "original"),
    berry: customerCandyName(campaign.product_names, idFor(candies, "berry"), "berry"),
    sour: customerCandyName(campaign.product_names, idFor(candies, "sour"), "sour"),
  };
  const dashboard = `/o/dashboard/${signOrganizerAction(parsed.organizerId, "dashboard", secret!)}`;
  const roster = `/o/roster/${signOrganizerAction(parsed.organizerId, "roster", secret!)}`;
  const note = query.error ? ERRORS[query.error] || "Those names could not be saved." : null;

  return (
    <main className="page wrap">
      <p className="kicker">Fundraiser setup</p>
      <h1>Make {campaign.campaign_name} yours</h1>
      <p className="sub">Names and the badge are labels. Orders, packing, and pricing still use the same candy.</p>
      {note ? <div className="alert error" role="alert">{note}</div> : null}
      {query.saved ? <div className="alert" role="status">Candy names saved.</div> : null}

      <section className="panel">
        <h2>1. Name each candy</h2>
        <p className="muted">These start as Original, Berry, and Sour. Berry and Sour stay sold out. The name is only what supporters see.</p>
        <form method="post" action="/api/o/customize">
          <input type="hidden" name="token" value={token} />
          {candies.map((candy) => (
            <div key={candy.productId}>
              <label htmlFor={`candy-${candy.productId}`}>{candy.house}</label>
              <input
                id={`candy-${candy.productId}`}
                name={`candy_${candy.productId}`}
                maxLength={22}
                required
                defaultValue={customerCandyName(campaign.product_names, candy.productId, candy.flavour)}
              />
            </div>
          ))}
          <button className="btn btn-navy" type="submit">Save names</button>
        </form>
      </section>

      <section style={{ marginTop: 22 }}>
        <h2>2. Design the team badge</h2>
        <p className="muted">Lock the design to save the badge supporters see. The print files still download to your device.</p>
        <BadgeBuilder startingNames={startingNames} campaignToken={token} orderLocked={badgeLocked} />
      </section>

      <section className="panel" style={{ marginTop: 22 }}>
        <h2>Next</h2>
        <p>Share participant links when the names look right.</p>
        <p><a className="btn btn-navy" href={roster}>Share participant links</a></p>
        <p><a href={dashboard}>Open your team dashboard</a></p>
      </section>
    </main>
  );
}

function idFor(candies: { productId: string; flavour: FlavourBand }[], flavour: FlavourBand): string {
  return candies.find((candy) => candy.flavour === flavour)?.productId ?? flavour;
}
