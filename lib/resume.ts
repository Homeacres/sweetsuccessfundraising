import { createHash } from "node:crypto";
import { OTHER_SPORT } from "@/lib/apply-sport";
import { resumeEstimateEmail } from "@/lib/email/copy";
import { sendEmail } from "@/lib/email/send";
import { appUrl, supabaseConfigured } from "@/lib/env";
import { isEmail } from "@/lib/text";
import { organizerActionSecret } from "@/lib/organizer-token";
import { resumeEmailsEnabled } from "@/lib/resume-copy";
import { signResumeToken, verifyResumeToken } from "@/lib/resume-token";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type ResumeDraft = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  team: string;
  sport: string;
  sportOther: string;
  city: string;
  postal: string;
  participants: string;
  goal: string;
  howHeard: string;
  consent: boolean;
};

export { resumeFoundNote } from "@/lib/resume-copy";

/** Same answer either way, so typing an address does not reveal whether we have it. */
export function resumeLookupResponse(): { ok: true } {
  return { ok: true };
}

export async function sendResumeIfKnown(email: string): Promise<void> {
  if (!resumeEmailsEnabled() || !isEmail(email) || !supabaseConfigured()) return;
  const secret = organizerActionSecret();
  if (!secret) return;
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("organizers")
    .select("organizer_id, first_name, email")
    .eq("email", email.trim().toLowerCase())
    .maybeSingle();
  if (error || !data?.organizer_id || !data.email) return;
  const token = signResumeToken(data.organizer_id, secret);
  const url = `${appUrl()}/?resume=${encodeURIComponent(token)}`;
  const message = resumeEstimateEmail({ firstName: data.first_name || "there", url });
  await sendEmail({ to: data.email, ...message });
  await db.from("email_log").insert({
    email_type: "apply_resume",
    recipient: data.email,
    status: "sent",
  });
}

export async function openResume(token: string): Promise<ResumeDraft | null> {
  const secret = organizerActionSecret();
  if (!secret || !supabaseConfigured()) return null;
  const parsed = verifyResumeToken(token, secret);
  if (!parsed) return null;
  const db = supabaseAdmin();
  const marker = createHash("sha256").update(parsed.mac).digest("hex").slice(0, 40);
  const { data: used } = await db
    .from("email_log")
    .select("id")
    .eq("email_type", "apply_resume_used")
    .eq("recipient", marker)
    .maybeSingle();
  if (used) return null;
  const { error: markError } = await db.from("email_log").insert({
    email_type: "apply_resume_used",
    recipient: marker,
    status: "used",
  });
  if (markError) return null;
  const { data, error } = await db
    .from("organizers")
    .select("first_name, last_name, email, phone, organization_name, sport, city, postal_code, participant_count_estimate, fundraising_goal_estimate_cad, how_heard, consent_optin")
    .eq("organizer_id", parsed.organizerId)
    .maybeSingle();
  if (error || !data) return null;
  const sportRaw = data.sport || "";
  const other = sportRaw.startsWith("Other: ") ? sportRaw.slice("Other: ".length) : "";
  const goal = data.fundraising_goal_estimate_cad == null ? "" : String(Math.round(data.fundraising_goal_estimate_cad / 100));
  return {
    firstName: data.first_name || "",
    lastName: data.last_name || "",
    email: data.email || "",
    phone: data.phone || "",
    team: data.organization_name || "",
    sport: other ? OTHER_SPORT : sportRaw,
    sportOther: other,
    city: data.city || "",
    postal: data.postal_code || "",
    participants: data.participant_count_estimate == null ? "" : String(data.participant_count_estimate),
    goal,
    howHeard: data.how_heard || "",
    consent: Boolean(data.consent_optin),
  };
}
