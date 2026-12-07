import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminNav } from "@/components/AdminNav";
import { isAdminRequest } from "@/lib/admin-auth";
import { groupCampaigns, type CampaignDisplay } from "@/lib/campaign-stage";
import { formatUserDate, todayInEdmonton } from "@/lib/dates";
import { formatTeamCad } from "@/lib/money";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Campaigns", robots: { index: false, follow: false } };

export default async function AdminHome() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("campaigns")
    .select("campaign_id, campaign_name, team_slug, sport, status, start_date, end_date, goal_cad, team_raised_cents, shipping_method")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const grouped = groupCampaigns(
    (data ?? []).map((campaign) => ({
      ...campaign,
      status: String(campaign.status),
      start: campaign.start_date,
      end: campaign.end_date,
      name: campaign.campaign_name,
      shippingMethod: campaign.shipping_method,
    })),
    todayInEdmonton(),
  );

  return (
    <main className="page wrap">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }} className="no-print">
        <h1>Campaigns</h1>
        <form action="/api/admin/logout" method="post"><button className="btn btn-ghost" type="submit">Sign out</button></form>
      </div>
      <AdminNav />
      <ul className="calendar-key">
        <li><span className="calendar-swatch coming" aria-hidden="true" /> Coming</li>
        <li><span className="calendar-swatch live" aria-hidden="true" /> Live</li>
        <li><span className="calendar-swatch packing" aria-hidden="true" /> Packing</li>
        <li><span className="calendar-swatch shipped" aria-hidden="true" /> Shipped</li>
        <li><span className="calendar-swatch complete" aria-hidden="true" /> Complete</li>
      </ul>
      {!(data ?? []).length ? (
        <p>No campaigns yet. Create one in Supabase, with a team slug and participants, before the shop can sell.</p>
      ) : (
        <>
          {grouped.main.length ? <CampaignTable rows={grouped.main} /> : <p>No campaigns in progress.</p>}
          {grouped.completed.length ? (
            <details className="completed-campaigns">
              <summary>Completed ({grouped.completed.length})</summary>
              <CampaignTable rows={grouped.completed} />
            </details>
          ) : null}
        </>
      )}
    </main>
  );
}

function CampaignTable({ rows }: { rows: Array<{ campaign_id: string; campaign_name: string; team_slug: string | null; sport: string | null; status: string; start_date: string | null; end_date: string | null; goal_cad: number | null; team_raised_cents: number | null; display: CampaignDisplay }> }) {
  return (
    <div className="table-wrap panel">
      <table>
        <thead>
          <tr><th>Team</th><th>Status</th><th>Dates</th><th>Team share</th></tr>
        </thead>
        <tbody>
          {rows.map((campaign) => (
            <tr key={campaign.campaign_id}>
              <td>
                <Link href={`/admin/campaigns/${campaign.campaign_id}`}>{campaign.campaign_name}</Link>
                <div className="muted">{campaign.sport}{campaign.team_slug ? ` · /t/${campaign.team_slug}` : ""}</div>
                <span className={`stage-pill stage-${campaign.display.tone}`}>{campaign.display.label}</span>
              </td>
              <td>{campaign.status}</td>
              <td>{formatUserDate(campaign.start_date) || "—"} → {formatUserDate(campaign.end_date) || "—"}</td>
              <td>{formatTeamCad(campaign.team_raised_cents ?? 0)} / {formatTeamCad(campaign.goal_cad ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
