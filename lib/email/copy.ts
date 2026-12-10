export {
  alternateWindowEmail,
  approvedEmail,
  countdownEmail,
  finalDaysEmail,
  launchEmail,
  midpointEmail,
  parentInviteEmail,
  parkedEmail,
  progressEmail,
  requestReceivedEmail,
  wrapUpEmail,
} from "@/lib/email/flow-copy";
import { formatUserDate } from "@/lib/dates";
import { prospectFields, prospectQuoteEmail } from "@/lib/email/prospect";
import { estimateSentences, type BagEstimate } from "@/lib/estimate";
import { appUrl } from "@/lib/env";
import { receiptMoneyLines, receiptSignOff } from "@/lib/gst";
import { formatCad, formatTeamCad } from "@/lib/money";
import { bagCount } from "@/lib/text";
import { playerDisplayName } from "@/lib/names";
import { MILESTONE_SUBJECT, type MilestoneName } from "@/lib/milestones";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function shell(title: string, innerHtml: string, innerText: string): { html: string; text: string } {
  const html = `<!doctype html>
<html>
<body style="margin:0;background:#F7F3FF;font-family:Arial,sans-serif;color:#2D1A4E;">
  <div style="max-width:560px;margin:0 auto;padding:24px;">
    <p style="font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#C9A84C;font-weight:700;">Sweet Success Fundraising</p>
    <h1 style="font-size:28px;line-height:1.1;margin:8px 0 16px;">${escapeHtml(title)}</h1>
    ${innerHtml}
    <p style="font-size:12px;color:#6B5F7A;margin-top:28px;">Sweet Success Fundraising · Alberta, Canada</p>
  </div>
</body>
</html>`;
  return { html, text: `${title}\n\n${innerText}\n\nSweet Success Fundraising` };
}

export type ApplyEmail = { subject: string; html: string; text: string; headers?: Record<string, string> };

export function applicationAdminEmail(input: {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  team: string;
  sport: string;
  city: string;
  postal: string;
  participants: number | null;
  goalDollars: number | null;
  howHeard: string;
  consent: boolean;
  summary: BagEstimate | null;
}): ApplyEmail {
  const rows: [string, string][] = [
    ["Name", `${input.firstName} ${input.lastName}`],
    ["Email", input.email],
    ["Phone", input.phone || "—"],
    ["Team", input.team],
    ["Sport", input.sport],
    ["City", input.city || "—"],
    ["Postal code", input.postal],
    ["Participants", input.participants == null ? "—" : String(input.participants)],
    ["Goal", input.goalDollars == null ? "—" : formatTeamCad(Math.round(input.goalDollars) * 100)],
    ["Heard about us", input.howHeard || "—"],
    ["CASL consent", input.consent ? "Yes" : "No"],
    ["Estimate", input.summary ? estimatePlain(input.summary) : "—"],
  ];
  const text = rows.map(([label, value]) => `${label}: ${value}`).join("\n");
  const htmlRows = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 12px 6px 0;color:#6B5F7A;">${escapeHtml(label)}</td><td style="padding:6px 0;">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  const wrapped = shell("New organizer application", `<table style="border-collapse:collapse;">${htmlRows}</table>`, text);
  return { subject: `New application: ${input.team}`, ...wrapped };
}

function estimatePlain(summary: BagEstimate): string {
  const lines = estimateSentences(summary);
  return `${lines.intro} ${lines.total} ${lines.each}`;
}

export function applicationApplicantEmail(input: {
  firstName: string;
  team: string;
  summary: BagEstimate | null;
  startUrl: string;
  unsubscribeUrl: string;
  replyTo?: string | null;
  sport?: string;
}): ApplyEmail {
  if (!input.startUrl || !input.unsubscribeUrl) {
    throw new Error("Applicant email needs a start link and an unsubscribe link");
  }
  if (!input.summary) {
    const text = `Hi ${input.firstName},\n\nThanks for reaching out about a fundraiser for ${input.team}.\n\nStart my fundraiser: ${input.startUrl}\n\nThe Sweet Success Family`;
    const html = `<p>Hi ${escapeHtml(input.firstName)},</p><p>Thanks for reaching out about a fundraiser for ${escapeHtml(input.team)}.</p><p><a href="${escapeHtml(input.startUrl)}">Start my fundraiser</a></p><p>The Sweet Success Family</p>`;
    const wrapped = shell("Your fundraiser", html, text);
    return { subject: `Your ${input.team} fundraiser`, ...wrapped, headers: input.replyTo ? { "Reply-To": input.replyTo } : undefined };
  }
  const mail = prospectQuoteEmail(
    prospectFields({
      firstName: input.firstName,
      teamName: input.team,
      summary: input.summary,
      startUrl: input.startUrl,
      unsubscribeUrl: input.unsubscribeUrl,
      sport: input.sport,
    }),
    input.replyTo,
  );
  return { subject: mail.subject, html: mail.html, text: mail.text, headers: mail.headers };
}

/** Safe email image. Pages may use the data URL. Mail only gets an https PNG route. */
export function emailBadgeMarkup(url: string | null | undefined): string {
  if (!url || url.startsWith("data:") || !(url.startsWith("https://") || url.startsWith("http://"))) return "";
  return `<p><img src="${escapeHtml(url)}" alt="Team badge" width="112" height="112" style="border-radius:50%;" /></p>`;
}

export function supporterLinkEmail(input: {
  firstName: string;
  participantName: string;
  url: string;
  candyNames?: string[];
  badgeUrl?: string | null;
  replyTo?: string;
}): ApplyEmail {
  const names = (input.candyNames ?? []).filter(Boolean);
  const nameLine = names.length ? `[PLACEHOLDER — CORA] The candies: ${names.join(", ")}` : "";
  const badge = emailBadgeMarkup(input.badgeUrl);
  const text = `[PLACEHOLDER — CORA]

Hi ${input.firstName},

${input.participantName} is signed up. Share this link with supporters:

${input.url}
${nameLine ? `\n${nameLine}\n` : ""}
The Sweet Success Family`;
  const html = `<p>[PLACEHOLDER — CORA]</p><p>Hi ${escapeHtml(input.firstName)},</p><p>${escapeHtml(input.participantName)} is signed up. Share this link with supporters:</p>${badge}<p><a href="${escapeHtml(input.url)}">${escapeHtml(input.url)}</a></p>${nameLine ? `<p>${escapeHtml(nameLine)}</p>` : ""}<p>The Sweet Success Family</p>`;
  const wrapped = shell("Your participant's supporter link", html, text);
  return {
    subject: "[PLACEHOLDER — CORA] Your participant's supporter link",
    ...wrapped,
    headers: { "Reply-To": input.replyTo || "hello@sweetsuccessfundraising.com" },
  };
}

export function resumeEstimateEmail(input: { firstName: string; url: string }): ApplyEmail {
  const text = `[PLACEHOLDER — CORA]\n\nHi ${input.firstName},\n\nWe found your earlier estimate. This link works for 24 hours and can be used once:\n${input.url}\n\nThe Sweet Success Family`;
  const html = `<p>[PLACEHOLDER — CORA]</p><p>Hi ${escapeHtml(input.firstName)},</p><p>We found your earlier estimate. This link works for 24 hours and can be used once:</p><p><a href="${escapeHtml(input.url)}">${escapeHtml(input.url)}</a></p><p>The Sweet Success Family</p>`;
  const wrapped = shell("Pick up your estimate", html, text);
  return { subject: "[PLACEHOLDER — CORA] Pick up your fundraiser estimate", ...wrapped };
}

export function outOfAreaAdminEmail(input: {
  firstName: string;
  lastName: string;
  email: string;
  city: string;
  postal: string;
  province: string | null;
  sport: string;
}): { subject: string; html: string; text: string } {
  const text = `${input.firstName} ${input.lastName} (${input.email}) is outside the service area.\nPostal: ${input.postal}\nProvince: ${input.province || "unknown"}\nCity: ${input.city || "—"}\nSport: ${input.sport || "—"}`;
  const wrapped = shell("Out-of-area application", `<p>${escapeHtml(text).replace(/\n/g, "<br>")}</p>`, text);
  return { subject: `Out of area: ${input.firstName} ${input.lastName}`, ...wrapped };
}

export type ReceiptLine = {
  player: string;
  candy: string;
  qty: number;
  grossCents: number;
  mix: boolean;
  bundle?: string | null;
};

export function receiptEmail(input: {
  buyerName: string;
  team: string;
  totalCents: number;
  bags: number;
  lines: ReceiptLine[];
  env?: Record<string, string | undefined>;
}): { subject: string; html: string; text: string } {
  const lineText = input.lines
    .map((line) => `${line.bundle ? `${line.bundle}: ` : ""}${line.player} — ${line.candy} × ${line.qty}${line.mix ? " (mix pack)" : ""} — ${formatCad(line.grossCents)}`)
    .join("\n");
  const money = receiptMoneyLines(input.totalCents, input.env);
  const sign = receiptSignOff();
  const text = `Hi ${input.buyerName}, thanks for supporting ${input.team}.\n\n${lineText}\n\n${money.join("\n")}\n${bagCount(input.bags)}\n\nThere is no shipping address. Your order will be handed out by your team organizer.\n\n${sign.text}`;
  const html = `<p>Hi ${escapeHtml(input.buyerName)}, thanks for supporting <strong>${escapeHtml(input.team)}</strong>.</p>
<ul>${input.lines
    .map(
      (line) =>
        `<li>${line.bundle ? `${escapeHtml(line.bundle)}: ` : ""}${escapeHtml(line.player)} — ${escapeHtml(line.candy)} × ${line.qty}${line.mix ? " (mix pack)" : ""} — ${formatCad(line.grossCents)}</li>`,
    )
    .join("")}</ul>
${money.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
<p>${escapeHtml(bagCount(input.bags))}</p>
<p>There is no shipping address on this order. Your order will be handed out by your team organizer.</p>
${sign.html}`;
  const wrapped = shell("Your receipt", html, text);
  return { subject: `Receipt: ${input.team} fundraiser`, ...wrapped };
}

export type MilestonePlayer = {
  first: string;
  last: string;
  hideLastName: boolean;
  bags: number;
  teamCents: number;
};

const SHAREABLE_MILESTONE = new Set<MilestoneName>(["start", "midpoint", "days_left", "final_day"]);

export function milestoneEmail(input: {
  kind: MilestoneName;
  team: string;
  parentFirst: string;
  shareLinks: { name: string; url: string }[];
  unsubscribeToken: string;
  players: MilestonePlayer[];
  endDate: string | null;
}): { subject: string; html: string; text: string; unsubscribeUrl: string } {
  const origin = appUrl();
  const unsubscribeUrl = `${origin}/unsubscribe/${input.unsubscribeToken}`;
  const names = input.players.map((player) => playerDisplayName(player.first, player.last, player.hideLastName));
  const who = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const endLabel = formatUserDate(input.endDate);
  const intro: Record<MilestoneName, string> = {
    start: `${input.team} is taking orders. Share ${who}'s link and the bags add up from there.`,
    midpoint: `${input.team} is about halfway through the fundraiser. ${who} could still use a few more orders.`,
    days_left: `${input.team} is almost over${endLabel ? ` (ends ${endLabel})` : ""}. A quick text with ${who}'s link still counts.`,
    final_day: `Today is the last day for ${input.team}. Orders close tonight.`,
    close: `${input.team} has closed. Thanks for helping ${who} sell. The organizer will hand out the candy after it is delivered.`,
  };
  const shareLinks = SHAREABLE_MILESTONE.has(input.kind) ? input.shareLinks : [];
  const shareText = shareLinks.map((link) => `${link.name}: ${link.url}`).join("\n");
  const stats = input.players
    .map(
      (player) =>
        `${playerDisplayName(player.first, player.last, player.hideLastName)}: ${bagCount(player.bags)}, ${formatTeamCad(player.teamCents)} for the team`,
    )
    .join("\n");
  const text = `Hi ${input.parentFirst},\n\n${intro[input.kind]}${shareText ? `\n\nShare this link:\n${shareText}` : ""}\n\n${stats}\n\nYou can stop these updates (order receipts still arrive): ${unsubscribeUrl}`;
  const html = `<p>Hi ${escapeHtml(input.parentFirst)},</p>
<p>${escapeHtml(intro[input.kind])}</p>
${shareLinks.map((link) => `<p><a href="${escapeHtml(link.url)}">Share ${escapeHtml(link.name)}'s link</a></p>`).join("")}
<ul>${input.players
    .map(
      (player) =>
        `<li>${escapeHtml(playerDisplayName(player.first, player.last, player.hideLastName))}: ${escapeHtml(bagCount(player.bags))}, ${formatTeamCad(player.teamCents)} for the team</li>`,
    )
    .join("")}</ul>
<p style="font-size:12px;color:#6B5F7A;">These updates are optional. <a href="${unsubscribeUrl}">Unsubscribe</a>. Order receipts still send.</p>`;
  const wrapped = shell(input.team, html, text);
  return {
    subject: MILESTONE_SUBJECT[input.kind](input.team),
    unsubscribeUrl,
    ...wrapped,
  };
}
