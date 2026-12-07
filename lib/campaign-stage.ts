export type CampaignStage = "coming" | "live" | "complete";

export const STAGE_LABEL: Record<CampaignStage, string> = {
  coming: "Coming",
  live: "Live",
  complete: "Complete",
};

/**
 * Display stage only. Closed or paid out is complete, and so is any campaign
 * whose end date is before today in America/Edmonton. Live is an active
 * campaign running today. Coming is active or applied with a future start.
 */
export function campaignStage(input: {
  status: string;
  start: string | null;
  end: string | null;
  today: string;
}): CampaignStage {
  const status = input.status.trim().toLowerCase();
  if (status === "closed" || status === "paid_out" || (input.end != null && input.end < input.today)) {
    return "complete";
  }
  if (status === "active" && input.start != null && input.end != null && input.start <= input.today && input.today <= input.end) {
    return "live";
  }
  if ((status === "active" || status === "applied") && input.start != null && input.start > input.today) {
    return "coming";
  }
  if (status === "active" || status === "applied") return "coming";
  return "complete";
}

export type StagedCampaign<T> = T & { stage: CampaignStage };

export function groupCampaigns<T extends { status: string; start: string | null; end: string | null; name: string }>(
  rows: T[],
  today: string,
): { main: StagedCampaign<T>[]; completed: StagedCampaign<T>[] } {
  const staged = rows.map((row) => ({ ...row, stage: campaignStage({ status: row.status, start: row.start, end: row.end, today }) }));
  const main = staged.filter((row) => row.stage !== "complete").sort(byMain);
  const completed = staged.filter((row) => row.stage === "complete").sort(byCompleted);
  return { main, completed };
}

function byMain<T extends { stage: CampaignStage; start: string | null; name: string }>(a: T, b: T): number {
  return stageRank(a.stage) - stageRank(b.stage) || compareDate(a.start, b.start) || a.name.localeCompare(b.name);
}

function byCompleted<T extends { end: string | null; name: string }>(a: T, b: T): number {
  return compareDate(b.end, a.end) || a.name.localeCompare(b.name);
}

function stageRank(stage: CampaignStage): number {
  if (stage === "live") return 0;
  if (stage === "coming") return 1;
  return 2;
}

function compareDate(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return a < b ? -1 : 1;
}
