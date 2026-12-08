import { supabaseAdmin } from "@/lib/supabase/admin";
import { supporterLinkEmail } from "@/lib/email/copy";
import { replyToAddress } from "@/lib/email/reply-to";
import { sendEmail, sentLogStatus } from "@/lib/email/send";
import { declineSendEnv } from "@/lib/decline-application";
import { todayInEdmonton } from "@/lib/dates";
import { appUrl } from "@/lib/env";
import { supporterShopPath } from "@/lib/roster";
import {
  dispatchParentLinks,
  parentLinkEmailType,
  type ParentLinkCandidate,
} from "@/lib/parent-link";

type FamilyJoin = { parent_email?: string | null; parent_first_name?: string | null } | { parent_email?: string | null; parent_first_name?: string | null }[] | null;
type CampaignJoin = { start_date?: string | null; end_date?: string | null; status?: string | null } | { start_date?: string | null; end_date?: string | null; status?: string | null }[] | null;

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/** True only when Resend accepted the letter. A skip is not logged, so a later run can retry. */
export async function deliverParentLink(input: {
  to: string;
  parentFirst: string;
  participantName: string;
  url: string;
}): Promise<boolean> {
  if (!process.env.RESEND_API_KEY?.trim() || !process.env.RESEND_FROM?.trim()) {
    console.error("supporter link email skipped: mail is not configured");
    return false;
  }
  const env = declineSendEnv(process.env);
  if (env.VERCEL_ENV === "preview" && env.EMAIL_TEST_RECIPIENT?.trim().toLowerCase() !== "delivered@resend.dev") {
    console.error("supporter link email skipped: preview mail is not configured");
    return false;
  }
  const message = supporterLinkEmail({
    firstName: input.parentFirst,
    participantName: input.participantName,
    url: input.url,
    replyTo: replyToAddress(process.env),
  });
  const previous = {
    EMAIL_TEST_RECIPIENT: process.env.EMAIL_TEST_RECIPIENT,
    VERCEL_ENV: process.env.VERCEL_ENV,
  };
  process.env.EMAIL_TEST_RECIPIENT = env.EMAIL_TEST_RECIPIENT;
  process.env.VERCEL_ENV = env.VERCEL_ENV;
  try {
    await sendEmail({ to: input.to, ...message });
    return true;
  } finally {
    if (previous.EMAIL_TEST_RECIPIENT === undefined) delete process.env.EMAIL_TEST_RECIPIENT;
    else process.env.EMAIL_TEST_RECIPIENT = previous.EMAIL_TEST_RECIPIENT;
    if (previous.VERCEL_ENV === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previous.VERCEL_ENV;
  }
}

async function alreadySentIds(): Promise<Set<string>> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("email_log")
    .select("email_type, status")
    .like("email_type", "parent_link:%")
    .in("status", ["sent", "redirected"]);
  if (error) throw new Error(error.message);
  const ids = new Set<string>();
  for (const row of data ?? []) {
    const type = String(row.email_type || "");
    if (type.startsWith("parent_link:")) ids.add(type.slice("parent_link:".length));
  }
  return ids;
}

async function logSent(row: ParentLinkCandidate, resendId: string | null): Promise<void> {
  const { error } = await supabaseAdmin().from("email_log").insert({
    email_type: parentLinkEmailType(row.cpId),
    recipient: row.parentEmail.toLowerCase(),
    status: sentLogStatus(declineSendEnv(process.env)),
    resend_id: resendId,
    campaign_id: null,
  });
  if (error) throw new Error(error.message);
}

export async function sendParentLinkIfDue(input: {
  cpId: string;
  shareToken: string;
  parentEmail: string;
  parentFirst: string;
  participantName: string;
  start: string | null;
  end: string | null;
  status: string;
  today?: string;
}): Promise<boolean> {
  const today = input.today || todayInEdmonton();
  const already = await alreadySentIds();
  const { sent } = await dispatchParentLinks({
    today,
    rows: [{
      cpId: input.cpId,
      shareToken: input.shareToken,
      parentEmail: input.parentEmail,
      parentFirst: input.parentFirst,
      participantName: input.participantName,
      start: input.start,
      end: input.end,
      status: input.status,
    }],
    alreadySent: already,
    send: async (row) => {
      const ok = await deliverParentLink({
        to: row.parentEmail,
        parentFirst: row.parentFirst,
        participantName: row.participantName,
        url: `${appUrl()}${supporterShopPath(row.shareToken)}`,
      });
      if (ok) await logSent(row, null);
      return ok;
    },
  });
  return sent.includes(input.cpId);
}

export async function sendDueParentLinkEmails(today = todayInEdmonton()): Promise<{ sent: string[] }> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("campaign_participants")
    .select("cp_id, player_first_name, player_last_name, share_token, families(parent_email, parent_first_name), campaigns(start_date, end_date, status)");
  if (error) throw new Error(error.message);
  const rows: ParentLinkCandidate[] = [];
  for (const person of data ?? []) {
    const family = one(person.families as FamilyJoin);
    const campaign = one(person.campaigns as CampaignJoin);
    rows.push({
      cpId: person.cp_id,
      shareToken: person.share_token || "",
      parentEmail: family?.parent_email || "",
      parentFirst: family?.parent_first_name || "there",
      participantName: `${person.player_first_name || ""} ${person.player_last_name || ""}`.trim(),
      start: campaign?.start_date ?? null,
      end: campaign?.end_date ?? null,
      status: String(campaign?.status || ""),
    });
  }
  const already = await alreadySentIds();
  return dispatchParentLinks({
    today,
    rows,
    alreadySent: already,
    send: async (row) => {
      try {
        const ok = await deliverParentLink({
          to: row.parentEmail,
          parentFirst: row.parentFirst,
          participantName: row.participantName,
          url: `${appUrl()}${supporterShopPath(row.shareToken)}`,
        });
        if (ok) await logSent(row, null);
        return ok;
      } catch (error) {
        console.error("supporter link email failed", error instanceof Error ? error.message : "error");
        return false;
      }
    },
  });
}
