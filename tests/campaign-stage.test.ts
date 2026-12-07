import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { campaignDisplay, groupCampaigns } from "@/lib/campaign-stage";

const today = "2026-12-07";

describe("campaign stage", () => {
  it("colours coming, live, packing, shipped, and complete", () => {
    expect(campaignDisplay({ status: "active", start: "2026-12-20", end: "2027-01-01", today }).label).toBe("Coming");
    expect(campaignDisplay({ status: "applied", start: "2026-12-20", end: "2027-01-01", today }).tone).toBe("coming");
    expect(campaignDisplay({ status: "active", start: "2026-12-07", end: "2026-12-10", today }).label).toBe("Live");
    expect(campaignDisplay({ status: "active", start: "2026-10-27", end: "2026-11-26", today }).label).toBe("Closed - needs packing");
    expect(campaignDisplay({ status: "active", start: "2026-10-27", end: "2026-11-26", today }).done).toBe(false);
    expect(campaignDisplay({ status: "closed", start: "2026-12-01", end: "2026-12-20", today }).label).toBe("Closed - needs packing");
    expect(campaignDisplay({ status: "packing", start: "2026-12-01", end: "2026-12-20", today }).label).toBe("Packing");
    expect(campaignDisplay({ status: "shipped", start: "2026-12-01", end: "2026-12-20", today, shippingMethod: "group_pickup" }).label).toBe("Ready for pickup");
    expect(campaignDisplay({ status: "paid_out", start: "2026-12-01", end: "2026-12-20", today }).done).toBe(true);
  });

  it("lists live first and only hides delivered or paid-out campaigns", () => {
    const grouped = groupCampaigns([
      { name: "Finished", status: "delivered", start: "2026-10-01", end: "2026-11-01", shippingMethod: null },
      { name: "Later", status: "applied", start: "2026-12-20", end: "2027-01-05", shippingMethod: null },
      { name: "Now", status: "active", start: "2026-12-01", end: "2026-12-20", shippingMethod: null },
      { name: "Past", status: "active", start: "2026-10-01", end: "2026-11-01", shippingMethod: null },
    ], today);
    expect(grouped.main.map((row) => `${row.display.tone}:${row.name}`)).toEqual(["live:Now", "coming:Later", "packing:Past"]);
    expect(grouped.completed.map((row) => row.name)).toEqual(["Finished"]);
    const page = readFileSync("app/admin/page.tsx", "utf8");
    expect(page).toContain("Completed (");
    expect(page).toContain("stage-pill");
    expect(page).not.toContain(".update(");
    expect(readFileSync("components/AdminCalendar.tsx", "utf8")).toContain("Requested");
    expect(readFileSync("components/AdminCalendar.tsx", "utf8")).toContain("Packing");
  });
});
