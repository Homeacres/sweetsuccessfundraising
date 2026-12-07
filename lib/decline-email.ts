/** No public area-waitlist page exists. Out-of-area people join from the home page. */
export const AREA_WAITLIST_PATH = "/";

export const DECLINE_REASONS = ["outside_area", "dates_full", "not_a_fit", "other"] as const;

export type DeclineReason = (typeof DECLINE_REASONS)[number];

export const DECLINE_REASON_LABELS: Record<DeclineReason, string> = {
  outside_area: "Outside our delivery area",
  dates_full: "Those dates are full",
  not_a_fit: "Not a fit for the pilot",
  other: "Other",
};

const NOTE_LIMIT = 500;
const REPLY_DOMAIN = "team.sweetsuccessfundraising.com";

export function declineReplyTo(env: Record<string, string | undefined> = process.env): string {
  const domain = (env.INBOUND_REPLY_DOMAIN || REPLY_DOMAIN).trim().toLowerCase().replace(/^@/, "") || REPLY_DOMAIN;
  return `hello@${domain}`;
}

export function isDeclineReason(value: string): value is DeclineReason {
  return (DECLINE_REASONS as readonly string[]).includes(value);
}

export function parseDeclineChoice(reason: string, note: string): { ok: true; reason: DeclineReason; note: string | null } | { ok: false; error: string } {
  const trimmed = note.trim();
  if (!isDeclineReason(reason)) return { ok: false, error: "Choose a reason." };
  if ([...trimmed].length > NOTE_LIMIT) return { ok: false, error: "The note has to be 500 characters or fewer." };
  if (reason === "other") {
    if (!trimmed) return { ok: false, error: "A note is required when the reason is Other." };
    return { ok: true, reason, note: trimmed };
  }
  return { ok: true, reason, note: null };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function groupLabel(name: string | null | undefined): string {
  const trimmed = (name || "").replace(/\s+/g, " ").trim();
  return trimmed || "your group";
}

function reasonText(reason: DeclineReason, groupName: string, note: string | null, waitlistUrl: string): string {
  if (reason === "outside_area") {
    return `Right now we aren't able to serve your area yet. We're growing, though, and we'd love to let you know when we can. You can join the waitlist for your area here: ${waitlistUrl}`;
  }
  if (reason === "dates_full") {
    return "Unfortunately, we can't fit the dates you asked for. If other dates could work for your group, just reply to this email with a few options and we'll take a look.";
  }
  if (reason === "not_a_fit") {
    return `After looking over your application, we don't think we're the right fit for ${groupName} this time. This isn't a reflection on your group, and we truly wish you every success with your fundraising.`;
  }
  return `We're not able to go ahead with your application right now. Here's a note from our team:\n\n${note || ""}\n\nIf you have any questions, just reply to this email and we'll be happy to help.`;
}

function reasonHtml(reason: DeclineReason, groupName: string, note: string | null, waitlistUrl: string): string {
  if (reason === "outside_area") {
    const url = escapeHtml(waitlistUrl);
    return `<p>Right now we aren't able to serve your area yet. We're growing, though, and we'd love to let you know when we can. You can join the waitlist for your area here: <a href="${url}">${url}</a></p>`;
  }
  if (reason === "other") {
    const safeNote = escapeHtml(note || "").replace(/\n/g, "<br>");
    return `<p>We're not able to go ahead with your application right now. Here's a note from our team:</p><p>${safeNote}</p><p>If you have any questions, just reply to this email and we'll be happy to help.</p>`;
  }
  return `<p>${escapeHtml(reasonText(reason, groupName, note, waitlistUrl))}</p>`;
}

export type DeclineEmail = {
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
};

export function declineEmail(input: {
  firstName: string;
  groupName: string | null;
  reason: DeclineReason;
  note: string | null;
  waitlistUrl: string;
  replyTo?: string;
}): DeclineEmail {
  const firstName = input.firstName.replace(/\s+/g, " ").trim() || "there";
  const groupName = groupLabel(input.groupName);
  const replyTo = input.replyTo || declineReplyTo();
  const subject = `About your fundraiser application for ${groupName}`;
  const reason = reasonText(input.reason, groupName, input.note, input.waitlistUrl);
  const text = `Hi ${firstName},

Thank you for applying to run a fundraiser with us for ${groupName}. We really appreciate you thinking of us.

${reason}

Thanks again, and we're cheering for ${groupName}.

The Sweet Success Family`;
  const html = `<!doctype html>
<html>
<body style="margin:0;background:#F7F3FF;font-family:Arial,sans-serif;color:#2D1A4E;">
  <div style="max-width:560px;margin:0 auto;padding:24px;">
    <p style="font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#C9A84C;font-weight:700;">Sweet Success Fundraising</p>
    <h1 style="font-size:28px;line-height:1.1;margin:8px 0 16px;">${escapeHtml(subject)}</h1>
    <p>Hi ${escapeHtml(firstName)},</p>
    <p>Thank you for applying to run a fundraiser with us for ${escapeHtml(groupName)}. We really appreciate you thinking of us.</p>
    ${reasonHtml(input.reason, groupName, input.note, input.waitlistUrl)}
    <p>Thanks again, and we're cheering for ${escapeHtml(groupName)}.</p>
    <p>The Sweet Success Family</p>
  </div>
</body>
</html>`;
  return { subject, text, html, headers: { "Reply-To": replyTo } };
}
