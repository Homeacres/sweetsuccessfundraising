import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/admin-auth";
import { fulfillmentPatch } from "@/lib/campaign-fulfillment";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ campaignId: string }> }) {
  if (!(await isAdminRequest())) return new Response("Unauthorized", { status: 401 });
  const { campaignId } = await context.params;
  const step = fulfillmentPatch("delivered", new Date().toISOString());
  if (!step) redirect(`/admin/campaigns/${campaignId}?error=step`);
  const { data, error } = await supabaseAdmin()
    .from("campaigns")
    .update(step.patch)
    .eq("campaign_id", campaignId)
    .eq("status", step.from)
    .is(step.stamp, null)
    .select("campaign_id");
  if (error || !data?.length) {
    console.error("mark delivered failed", error?.message ?? "not shipped");
    redirect(`/admin/campaigns/${campaignId}?error=step`);
  }
  redirect(`/admin/campaigns/${campaignId}`);
}
