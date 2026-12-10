import { declineEmail, declineReplyTo, parseDeclineChoice, type DeclineReason } from "@/lib/decline-email";
import { appUrl } from "@/lib/env";
import { sentLogStatus, sendEmail, type OutboundEmail } from "@/lib/email/send";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const DECLINE_EMAIL_TYPE = "application_declined";
const PREVIEW_INBOX = "delivered@resend.dev";

export type DeclineOrganizer = {
  organizerId: string;
  firstName: string;
  email: string;
  organizationName: string | null;
  unsubscribedAt: string | null;
  declinedAt: string | null;
  status: string;
};

export type DeclineRepo = {
  organizer(id: string): Promise<DeclineOrganizer | null>;
  saveDecline(id: string, patch: { declineReason: DeclineReason; declineNote: string | null; declinedAt: string | null }): Promise<void>;
  hasDeclineEmail(email: string): Promise<boolean>;
  logDeclineEmail(row: { recipient: string; status: string; resendId: string | null }): Promise<void>;
};

export type DeclineOutcome =
  | { ok: true; email: "sent" }
  | { ok: true; email: "skipped"; reason: "already_sent" | "unsubscribed" }
  | { ok: true; email: "failed"; message: string }
  | { ok: false; error: string };

/** Preview and local sends go to the Resend test inbox. Production keeps the organizer's address. */
export function declineSendEnv(env: Record<string, string | undefined>): Record<string, string | undefined> {
  if (env.VERCEL_ENV === "production") return env;
  return { ...env, VERCEL_ENV: "preview", EMAIL_TEST_RECIPIENT: PREVIEW_INBOX };
}

export async function declineApplication(
  repo: DeclineRepo,
  input: {
    organizerId: string;
    reason: string;
    note: string;
    now?: string;
    env?: Record<string, string | undefined>;
    waitlistUrl?: string;
  },
  send: (message: OutboundEmail) => Promise<string | null>,
): Promise<DeclineOutcome> {
  const choice = parseDeclineChoice(input.reason, input.note);
  if (!choice.ok) return choice;
  const org = await repo.organizer(input.organizerId);
  if (!org) return { ok: false, error: "That application could not be found." };
  if (org.status !== "applied" && org.status !== "declined") {
    return { ok: false, error: "This application is not open for a decline." };
  }
  const now = input.now || new Date().toISOString();
  await repo.saveDecline(input.organizerId, {
    declineReason: choice.reason,
    declineNote: choice.note,
    declinedAt: org.declinedAt ? null : now,
  });
  if (org.unsubscribedAt) return { ok: true, email: "skipped", reason: "unsubscribed" };
  if (await repo.hasDeclineEmail(org.email)) return { ok: true, email: "skipped", reason: "already_sent" };

  const env = input.env || process.env;
  const mail = declineEmail({
    firstName: org.firstName,
    groupName: org.organizationName,
    reason: choice.reason,
    note: choice.note,
    waitlistUrl: input.waitlistUrl || appUrl(),
    replyTo: declineReplyTo(env),
  });
  const message: OutboundEmail = { to: org.email, subject: mail.subject, html: mail.html, text: mail.text, headers: mail.headers };
  try {
    const resendId = await send(message);
    await repo.logDeclineEmail({ recipient: org.email.toLowerCase(), status: sentLogStatus(declineSendEnv(env)), resendId });
    return { ok: true, email: "sent" };
  } catch (error) {
    return { ok: true, email: "failed", message: error instanceof Error ? error.message : "The email could not be sent." };
  }
}

export function supabaseDeclineRepo(): DeclineRepo {
  const db = supabaseAdmin();
  return {
    async organizer(id) {
      const { data, error } = await db
        .from("organizers")
        .select("organizer_id, first_name, email, organization_name, unsubscribed_at, declined_at, status")
        .eq("organizer_id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        organizerId: data.organizer_id,
        firstName: data.first_name,
        email: data.email,
        organizationName: data.organization_name,
        unsubscribedAt: data.unsubscribed_at,
        declinedAt: data.declined_at,
        status: String(data.status),
      };
    },
    async saveDecline(id, patch) {
      const row: Record<string, string | null> = {
        status: "declined",
        decline_reason: patch.declineReason,
        decline_note: patch.declineNote,
      };
      if (patch.declinedAt) row.declined_at = patch.declinedAt;
      const { error } = await db.from("organizers").update(row).eq("organizer_id", id);
      if (error) throw new Error(error.message);
    },
    async hasDeclineEmail(email) {
      const { data, error } = await db
        .from("email_log")
        .select("id")
        .eq("email_type", DECLINE_EMAIL_TYPE)
        .eq("recipient", email.toLowerCase())
        .limit(1);
      if (error) throw new Error(error.message);
      return Boolean(data && data.length);
    },
    async logDeclineEmail(row) {
      const { error } = await db.from("email_log").insert({
        email_type: DECLINE_EMAIL_TYPE,
        recipient: row.recipient,
        status: row.status,
        resend_id: row.resendId,
      });
      if (error) throw new Error(error.message);
    },
  };
}

export async function sendDeclineEmail(message: OutboundEmail): Promise<string | null> {
  const next = declineSendEnv(process.env);
  const previous = {
    EMAIL_TEST_RECIPIENT: process.env.EMAIL_TEST_RECIPIENT,
    VERCEL_ENV: process.env.VERCEL_ENV,
  };
  process.env.EMAIL_TEST_RECIPIENT = next.EMAIL_TEST_RECIPIENT;
  process.env.VERCEL_ENV = next.VERCEL_ENV;
  try {
    return await sendEmail(message);
  } finally {
    if (previous.EMAIL_TEST_RECIPIENT === undefined) delete process.env.EMAIL_TEST_RECIPIENT;
    else process.env.EMAIL_TEST_RECIPIENT = previous.EMAIL_TEST_RECIPIENT;
    if (previous.VERCEL_ENV === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previous.VERCEL_ENV;
  }
}
