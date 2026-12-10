import { badgePreviewBytes } from "@/lib/badge-preview";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseConfigured } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CAMPAIGN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, context: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await context.params;
  if (!CAMPAIGN_ID.test(campaignId) || !supabaseConfigured()) return new Response(null, { status: 404 });
  const { data, error } = await supabaseAdmin().from("campaigns").select("badge_preview").eq("campaign_id", campaignId).maybeSingle();
  if (error) throw error;
  const bytes = badgePreviewBytes(data?.badge_preview);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=300" },
  });
}
