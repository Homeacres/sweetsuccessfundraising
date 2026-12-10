import { flavourForSort } from "@/components/product-photos";
import { organizerActionSecret, verifyOrganizerAction } from "@/lib/organizer-token";
import { HOUSE_CANDY_NAME, mergeTeamCandyNames, parseTeamCandyName } from "@/lib/team-labels";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseConfigured } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(token: string, query: string): Response {
  return new Response(null, {
    status: 303,
    headers: { Location: `/o/customize/${encodeURIComponent(token)}?${query}` },
  });
}

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV === "production") return new Response(null, { status: 404 });
  if (!supabaseConfigured()) return new Response("Unavailable", { status: 503 });
  const form = await request.formData();
  const token = String(form.get("token") || "");
  const secret = organizerActionSecret();
  const parsed = secret ? verifyOrganizerAction(token, "customize", secret) : null;
  if (!parsed) return new Response("This link is not valid", { status: 400 });

  const db = supabaseAdmin();
  const { data: campaign, error: campaignError } = await db
    .from("campaigns")
    .select("campaign_id, product_names")
    .eq("organizer_id", parsed.organizerId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (campaignError) throw campaignError;
  if (!campaign) return back(token, "error=missing");

  const { data: products, error: productError } = await db
    .from("products")
    .select("product_id, sort_order")
    .eq("is_active", true)
    .order("sort_order");
  if (productError) throw productError;

  const labels: { productId: string; name: string }[] = [];
  for (const product of products ?? []) {
    const flavour = flavourForSort(product.sort_order);
    if (!flavour) continue;
    const raw = String(form.get(`candy_${product.product_id}`) ?? "");
    const parsedName = parseTeamCandyName(raw || HOUSE_CANDY_NAME[flavour]);
    if (!parsedName.ok) return back(token, `error=${parsedName.code}`);
    labels.push({ productId: product.product_id, name: parsedName.name });
  }
  if (!labels.length) return back(token, "error=missing");

  const product_names = mergeTeamCandyNames(campaign.product_names, labels);
  const { error } = await db.from("campaigns").update({ product_names }).eq("campaign_id", campaign.campaign_id);
  if (error) throw error;
  return back(token, "saved=1");
}
