import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminNav } from "@/components/AdminNav";
import { DeclineWizard } from "@/components/DeclineWizard";
import { isAdminRequest } from "@/lib/admin-auth";
import { declineReplyTo } from "@/lib/decline-email";
import { supabaseDeclineRepo } from "@/lib/decline-application";
import { appUrl } from "@/lib/env";

export const metadata = { title: "Decline application", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function resultCopy(result: string, why: string, failed: string): string {
  if (result === "sent") {
    return process.env.VERCEL_ENV === "production"
      ? "Decline saved. The email was sent."
      : "Decline saved. The email was sent to delivered@resend.dev.";
  }
  if (result === "skipped" && why === "already_sent") {
    return "Decline saved. No second email was sent. This organizer already has a decline email.";
  }
  if (result === "skipped" && why === "unsubscribed") {
    return "Decline saved. No email was sent because this organizer is unsubscribed.";
  }
  if (result === "failed") return failed || "Decline saved. The email could not be sent.";
  return "";
}

export default async function DeclineApplicationPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizerId: string }>;
  searchParams: Promise<{ result?: string; why?: string; error?: string; failed?: string }>;
}) {
  if (!(await isAdminRequest())) redirect("/admin/login");
  const { organizerId } = await params;
  const query = await searchParams;
  const org = await supabaseDeclineRepo().organizer(organizerId);
  if (!org) notFound();
  const groupName = org.organizationName?.trim() || "your group";
  const message = resultCopy(query.result || "", query.why || "", query.failed || "");
  const error = (query.error || "").slice(0, 200);

  return (
    <main className="page wrap">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }} className="no-print">
        <h1>Decline</h1>
        <form action="/api/admin/logout" method="post"><button className="btn btn-ghost" type="submit">Sign out</button></form>
      </div>
      <AdminNav />
      <p className="muted">{org.firstName} · {groupName}</p>
      {error ? <p className="alert error" role="alert">{error}</p> : null}
      {message ? <p className="alert" role="status">{message}</p> : (
        <DeclineWizard
          organizerId={organizerId}
          firstName={org.firstName}
          groupName={groupName}
          waitlistUrl={appUrl()}
          replyTo={declineReplyTo()}
          previewInbox={process.env.VERCEL_ENV === "production" ? null : "delivered@resend.dev"}
        />
      )}
      <p style={{ marginTop: 16 }}><Link href="/admin/applications">Back to applications</Link></p>
    </main>
  );
}
