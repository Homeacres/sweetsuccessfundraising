import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/admin-auth";
import { fulfillmentPatch, parseShipForm } from "@/lib/campaign-fulfillment";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ campaignId: string }> }) {
  if (!(await isAdminRequest())) return new Response("Unauthorized", { status: 401 });
  const { campaignId } = await context.params;
  const form = await request.formData();
  const parsed = parseShipForm({
    method: String(form.get("method") ?? ""),
    carrier: String(form.get("carrier") ?? ""),
    tracking: String(form.get("tracking") ?? ""),
    cost: String(form.get("cost") ?? ""),
  });
  if (!parsed.ok) redirect(`/admin/campaigns/${campaignId}?error=${parsed.error === "cost" ? "cost" : "ship"}`);
  const step = fulfillmentPatch("shipped", new Date().toISOString(), parsed.fields);
  if (!step) redirect(`/admin/campaigns/${campaignId}?error=step`);
  const { data, error } = await supabaseAdmin()
    .from("campaigns")
    .update(step.patch)
    .eq("campaign_id", campaignId)
    .eq("status", step.from)
    .is(step.stamp, null)
    .select("campaign_id");
  if (error || !data?.length) {
    console.error("mark shipped failed", error?.message ?? "not packing");
    redirect(`/admin/campaigns/${campaignId}?error=step`);
  }
  redirect(`/admin/campaigns/${campaignId}`);
}
