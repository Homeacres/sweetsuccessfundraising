import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/admin-auth";
import { approveAppliedOrganizer, supabaseApplicationRepo } from "@/lib/applications";
import { formatUserDate } from "@/lib/dates";
import { sendApprovedPack } from "@/lib/flow-mail";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ organizerId: string }> }) {
  if (!(await isAdminRequest())) return new Response("Unauthorized", { status: 401 });
  const { organizerId } = await context.params;
  const form = await request.formData();
  const startDate = String(form.get("start_date") || "");
  const endDate = String(form.get("end_date") || "");
  const result = await approveAppliedOrganizer(supabaseApplicationRepo(), {
    organizerId,
    startDate,
    endDate,
  });
  if (!result.ok) redirect(`/admin/applications?error=${encodeURIComponent(result.error)}`);
  const startLabel = formatUserDate(startDate);
  const endLabel = formatUserDate(endDate);
  await sendApprovedPack(organizerId, startLabel && endLabel ? `${startLabel} to ${endLabel}` : "your dates");
  redirect(`/admin/campaigns/${result.campaignId}`);
}
