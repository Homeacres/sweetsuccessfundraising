import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminCalendar } from "@/components/AdminCalendar";
import { AdminNav } from "@/components/AdminNav";
import { isAdminRequest } from "@/lib/admin-auth";
import { bookedEntry, buildMonthView, currentMonth, dateOnly, entriesForMode, requestedEntry, type CalendarEntry, type CalendarMode, type OpenWindow } from "@/lib/calendar";
import { readFulfillmentSettings } from "@/lib/fulfillment-clock";
import { todayInEdmonton } from "@/lib/dates";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Calendar", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string; view?: string }> }) {
  if (!(await isAdminRequest())) redirect("/admin/login");
  const { month: requested, view: requestedView } = await searchParams;
  const savedView = (await cookies()).get("ssf_calendar_view")?.value;
  const mode: CalendarMode = requestedView === "selling" || requestedView === "fulfillment"
    ? requestedView
    : savedView === "selling" ? "selling" : "fulfillment";
  const today = todayInEdmonton();
  const month = /^\d{4}-\d{2}$/.test(requested || "") ? requested! : currentMonth(today);
  const db = supabaseAdmin();
  const [campaigns, organizers, windows, config] = await Promise.all([
    db.from("campaigns").select("campaign_id, campaign_name, sport, status, start_date, end_date, shipping_method"),
    db.from("organizers").select("organizer_id, first_name, last_name, organization_name, requested_window_id, review_status").eq("review_status", "pending"),
    db.from("launch_windows").select("window_id, label, start_date, end_date, is_open"),
    db.from("platform_config").select("key, value").in("key", ["fulfillment_days", "fulfillment_goal_days"]),
  ]);
  if (campaigns.error) throw campaigns.error;
  if (organizers.error) throw organizers.error;
  if (windows.error) throw windows.error;
  const settings = readFulfillmentSettings(config.error ? [] : config.data);

  const byWindow = new Map((windows.data ?? []).map((row) => [row.window_id, row]));
  const entries: CalendarEntry[] = [];
  for (const row of campaigns.data ?? []) {
    const entry = bookedEntry({
      id: row.campaign_id,
      name: row.campaign_name,
      sport: row.sport,
      status: String(row.status),
      start: row.start_date || "",
      end: row.end_date || "",
      shippingMethod: row.shipping_method,
    }, today, settings);
    if (entry) entries.push(entry);
  }
  for (const row of organizers.data ?? []) {
    const window = row.requested_window_id ? byWindow.get(row.requested_window_id) : undefined;
    if (!window) continue;
    const entry = requestedEntry({
      id: row.organizer_id,
      organization: row.organization_name || "",
      contact: `${row.first_name || ""} ${row.last_name || ""}`,
      start: window.start_date,
      end: window.end_date,
    });
    if (entry) entries.push(entry);
  }
  const open: OpenWindow[] = [];
  for (const row of windows.data ?? []) {
    if (!row.is_open) continue;
    const start = dateOnly(row.start_date);
    const end = dateOnly(row.end_date);
    if (!start || !end) continue;
    open.push({ id: row.window_id, label: row.label, start, end });
  }
  const shown = entriesForMode(entries, mode);
  const view = buildMonthView(month, today, shown, mode === "selling" ? open : []) ?? buildMonthView(currentMonth(today), today, shown, mode === "selling" ? open : []);
  if (!view) throw new Error("Calendar month is not valid");

  return (
    <main className="page wrap calendar-page">
      <div className="calendar-head no-print">
        <h1>Calendar</h1>
        <form action="/api/admin/logout" method="post"><button className="btn btn-ghost" type="submit">Sign out</button></form>
      </div>
      <AdminNav />
      <AdminCalendar view={view} mode={mode} />
    </main>
  );
}
