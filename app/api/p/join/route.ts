import { redirect } from "next/navigation";
import { supporterLinkEmail } from "@/lib/email/copy";
import { replyToAddress } from "@/lib/email/reply-to";
import { declineSendEnv } from "@/lib/decline-application";
import { sendEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/env";
import { organizerActionSecret, verifyOrganizerAction } from "@/lib/organizer-token";
import { participantSlug, supporterShopPath } from "@/lib/roster";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const form = await request.formData();
  const token = String(form.get("token") || "");
  const secret = organizerActionSecret();
  const parsed = secret ? verifyOrganizerAction(token, "signup", secret) : null;
  if (!parsed) redirect("/p/join/invalid");
  if (form.get("consent") !== "on") redirect(`/p/join/${token}`);
  const email = String(form.get("email") || "").trim().toLowerCase();
  const parentFirst = String(form.get("parentFirst") || "").trim().slice(0, 80);
  const parentLast = String(form.get("parentLast") || "").trim().slice(0, 80);
  const phone = String(form.get("phone") || "").trim().slice(0, 40);
  const optedIn = form.get("leaderboard") === "on";
  const participant = {
    first: String(form.get("childFirst") || "").trim().slice(0, 40),
    last: String(form.get("childLast") || "").trim().slice(0, 80),
  };
  if (!email || !parentFirst || !parentLast || !participant.first || !participant.last) redirect(`/p/join/${token}`);

  const db = supabaseAdmin();
  const { data: campaign } = await db.from("campaigns").select("campaign_id").eq("organizer_id", parsed.organizerId).order("created_at", { ascending: true }).limit(1);
  const campaignId = campaign?.[0]?.campaign_id;
  if (!campaignId) redirect(`/p/join/${token}`);
  const { data: existingFamily } = await db.from("families").select("family_id").eq("parent_email", email).maybeSingle();
  let familyId = existingFamily?.family_id;
  if (!familyId) {
    const { data: created, error } = await db.from("families").insert({
      parent_first_name: parentFirst,
      parent_last_name: parentLast,
      parent_email: email,
      parent_phone: phone || null,
      player_first_name: participant.first,
      player_last_name: participant.last,
      referral_code: `p${Date.now().toString(36)}${participant.first.slice(0, 3)}`.slice(0, 24),
      consent_optin: true,
      consent_at: new Date().toISOString(),
    }).select("family_id").single();
    if (error || !created) redirect(`/p/join/${token}`);
    familyId = created.family_id;
  }
  const { data: existing } = await db.from("campaign_participants").select("player_slug").eq("campaign_id", campaignId);
  const taken = (existing ?? []).map((row) => row.player_slug);
  const slug = participantSlug(participant.first, participant.last, taken);
  const { data: inserted } = await db.from("campaign_participants").insert({
    campaign_id: campaignId,
    family_id: familyId,
    player_first_name: participant.first,
    player_last_name: participant.last,
    player_slug: slug,
    hide_last_name: false,
    leaderboard_opt_in: optedIn,
  }).select("share_token").single();
  if (inserted?.share_token) {
    try {
      await sendSupporterLink({
        to: email,
        parentFirst,
        participantName: `${participant.first} ${participant.last}`.trim(),
        url: `${appUrl()}${supporterShopPath(inserted.share_token)}`,
      });
    } catch (error) {
      console.error("supporter link email failed", error instanceof Error ? error.message : "error");
    }
  }
  redirect(`/p/join/${token}?done=1`);
}

/** Skip the letter when mail is not configured. A send failure must not undo the sign-up. */
async function sendSupporterLink(input: { to: string; parentFirst: string; participantName: string; url: string }): Promise<void> {
  if (!process.env.RESEND_API_KEY?.trim() || !process.env.RESEND_FROM?.trim()) {
    console.error("supporter link email skipped: mail is not configured");
    return;
  }
  const env = declineSendEnv(process.env);
  if (env.VERCEL_ENV === "preview" && env.EMAIL_TEST_RECIPIENT?.trim().toLowerCase() !== "delivered@resend.dev") {
    console.error("supporter link email skipped: preview mail is not configured");
    return;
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
  } finally {
    if (previous.EMAIL_TEST_RECIPIENT === undefined) delete process.env.EMAIL_TEST_RECIPIENT;
    else process.env.EMAIL_TEST_RECIPIENT = previous.EMAIL_TEST_RECIPIENT;
    if (previous.VERCEL_ENV === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previous.VERCEL_ENV;
  }
}
