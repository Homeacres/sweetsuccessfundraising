import { redirect } from "next/navigation";
import { isAdminRequest } from "@/lib/admin-auth";
import { declineApplication, sendDeclineEmail, supabaseDeclineRepo } from "@/lib/decline-application";
import { appUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ organizerId: string }> }) {
  if (!(await isAdminRequest())) return new Response("Unauthorized", { status: 401 });
  const { organizerId } = await context.params;
  const form = await request.formData();
  const back = `/admin/applications/${organizerId}/decline`;
  let result;
  try {
    result = await declineApplication(supabaseDeclineRepo(), {
      organizerId,
      reason: String(form.get("reason") ?? ""),
      note: String(form.get("note") ?? ""),
      waitlistUrl: appUrl(),
    }, sendDeclineEmail);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not mark declined";
    redirect(`${back}?error=${encodeURIComponent(message.slice(0, 180))}`);
  }
  if (!result.ok) redirect(`${back}?error=${encodeURIComponent(result.error)}`);
  if (result.email === "sent") redirect(`${back}?result=sent`);
  if (result.email === "failed") redirect(`${back}?result=failed&failed=${encodeURIComponent(result.message.slice(0, 180))}`);
  redirect(`${back}?result=skipped&why=${result.reason}`);
}
