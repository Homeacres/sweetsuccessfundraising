import { cronAuthorized } from "@/lib/admin-auth";
import { sendDueParentLinkEmails } from "@/lib/parent-link-mail";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result = await sendDueParentLinkEmails();
    return Response.json({ ok: true, sent: result.sent.length });
  } catch (error) {
    console.error("parent link cron failed", error instanceof Error ? error.message : "error");
    return Response.json({ error: "parent-links" }, { status: 500 });
  }
}
