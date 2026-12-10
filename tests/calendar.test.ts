import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bookedEntry, buildMonthView, requestedEntry, type CalendarEntry, type OpenWindow } from "@/lib/calendar";

const today = "2026-12-07";
const booked = [
  entry(bookedEntry({ id: "u11", name: "TEST Hawks U11", sport: "Hockey", status: "active", start: "2026-10-27", end: "2026-11-26" }, today)),
  entry(bookedEntry({ id: "dance", name: "TEST Hawks Dance", sport: "Dance", status: "active", start: "2026-11-01", end: "2027-01-25" }, today)),
  entry(bookedEntry({ id: "bob", name: "TEST Bob QA", sport: "Scouts or cadets", status: "active", start: "2026-11-10", end: "2026-12-10" }, today)),
];

const requested = [
  entry(requestedEntry({ id: "late", organization: "Hawks", contact: "Pat Lee", start: "2026-11-23", end: "2026-12-07" })),
  entry(requestedEntry({ id: "early", organization: "Cubs", contact: "Sam Roy", start: "2026-12-01", end: "2026-12-14" })),
  entry(requestedEntry({ id: "jan", organization: "Band", contact: "Jo Kim", start: "2027-01-11", end: "2027-01-25" })),
];

const windows: OpenWindow[] = [
  { id: "late", label: "TEST Late Nov", start: "2026-11-23", end: "2026-12-07" },
  { id: "early", label: "TEST Early Dec", start: "2026-12-01", end: "2026-12-14" },
  { id: "jan", label: "TEST Jan", start: "2027-01-11", end: "2027-01-25" },
];

describe("admin calendar", () => {
  it("counts December bookings and requests, and links each one", () => {
    const view = buildMonthView("2026-12", "2026-12-07", [...booked, ...requested], windows);
    expect(view).not.toBeNull();
    expect(view?.bookedCount).toBe(2);
    expect(view?.requestedCount).toBe(2);
    expect(view?.label).toBe("December 2026");
    expect(view?.prev).toBe("2026-11");
    expect(view?.next).toBe("2027-01");
    const first = view?.agenda[0];
    expect(first?.start).toBe("2026-12-01");
    expect(first?.end).toBe("2026-12-06");
    expect(first?.windows).toEqual(["TEST Late Nov", "TEST Early Dec"]);
    expect(first?.items.map((item) => item.id)).toEqual(["dance", "bob", "late", "early"]);
    expect(first?.items.find((item) => item.id === "dance")?.href).toBe("/admin/campaigns/dance");
    expect(first?.items.find((item) => item.id === "dance")?.stage).toBe("live");
    expect(first?.items.find((item) => item.id === "bob")?.stage).toBe("live");
    expect(booked.find((item) => item.id === "u11")?.stage).toBe("packing");
    expect(booked.find((item) => item.id === "u11")?.detail).toBe("Hockey · Closed - needs packing");
    expect(first?.items.find((item) => item.id === "late")?.stage).toBeNull();
    expect(first?.items.find((item) => item.id === "late")?.href).toBe("/admin/reviews");
    expect(first?.items.find((item) => item.id === "late")?.title).toBe("Hawks · Pat Lee");
    expect(view?.agenda.some((week) => week.items.some((item) => item.id === "u11"))).toBe(false);
    expect(view?.grid[0].days[0].date).toBe("2026-11-30");
    expect(view?.grid[0].days[1].inMonth).toBe(true);
    expect(view?.grid[0].days[1].open).toBe(true);
    expect(view?.grid[1].days[0].today).toBe(true);
  });

  it("drops a campaign with no dates and a request with no window dates", () => {
    expect(bookedEntry({ id: "x", name: "Open", sport: "Hockey", status: "draft", start: "", end: "" }, today)).toBeNull();
    expect(requestedEntry({ id: "y", organization: "", contact: "Ada", start: "2026-12-02", end: "2026-12-01" })).toBeNull();
    expect(buildMonthView("2026-13", "2026-12-07", [], [])).toBeNull();
  });

  it("is the second admin link and checks the admin cookie before reading", () => {
    const nav = readFileSync("components/AdminNav.tsx", "utf8");
    const campaigns = nav.indexOf('href="/admin"');
    const calendar = nav.indexOf('href="/admin/calendar"');
    const applications = nav.indexOf('href="/admin/applications"');
    expect(calendar).toBeGreaterThan(campaigns);
    expect(applications).toBeGreaterThan(calendar);
    const page = readFileSync("app/admin/calendar/page.tsx", "utf8");
    expect(page.indexOf("isAdminRequest")).toBeLessThan(page.indexOf('from("campaigns")'));
    expect(page).not.toContain(".insert(");
    expect(page).not.toContain(".update(");
  });
});

function entry(value: CalendarEntry | null): CalendarEntry {
  if (!value) throw new Error("expected an entry");
  return value;
}
