import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { campaignStage, groupCampaigns } from "@/lib/campaign-stage";

const today = "2026-12-07";

describe("campaign stage", () => {
  it("colours coming, live, and complete from status and Edmonton today", () => {
    expect(campaignStage({ status: "active", start: "2026-12-20", end: "2027-01-01", today })).toBe("coming");
    expect(campaignStage({ status: "applied", start: "2026-12-20", end: "2027-01-01", today })).toBe("coming");
    expect(campaignStage({ status: "active", start: "2026-12-07", end: "2026-12-10", today })).toBe("live");
    expect(campaignStage({ status: "active", start: "2026-11-01", end: "2027-01-25", today })).toBe("live");
    expect(campaignStage({ status: "active", start: "2026-10-27", end: "2026-11-26", today })).toBe("complete");
    expect(campaignStage({ status: "closed", start: "2026-12-01", end: "2026-12-20", today })).toBe("complete");
    expect(campaignStage({ status: "paid_out", start: "2026-12-01", end: "2026-12-20", today })).toBe("complete");
  });

  it("lists live before coming and tucks complete campaigns away", () => {
    const grouped = groupCampaigns([
      { name: "Finished", status: "active", start: "2026-10-01", end: "2026-11-01" },
      { name: "Later", status: "applied", start: "2026-12-20", end: "2027-01-05" },
      { name: "Now", status: "active", start: "2026-12-01", end: "2026-12-20" },
      { name: "Soon", status: "active", start: "2026-12-15", end: "2027-01-02" },
    ], today);
    expect(grouped.main.map((row) => `${row.stage}:${row.name}`)).toEqual(["live:Now", "coming:Soon", "coming:Later"]);
    expect(grouped.completed.map((row) => row.name)).toEqual(["Finished"]);
    const page = readFileSync("app/admin/page.tsx", "utf8");
    expect(page).toContain("Completed (");
    expect(page).toContain("stage-pill");
    expect(page).not.toContain(".update(");
    expect(readFileSync("components/AdminCalendar.tsx", "utf8")).toContain("Requested");
    expect(readFileSync("components/AdminCalendar.tsx", "utf8")).toContain("Coming");
  });
});
