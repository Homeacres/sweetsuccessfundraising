import { redirect } from "next/navigation";
import { organizerActionSecret, verifyOrganizerAction } from "@/lib/organizer-token";
import { participantSlug } from "@/lib/roster";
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
    last: String(form.get("childLast") || "").trim().slice(0, 1),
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
  await db.from("campaign_participants").insert({
    campaign_id: campaignId,
    family_id: familyId,
    player_first_name: participant.first,
    player_last_name: participant.last,
    player_slug: slug,
    hide_last_name: true,
    leaderboard_opt_in: optedIn,
  });
  redirect(`/p/join/${token}?done=1`);
}
