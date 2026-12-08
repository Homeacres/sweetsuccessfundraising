import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dispatchParentLinks, parentLinkDue, parentLinkEmailType, type ParentLinkCandidate } from "@/lib/parent-link";

const today = "2026-12-08";

function row(overrides: Partial<ParentLinkCandidate> = {}): ParentLinkCandidate {
  return {
    cpId: "cp-1",
    shareToken: "a".repeat(32),
    parentEmail: "pat@example.com",
    parentFirst: "Pat",
    participantName: "Sam Lee",
    start: "2026-12-01",
    end: "2026-12-20",
    status: "active",
    ...overrides,
  };
}

describe("parent supporter link timing", () => {
  it("does not send at sign-up when the start date is still in the future", async () => {
    expect(parentLinkDue({ start: "2026-12-20", end: "2026-12-31", status: "active", today })).toBe(false);
    const sent: string[] = [];
    const result = await dispatchParentLinks({
      today,
      rows: [row({ start: "2026-12-20" })],
      alreadySent: new Set(),
      send: async (item) => {
        sent.push(item.cpId);
        return true;
      },
    });
    expect(result.sent).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("sends once when the start date is today or earlier", async () => {
    expect(parentLinkDue({ start: today, end: "2026-12-20", status: "active", today })).toBe(true);
    expect(parentLinkDue({ start: "2026-12-01", end: "2026-12-20", status: "active", today })).toBe(true);
    const already = new Set<string>();
    const sent: string[] = [];
    const first = await dispatchParentLinks({
      today,
      rows: [row()],
      alreadySent: already,
      send: async (item) => {
        sent.push(item.cpId);
        return true;
      },
    });
    expect(first.sent).toEqual(["cp-1"]);
    expect(parentLinkEmailType("cp-1")).toBe("parent_link:cp-1");
    expect(already.has("cp-1")).toBe(true);
  });

  it("does not send a second time for the same participant", async () => {
    const already = new Set<string>(["cp-1"]);
    const sent: string[] = [];
    const again = await dispatchParentLinks({
      today,
      rows: [row(), row({ cpId: "cp-2", participantName: "Jo Ng" })],
      alreadySent: already,
      send: async (item) => {
        sent.push(item.cpId);
        return true;
      },
    });
    expect(again.sent).toEqual(["cp-2"]);
    const third = await dispatchParentLinks({
      today,
      rows: [row(), row({ cpId: "cp-2" })],
      alreadySent: already,
      send: async (item) => {
        sent.push(item.cpId);
        return true;
      },
    });
    expect(third.sent).toEqual([]);
    expect(sent).toEqual(["cp-2"]);
  });

  it("runs from the morning cron and refuses a request without the cron secret", () => {
    const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: { path: string; schedule: string }[] };
    const job = vercel.crons.find((item) => item.path === "/api/cron/parent-links");
    expect(job?.schedule).toBe("0 14 * * *");
    const route = readFileSync("app/api/cron/parent-links/route.ts", "utf8");
    expect(route.indexOf("cronAuthorized")).toBeLessThan(route.indexOf("sendDueParentLinkEmails"));
    expect(readFileSync("app/api/p/join/route.ts", "utf8")).toContain("sendParentLinkIfDue");
  });

  it("skips a campaign that has ended or been cancelled", () => {
    expect(parentLinkDue({ start: "2026-12-01", end: "2026-12-07", status: "active", today })).toBe(false);
    expect(parentLinkDue({ start: "2026-12-01", end: "2026-12-20", status: "cancelled", today })).toBe(false);
    expect(parentLinkDue({ start: "2026-12-01", end: "2026-12-20", status: "closed", today })).toBe(false);
  });
});
