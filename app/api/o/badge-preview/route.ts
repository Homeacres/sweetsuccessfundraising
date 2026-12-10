import { decideBadgePreview } from "@/lib/badge-preview";
import { supabaseConfigured } from "@/lib/env";
import { organizerActionSecret, verifyOrganizerAction } from "@/lib/organizer-token";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV === "production") return new Response(null, { status: 404 });
  if (!supabaseConfigured()) return Response.json({ ok: false, code: "unavailable" }, { status: 503 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, code: "invalid" }, { status: 400 });
  }
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const token = typeof record?.token === "string" ? record.token : "";
  const secret = organizerActionSecret();
  const parsed = secret ? verifyOrganizerAction(token, "customize", secret) : null;
  if (!parsed) return Response.json({ ok: false, code: "invalid" }, { status: 400 });

  const db = supabaseAdmin();
  const { data: campaign, error: campaignError } = await db
    .from("campaigns")
    .select("campaign_id")
    .eq("organizer_id", parsed.organizerId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (campaignError) throw campaignError;
  if (!campaign) return Response.json({ ok: false, code: "invalid" }, { status: 400 });

  const { count, error: countError } = await db
    .from("orders")
    .select("order_id", { count: "exact", head: true })
    .eq("campaign_id", campaign.campaign_id);
  if (countError) throw countError;

  const decision = decideBadgePreview(count ?? 0, record?.preview);
  if (!decision.ok) return Response.json({ ok: false, code: decision.code }, { status: decision.status });

  const { error } = await db.from("campaigns").update({ badge_preview: decision.dataUrl }).eq("campaign_id", campaign.campaign_id);
  if (error) throw error;
  return Response.json({ ok: true });
}
