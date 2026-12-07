import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fulfillmentPatch, nextFulfillmentStep, parseShipForm } from "@/lib/campaign-fulfillment";
import { campaignDisplay, groupCampaigns } from "@/lib/campaign-stage";

const now = "2026-12-07T18:00:00.000Z";
const today = "2026-12-07";

describe("fulfillment steps", () => {
  it("allows only the next step and stamps each time once", () => {
    expect(nextFulfillmentStep("active")).toBeNull();
    expect(nextFulfillmentStep("closed")).toBe("packing");
    expect(nextFulfillmentStep("packing")).toBe("shipped");
    expect(nextFulfillmentStep("shipped")).toBe("delivered");
    expect(nextFulfillmentStep("delivered")).toBeNull();
    expect(nextFulfillmentStep("paid_out")).toBeNull();

    const packing = fulfillmentPatch("packing", now);
    expect(packing).toEqual({ from: "closed", stamp: "packing_at", patch: { status: "packing", packing_at: now } });
    const shipped = fulfillmentPatch("shipped", now, { method: "we_deliver", carrier: null, tracking: null, costCents: null });
    expect(shipped?.from).toBe("packing");
    expect(shipped?.stamp).toBe("shipped_at");
    expect(shipped?.patch.status).toBe("shipped");
    expect(fulfillmentPatch("delivered", now)?.from).toBe("shipped");
    expect(fulfillmentPatch("shipped", now)).toBeNull();

    for (const file of ["packing", "shipped", "delivered"]) {
      const source = readFileSync(`app/api/admin/campaigns/[campaignId]/${file}/route.ts`, "utf8");
      expect(source.indexOf("isAdminRequest")).toBeLessThan(source.indexOf(".update("));
      expect(source).toContain(".is(step.stamp, null)");
      expect(source).toContain('.eq("status", step.from)');
    }
  });

  it("requires a method, a courier carrier, and stores dollars as cents", () => {
    expect(parseShipForm({ method: "", carrier: "", tracking: "", cost: "" }).ok).toBe(false);
    expect(parseShipForm({ method: "courier", carrier: "", tracking: "1Z", cost: "" })).toEqual({ ok: false, error: "carrier" });
    expect(parseShipForm({ method: "courier", carrier: "Canada Post", tracking: "", cost: "12.50" })).toEqual({
      ok: true,
      fields: { method: "courier", carrier: "Canada Post", tracking: null, costCents: 1250 },
    });
    expect(parseShipForm({ method: "group_pickup", carrier: "ignored", tracking: "nope", cost: "" })).toEqual({
      ok: true,
      fields: { method: "group_pickup", carrier: null, tracking: null, costCents: null },
    });
    expect(parseShipForm({ method: "we_deliver", carrier: "", tracking: "", cost: "12.5" })).toMatchObject({ ok: true, fields: { costCents: 1250 } });
    expect(parseShipForm({ method: "we_deliver", carrier: "", tracking: "", cost: "12.555" }).ok).toBe(false);
    expect(parseShipForm({ method: "we_deliver", carrier: "", tracking: "", cost: "-1" }).ok).toBe(false);
  });

  it("keeps a past end date out of Completed until it is delivered or paid out", () => {
    expect(campaignDisplay({ status: "active", start: "2026-10-27", end: "2026-11-26", today }).label).toBe("Closed - needs packing");
    expect(campaignDisplay({ status: "closed", start: "2026-11-01", end: "2026-11-20", today }).label).toBe("Closed - needs packing");
    expect(campaignDisplay({ status: "packing", start: "2026-11-01", end: "2026-11-20", today }).tone).toBe("packing");
    expect(campaignDisplay({ status: "shipped", start: "2026-11-01", end: "2026-11-20", today, shippingMethod: "courier" }).label).toBe("Shipped");
    expect(campaignDisplay({ status: "shipped", start: "2026-11-01", end: "2026-11-20", today, shippingMethod: "group_pickup" }).label).toBe("Ready for pickup");
    expect(campaignDisplay({ status: "delivered", start: "2026-12-01", end: "2026-12-20", today }).done).toBe(true);
    expect(campaignDisplay({ status: "paid_out", start: "2026-12-01", end: "2026-12-20", today }).done).toBe(true);
    expect(campaignDisplay({ status: "active", start: "2026-12-01", end: "2026-12-20", today }).label).toBe("Live");

    const grouped = groupCampaigns([
      { name: "Past", status: "active", start: "2026-10-01", end: "2026-11-01", shippingMethod: null },
      { name: "Now", status: "active", start: "2026-12-01", end: "2026-12-20", shippingMethod: null },
      { name: "Done", status: "delivered", start: "2026-11-01", end: "2026-11-20", shippingMethod: "we_deliver" },
    ], today);
    expect(grouped.main.map((row) => row.name)).toEqual(["Now", "Past"]);
    expect(grouped.completed.map((row) => row.name)).toEqual(["Done"]);
    expect(grouped.main.find((row) => row.name === "Past")?.display.label).toBe("Closed - needs packing");
  });
});
