export type StageTone = "coming" | "live" | "packing" | "shipped" | "complete";

export type CampaignDisplay = {
  tone: StageTone;
  label: string;
  /** Delivered or paid out. End date alone does not finish a campaign. */
  done: boolean;
};

/**
 * Display only. Coming is yellow, live is green, packing is orange, and a
 * closed campaign (or an active one past its end date) is orange
 * "Closed - needs packing". Shipped is blue. Delivered or paid out is red.
 */
export function campaignDisplay(input: {
  status: string;
  start: string | null;
  end: string | null;
  today: string;
  shippingMethod?: string | null;
}): CampaignDisplay {
  const status = input.status.trim().toLowerCase();
  if (status === "delivered" || status === "paid_out") {
    return { tone: "complete", label: "Complete", done: true };
  }
  if (status === "shipped") {
    const pickup = input.shippingMethod === "group_pickup";
    return { tone: "shipped", label: pickup ? "Ready for pickup" : "Shipped", done: false };
  }
  if (status === "packing") {
    return { tone: "packing", label: "Packing", done: false };
  }
  if (status === "closed") {
    return { tone: "packing", label: "Closed - needs packing", done: false };
  }
  if (input.end != null && input.end < input.today) {
    return { tone: "packing", label: "Closed - needs packing", done: false };
  }
  if (status === "active" && input.start != null && input.end != null && input.start <= input.today && input.today <= input.end) {
    return { tone: "live", label: "Live", done: false };
  }
  if ((status === "active" || status === "applied") && input.start != null && input.start > input.today) {
    return { tone: "coming", label: "Coming", done: false };
  }
  if (status === "active" || status === "applied") {
    return { tone: "coming", label: "Coming", done: false };
  }
  return { tone: "complete", label: "Complete", done: true };
}

export type StagedCampaign<T> = T & { display: CampaignDisplay };

export function groupCampaigns<T extends {
  status: string;
  start: string | null;
  end: string | null;
  name: string;
  shippingMethod?: string | null;
}>(rows: T[], today: string): { main: StagedCampaign<T>[]; completed: StagedCampaign<T>[] } {
  const staged = rows.map((row) => ({
    ...row,
    display: campaignDisplay({
      status: row.status,
      start: row.start,
      end: row.end,
      today,
      shippingMethod: row.shippingMethod,
    }),
  }));
  const main = staged.filter((row) => !row.display.done).sort(byMain);
  const completed = staged.filter((row) => row.display.done).sort(byCompleted);
  return { main, completed };
}

function byMain<T extends { display: CampaignDisplay; start: string | null; name: string }>(a: T, b: T): number {
  return toneRank(a.display.tone) - toneRank(b.display.tone) || compareDate(a.start, b.start) || a.name.localeCompare(b.name);
}

function byCompleted<T extends { end: string | null; name: string }>(a: T, b: T): number {
  return compareDate(b.end, a.end) || a.name.localeCompare(b.name);
}

function toneRank(tone: StageTone): number {
  if (tone === "live") return 0;
  if (tone === "coming") return 1;
  if (tone === "packing") return 2;
  if (tone === "shipped") return 3;
  return 4;
}

function compareDate(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return a < b ? -1 : 1;
}
