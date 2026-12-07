import { describe, expect, it } from "vitest";
import { bookedEntry, buildMonthView, entriesForMode } from "@/lib/calendar";
import { fulfillmentClock, fulfillmentStats, readFulfillmentSettings } from "@/lib/fulfillment-clock";

const settings = { promiseDays: 14, goalDays: 7 };
const today = "2026-12-07";

describe("fulfillment clock", () => {
  it("reads the config numbers and falls back to 14 and 7", () => {
    expect(readFulfillmentSettings([{ key: "fulfillment_days", value: 14 }, { key: "fulfillment_goal_days", value: 7 }])).toEqual(settings);
    expect(readFulfillmentSettings([{ key: "fulfillment_days", value: "nope" }])).toEqual(settings);
    expect(readFulfillmentSettings(null)).toEqual(settings);
  });

  it("counts down, then marks past goal and overdue", () => {
    expect(fulfillmentClock({ status: "closed", end: "2026-12-01", deliveredAt: null, today, settings })?.text).toBe("Goal: 1 day left · Promise: 8 days left");
    expect(fulfillmentClock({ status: "packing", end: "2026-11-26", deliveredAt: null, today, settings })).toEqual({ kind: "past_goal", text: "Past goal" });
    expect(fulfillmentClock({ status: "shipped", end: "2026-11-01", deliveredAt: null, today, settings })).toEqual({ kind: "overdue", text: "OVERDUE" });
    expect(fulfillmentClock({ status: "active", end: "2026-11-01", deliveredAt: null, today, settings })).toBeNull();
    const delivered = fulfillmentClock({ status: "delivered", end: "2026-11-26", deliveredAt: "2026-12-01T18:00:00.000Z", today, settings });
    expect(delivered).toEqual({ kind: "delivered", text: "Delivered in 5 days", withinGoal: true });
  });

  it("summarizes deliveries and keeps the internal goal off the public pages", () => {
    const stats = fulfillmentStats([
      { status: "delivered", end: "2026-11-26", deliveredAt: "2026-12-01T18:00:00.000Z" },
      { status: "packing", end: "2026-11-01", deliveredAt: null },
    ], today, settings);
    expect(stats.deliveredCount).toBe(1);
    expect(stats.averageDays).toBe(5);
    expect(stats.goalPercent).toBe(100);
    expect(stats.promisePercent).toBe(100);
    expect(stats.inProgress).toBe(1);
    expect(stats.overdue).toBe(1);
    expect(fulfillmentStats([], today, settings).deliveredCount).toBe(0);
  });

  it("marks the goal faintly and the deliver-by date on the calendar", () => {
    const entry = bookedEntry({ id: "u11", name: "TEST Hawks U11", sport: "Hockey", status: "active", start: "2026-10-27", end: "2026-11-26" }, today, settings);
    const view = buildMonthView("2026-12", today, entry ? [entry] : [], []);
    const goalWeek = view?.agenda.find((week) => week.markers.some((marker) => marker.kind === "goal"));
    const promiseWeek = view?.agenda.find((week) => week.markers.some((marker) => marker.kind === "promise"));
    expect(goalWeek?.markers.some((marker) => marker.kind === "goal" && marker.name === "TEST Hawks U11")).toBe(true);
    expect(promiseWeek?.markers.some((marker) => marker.kind === "promise")).toBe(true);
    expect(entry?.goalOn).toBe("2026-12-03");
    expect(entry?.promiseOn).toBe("2026-12-10");
    const closing = bookedEntry({ id: "bob", name: "TEST Bob QA", sport: "Scouts or cadets", status: "active", start: "2026-11-10", end: "2026-12-10" }, today, settings);
    const closed = bookedEntry({ id: "old", name: "Closed", sport: "Hockey", status: "closed", start: "2026-10-01", end: "2026-11-01" }, today, settings);
    const fulfillment = entriesForMode([entry, closing, closed].filter((item) => item != null), "fulfillment");
    expect(fulfillment.map((item) => item.id)).toEqual(["bob", "old"]);
    expect(fulfillment.find((item) => item.id === "bob")?.detail).toContain("Closing soon");
    expect(fulfillment.find((item) => item.id === "bob")?.start).toBe("2026-12-24");
    const selling = entriesForMode([entry, closing, closed].filter((item) => item != null), "selling");
    expect(selling.map((item) => item.id)).toEqual(["bob"]);
  });
});
