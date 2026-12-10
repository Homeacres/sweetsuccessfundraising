import { TeamDashboardView } from "@/components/FlowScreens";
import { shopCatalog } from "@/lib/catalog";
import { customerCandyName } from "@/lib/team-labels";
import { todayInEdmonton, formatUserDate } from "@/lib/dates";
import { appUrl, supabaseConfigured } from "@/lib/env";
import { shopPhase } from "@/lib/launch";
import { organizerActionSecret, signOrganizerAction, verifyOrganizerAction } from "@/lib/organizer-token";
import { supporterShopPath } from "@/lib/roster";
import { loadStarLines } from "@/lib/flow-run";
import { playerDisplayName } from "@/lib/names";
import { goalProgressLine, type Seller } from "@/lib/standings";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Team dashboard", robots: { index: false, follow: false } };

export default async function DashboardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const secret = organizerActionSecret();
  const parsed = secret ? verifyOrganizerAction(token, "dashboard", secret) : null;
  if (!parsed || !supabaseConfigured()) return <main className="page wrap"><h1>This link is not valid</h1></main>;
  const db = supabaseAdmin();
  const { data: campaignRows } = await db.from("campaigns").select("campaign_id, campaign_name, team_slug, sport, goal_cad, team_raised_cents, start_date, end_date, product_names, badge_preview").eq("organizer_id", parsed.organizerId).order("created_at", { ascending: true }).limit(1);
  const campaign = campaignRows?.[0];
  if (!campaign?.team_slug) return <main className="page wrap"><h1>Not approved yet</h1><p>The fundraiser is still in review.</p></main>;
  const { data: people } = await db.from("campaign_participants").select("cp_id, player_first_name, player_last_name, bags_sold, share_token, leaderboard_opt_in").eq("campaign_id", campaign.campaign_id);
  const sellers: Seller[] = (people ?? []).map((person) => ({
    id: person.cp_id,
    first: person.player_first_name,
    last: person.player_last_name,
    bags: person.bags_sold,
    optedIn: Boolean(person.leaderboard_opt_in),
  }));
  const stars = await loadStarLines(campaign.campaign_id, sellers);
  const phase = shopPhase(campaign.start_date, campaign.end_date, todayInEdmonton());
  const viewPhase = phase === "undated" ? "before" : phase;
  const catalog = campaign.sport ? await shopCatalog(campaign.sport) : null;
  const candyNames = catalog
    ? catalog.products.flatMap((product) => product.flavour ? [customerCandyName(campaign.product_names, product.productId, product.flavour)] : [])
    : [];
  return (
    <TeamDashboardView
      team={campaign.campaign_name}
      phase={viewPhase}
      startLabel={formatUserDate(campaign.start_date) || "Not set"}
      endLabel={formatUserDate(campaign.end_date) || "Not set"}
      progress={goalProgressLine(campaign.team_raised_cents || 0, campaign.goal_cad || 0)}
      periodStars={stars.period}
      overallStars={stars.overall}
      roster={(people ?? []).map((person) => ({
        name: playerDisplayName(person.player_first_name, person.player_last_name, false),
        href: person.share_token ? `${appUrl()}${supporterShopPath(person.share_token)}` : "",
      }))}
      customizeHref={secret ? `/o/customize/${signOrganizerAction(parsed.organizerId, "customize", secret)}` : undefined}
      badgePreview={campaign.badge_preview}
      candyNames={candyNames}
    />
  );
}
