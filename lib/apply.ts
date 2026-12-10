import { formatPostal, matchPostalArea } from "@/lib/area";
import { sendEmail } from "@/lib/email/send";
import { saveOutOfAreaInterest } from "@/lib/out-of-area-mail";
import { loadPostalAreas } from "@/lib/postal-areas";
import { formatServedCode, IMPLIED_WAITLIST_CONSENT } from "@/lib/waitlist-copy";
import { prospectActionUrls, prospectReplyTo } from "@/lib/email/prospect";
import { applyEmailsWillSend, deliverApplyNotices, planApplicantNotices, type ApplyNotice } from "@/lib/apply-email";
import { resolveApplyEstimate, resolveOrganizerSport, SPORT_LIST_ERROR, sportListUnavailable } from "@/lib/apply-sport";
import { bagEstimate, type BagEstimate } from "@/lib/estimate";
import { dollarsToCents } from "@/lib/money";
import { listSports } from "@/lib/catalog";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanText, isEmail } from "@/lib/text";

export type ApplyInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  team: string;
  sport: string;
  sportOther: string;
  city: string;
  postal: string;
  participants: number | null;
  goalDollars: number | null;
  howHeard: string;
  consent: boolean;
  honeypot: string;
};

export type ApplyResult =
  | { ok: true; already?: boolean; outOfArea?: boolean; servedCode?: string; emailed: boolean; summary: BagEstimate | null; startUrl: string | null; notices?: ApplyNotice[] }
  | { ok: false; error?: string; outOfArea?: boolean; status: number };

/** A retry of the same estimate inside this window reuses the saved row and does not send another quote. */
export const QUOTE_REUSE_MS = 10 * 60 * 1000;

/** Preview lets the same email submit again so the flow can be walked more than once. */
export function repeatQuotesOpen(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === "preview";
}

export function sameRecentQuote(
  row: { created_at?: string | null; organization_name?: string | null; sport?: string | null; participant_count_estimate?: number | null; fundraising_goal_estimate_cad?: number | null },
  input: { team: string; participants: number; goalDollars: number },
  sport: string,
  now = Date.now(),
): boolean {
  const created = row.created_at ? new Date(row.created_at).getTime() : 0;
  if (!created || now - created > QUOTE_REUSE_MS) return false;
  return row.organization_name === input.team
    && row.sport === sport
    && row.participant_count_estimate === input.participants
    && row.fundraising_goal_estimate_cad === dollarsToCents(input.goalDollars);
}

export function parseApplyBody(body: unknown): ApplyInput | { error: string } {
  if (!body || typeof body !== "object") return { error: "Missing details." };
  const raw = body as Record<string, unknown>;
  const participants = raw.participants === "" || raw.participants == null ? null : Number(raw.participants);
  const goalDollars = raw.goalDollars === "" || raw.goalDollars == null ? null : Number(raw.goalDollars);
  return {
    firstName: cleanText(raw.firstName, 100),
    lastName: cleanText(raw.lastName, 100),
    email: cleanText(raw.email, 254).toLowerCase(),
    phone: cleanText(raw.phone, 40),
    team: cleanText(raw.team, 200),
    sport: cleanText(raw.sport, 80),
    sportOther: cleanText(raw.sportOther, 40),
    city: cleanText(raw.city, 80),
    postal: cleanText(raw.postal, 10),
    participants: participants == null || Number.isNaN(participants) ? null : participants,
    goalDollars: goalDollars == null || Number.isNaN(goalDollars) ? null : goalDollars,
    howHeard: cleanText(raw.howHeard, 80),
    consent: raw.consent === true,
    honeypot: cleanText(raw.company, 200),
  };
}

async function continueExistingQuote(
  db: ReturnType<typeof supabaseAdmin>,
  organizerId: string,
  input: ApplyInput,
  sport: string,
  area: { postal: string; province: string | null; country: "CA" | "US" },
  estimate: { count: number | null; goalDollars: number | null },
  summary: BagEstimate | null,
): Promise<ApplyResult> {
  const { error } = await db.from("organizers").update({
    first_name: input.firstName,
    last_name: input.lastName,
    phone: input.phone || null,
    organization_name: input.team,
    sport,
    city: input.city || null,
    province: area.province,
    country: area.country,
    postal_code: area.postal,
    participant_count_estimate: estimate.count,
    fundraising_goal_estimate_cad: estimate.goalDollars == null ? null : dollarsToCents(estimate.goalDollars),
    how_heard: input.howHeard || null,
    consent_optin: input.consent,
    consent_at: input.consent ? new Date().toISOString() : null,
    notes: `Postal code: ${formatPostal(area.postal)}`,
  }).eq("organizer_id", organizerId);
  if (error) throw error;
  const links = prospectActionUrls(organizerId);
  const notices = planApplicantNotices({
    applicantEmail: input.email,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone,
    team: input.team,
    sport,
    city: input.city,
    postal: formatPostal(area.postal),
    participants: estimate.count,
    goalDollars: estimate.goalDollars,
    howHeard: input.howHeard,
    consent: input.consent,
    summary,
    env: process.env,
    startUrl: links?.startUrl,
    unsubscribeUrl: links?.unsubscribeUrl,
    replyTo: prospectReplyTo(organizerId),
  });
  return { ok: true, emailed: notices.length > 0 && applyEmailsWillSend(process.env), summary, startUrl: links?.startUrl ?? null, notices };
}

export async function submitApplication(input: ApplyInput): Promise<ApplyResult> {
  if (input.honeypot) return { ok: true, emailed: false, summary: null, startUrl: null };

  if (!input.firstName || !input.lastName) return { ok: false, error: "Enter your first and last name.", status: 400 };
  if (!isEmail(input.email)) return { ok: false, error: "Enter a valid email address.", status: 400 };
  if (input.phone && input.phone.length > 40) return { ok: false, error: "Phone number is too long.", status: 400 };
  if (!input.team) return { ok: false, error: "Enter your club or team name.", status: 400 };
  const estimate = resolveApplyEstimate(input.participants, input.goalDollars);
  if (!estimate.ok) return { ok: false, error: estimate.error, status: 400 };
  const summary = estimate.count != null && estimate.goalDollars != null ? bagEstimate(estimate.goalDollars, estimate.count) : null;

  let sports;
  let areas;
  try {
    [sports, areas] = await Promise.all([listSports(), loadPostalAreas()]);
  } catch (error) {
    console.error("sport list failed", error instanceof Error ? error.message : "error");
    return { ok: false, error: SPORT_LIST_ERROR, status: 503 };
  }
  if (sportListUnavailable(sports)) {
    console.error("sport list failed: no sports with product names");
    return { ok: false, error: SPORT_LIST_ERROR, status: 503 };
  }
  const resolvedSport = resolveOrganizerSport(
    input.sport,
    input.sportOther,
    sports.map((sport) => sport.sport_name),
  );
  if (!resolvedSport.ok) return { ok: false, error: resolvedSport.error, status: 400 };

  const db = supabaseAdmin();
  const area = matchPostalArea(input.postal, areas);
  if (!area.ok) {
    if (area.reason === "invalid") return { ok: false, error: "Enter a Canadian postal code.", status: 400 };
    const saved = await saveOutOfAreaInterest({
      email: input.email,
      firstName: input.firstName,
      postal: input.postal,
      areas,
      origin: undefined,
      find: async (email, country, prefix) => {
        const { data, error } = await db
          .from("area_waitlist")
          .select("unsub_token, keep_token, unsubscribed_at")
          .eq("email", email)
          .eq("country", country)
          .eq("postal_prefix", prefix)
          .maybeSingle();
        if (error) throw error;
        if (!data?.unsub_token || !data.keep_token) return null;
        return { token: data.unsub_token, keepToken: data.keep_token, unsubscribedAt: data.unsubscribed_at };
      },
      insert: async (row) => {
        const { data, error } = await db.from("area_waitlist").insert({
          email: row.email,
          country: row.country,
          postal_prefix: row.prefix,
          consent_text: IMPLIED_WAITLIST_CONSENT,
        }).select("unsub_token, keep_token, unsubscribed_at").single();
        if (error) throw error;
        return { token: data.unsub_token, keepToken: data.keep_token, unsubscribedAt: data.unsubscribed_at };
      },
      tally: async (country, prefix) => {
        const { error } = await db.rpc("increment_rejected_area_tally", { p_country: country, p_prefix: prefix });
        if (error) throw error;
      },
      send: async (message) => {
        await sendEmail(message);
      },
    });
    return { ok: true, outOfArea: true, servedCode: formatServedCode(input.postal), emailed: saved.emailed, summary: null, startUrl: null };
  }

  const { data: existing, error: existingError } = await db
    .from("organizers")
    .select("organizer_id, created_at, organization_name, sport, participant_count_estimate, fundraising_goal_estimate_cad")
    .eq("email", input.email)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    if (repeatQuotesOpen()) {
      return continueExistingQuote(db, existing.organizer_id, input, resolvedSport.sport, area, estimate, summary);
    }
    if (estimate.count != null && estimate.goalDollars != null && sameRecentQuote(existing, { team: input.team, participants: estimate.count, goalDollars: estimate.goalDollars }, resolvedSport.sport)) {
      const links = prospectActionUrls(existing.organizer_id);
      return { ok: true, emailed: false, summary, startUrl: links?.startUrl ?? null };
    }
    return { ok: true, already: true, emailed: false, summary: null, startUrl: null };
  }

  const { data: inserted, error: insertError } = await db.from("organizers").insert({
    first_name: input.firstName,
    last_name: input.lastName,
    email: input.email,
    phone: input.phone || null,
    organization_name: input.team,
    sport: resolvedSport.sport,
    city: input.city || null,
    province: area.province,
    country: area.country,
    postal_code: area.postal,
    location_confirmed: false,
    participant_count_estimate: estimate.count,
    fundraising_goal_estimate_cad: estimate.goalDollars == null ? null : dollarsToCents(estimate.goalDollars),
    how_heard: input.howHeard || null,
    consent_optin: input.consent,
    consent_at: input.consent ? new Date().toISOString() : null,
    record_source: "pilot_apply",
    notes: `Postal code: ${formatPostal(area.postal)}`,
  }).select("organizer_id").single();
  if (insertError) {
    if (insertError.code === "23505") {
      const { data: raced } = await db
        .from("organizers")
        .select("organizer_id, created_at, organization_name, sport, participant_count_estimate, fundraising_goal_estimate_cad")
        .eq("email", input.email)
        .maybeSingle();
      if (raced && repeatQuotesOpen()) {
        return continueExistingQuote(db, raced.organizer_id, input, resolvedSport.sport, area, estimate, summary);
      }
      if (raced && estimate.count != null && estimate.goalDollars != null && sameRecentQuote(raced, { team: input.team, participants: estimate.count, goalDollars: estimate.goalDollars }, resolvedSport.sport)) {
        const links = prospectActionUrls(raced.organizer_id);
        return { ok: true, emailed: false, summary, startUrl: links?.startUrl ?? null };
      }
      return { ok: true, already: true, emailed: false, summary: null, startUrl: null };
    }
    throw insertError;
  }
  const links = inserted?.organizer_id ? prospectActionUrls(inserted.organizer_id) : null;

  const notices = planApplicantNotices({
    applicantEmail: input.email,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone,
    team: input.team,
    sport: resolvedSport.sport,
    city: input.city,
    postal: formatPostal(area.postal),
    participants: estimate.count,
    goalDollars: estimate.goalDollars,
    howHeard: input.howHeard,
    consent: input.consent,
    summary,
    env: process.env,
    startUrl: links?.startUrl,
    unsubscribeUrl: links?.unsubscribeUrl,
    replyTo: inserted?.organizer_id ? prospectReplyTo(inserted.organizer_id) : null,
  });
  return { ok: true, emailed: notices.length > 0 && applyEmailsWillSend(process.env), summary, startUrl: links?.startUrl ?? null, notices };
}

export async function sendApplyNotices(notices: ApplyNotice[]): Promise<boolean> {
  try {
    const result = await deliverApplyNotices({
      notices,
      env: process.env,
      send: (message) => sendEmail(message),
      log: logApplyEmail,
    });
    return result.sent;
  } catch (error) {
    console.error("apply email failed", error instanceof Error ? error.message : "error");
    return false;
  }
}

async function logApplyEmail(row: { email_type: string; recipient: string; status: string; resend_id: string | null }): Promise<void> {
  const { error } = await supabaseAdmin().from("email_log").insert({
    email_type: row.email_type,
    recipient: row.recipient,
    status: row.status,
    resend_id: row.resend_id,
  });
  if (error) console.error("apply email log failed", error.message);
}
