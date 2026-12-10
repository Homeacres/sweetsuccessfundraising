import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { alternateWindowEmail, approvedEmail, countdownEmail, finalDaysEmail, launchEmail, midpointEmail, parentInviteEmail, parkedEmail, progressEmail, requestReceivedEmail, wrapUpEmail, type FlowEmail, type LiveLinks } from "@/lib/email/flow-copy";
import { rosterDraftEmail } from "@/lib/email/prospect";
import { liveMailKind, shopPhase } from "@/lib/launch";
import { signOrganizerAction, verifyOrganizerAction } from "@/lib/organizer-token";
import { goalPercent, starSellerLine, starSellers, type Seller } from "@/lib/standings";

const sellers: Seller[] = [
  { id: "a", first: "Sam", last: "Lee", bags: 8, optedIn: true },
  { id: "b", first: "Jo", last: "Ng", bags: 5, optedIn: true },
  { id: "c", first: "Ada", last: "Kim", bags: 3, optedIn: true },
  { id: "d", first: "Bea", last: "Ott", bags: 9, optedIn: false },
  { id: "e", first: "Cy", last: "Wu", bags: 0, optedIn: true },
  { id: "f", first: "Max", last: "Ito", bags: 1, optedIn: true },
];

const base: LiveLinks = {
  firstName: "Pat",
  teamName: "Hawks",
  goal: "$2,000",
  goalPct: 40,
  daysLeft: 6,
  endDate: "Dec 15, 2026",
  salesTotal: "$800.00",
  periodStars: ["Sam L.", "Jo N."],
  overallStars: ["Sam L."],
  dashboardUrl: null,
  supporterLinks: [{ name: "Sam L.", url: "https://preview.example/t/hawks/sam-l" }],
  unsubscribeUrl: "https://preview.example/o/unsubscribe/token",
};

describe("star sellers", () => {
  it("lists at most three opted-in people with sales and never zeros", () => {
    expect(starSellers(sellers)).toEqual(["Sam Lee", "Jo Ng", "Ada Kim"]);
    expect(starSellers(sellers).join(" ")).not.toContain("Bea");
    expect(starSellers(sellers).join(" ")).not.toContain("Cy");
    expect(starSellers([{ id: "a", first: "Sam", last: "Lee", bags: 2, optedIn: true }])).toEqual(["Sam Lee"]);
    expect(starSellers([{ id: "a", first: "Sam", last: "Lee", bags: 0, optedIn: true }])).toEqual([]);
    expect(starSellerLine("Star sellers since our last update", [])).toBeNull();
    expect(goalPercent(80000, 200000)).toBe(40);
    expect(goalPercent(0, 200000)).toBe(0);
  });
});

describe("emails 12 to 15", () => {
  it("switches 12 to 14 at 100 percent and keeps dollars in the wrap-up only", () => {
    const under = progressEmail(base);
    expect(under.subject).toBe("Hawks is 40% of the way there!");
    expect(under.text).toContain("Hawks is at 40% of its goal.");
    expect(under.text).toContain("Star sellers since our last update: Sam L., Jo N.");
    expect(under.text).toContain("Unsubscribe:");
    expect(under.text).not.toContain("$800.00");

    const over = progressEmail({ ...base, goalPct: 100, periodStars: [] });
    expect(over.subject).toBe("Hawks passed its goal!");
    expect(over.text).toContain("Hawks has passed its goal (100%)!");
    expect(over.text).not.toContain("Star sellers");

    expect(midpointEmail({ ...base, goalPct: 120 }).subject).toBe("Hawks passed its goal!");
    expect(finalDaysEmail({ ...base, goalPct: 100 }).text.startsWith("Hi Pat,\n\nHawks has passed its goal (100%)!")).toBe(true);
    const wrap = wrapUpEmail(base);
    expect(wrap.text).toContain("together you raised $800.00 (40% of the goal)");
    expect(wrap.subject).toBe("Thank you from Hawks!");
    expect(under.text).toContain("Questions? Email hello@sweetsuccessfundraising.com.");
    expect(under.html).toContain('href="mailto:hello@sweetsuccessfundraising.com"');
    expect(readFileSync("app/page.tsx", "utf8")).toContain("Up and running fast");
    expect(readFileSync("app/page.tsx", "utf8")).not.toContain("48 hours");
    expect(under.text).toContain("The Sweet Success Family");
  });
});

describe("flow email shell and roster", () => {
  it("gives every flow email one heading equal to its subject", () => {
    const unsub = "https://example.invalid/unsubscribe";
    const mails: FlowEmail[] = [
      requestReceivedEmail({ firstName: "Pat", teamName: "TEST Hawks Dance", startWindow: "Nov 15", participants: 12, goal: "$2,000", unsubscribeUrl: unsub }),
      alternateWindowEmail({ firstName: "Pat", teamName: "TEST Hawks Dance", startWindow: "Nov 15", altWindow: "Dec 1", acceptUrl: "https://example.invalid/accept", pickUrl: "https://example.invalid/pick", unsubscribeUrl: unsub }),
      approvedEmail({ firstName: "Pat", teamName: "TEST Hawks Dance", startWindow: "Nov 15", dashboardUrl: "https://example.invalid/dash", unsubscribeUrl: unsub, sport: "Dance" }),
      parentInviteEmail({ teamName: "TEST Hawks Dance", startWindow: "Nov 15", goal: "$2,000", signupUrl: "https://example.invalid/join", unsubscribeUrl: unsub }),
      parkedEmail({ firstName: "Pat", teamName: "TEST Hawks Dance", estimateUrl: "https://example.invalid/start", unsubscribeUrl: unsub, waitlist: false }),
      countdownEmail({ firstName: "Pat", teamName: "TEST Hawks Dance", signedUp: 4, participants: 12, remaining: 8, daysToLaunch: 3, signupUrl: "https://example.invalid/join", dashboardUrl: "https://example.invalid/dash", unsubscribeUrl: unsub }),
      progressEmail(base),
      midpointEmail(base),
      finalDaysEmail(base),
      wrapUpEmail(base),
      launchEmail(base),
    ];
    for (const mail of mails) {
      const headings = [...mail.html.matchAll(/<h1>([^<]*)<\/h1>/g)].map((match) => match[1]);
      expect(headings).toEqual([mail.subject]);
    }
  });

  it("builds the approved pack as three emails and the roster has an unsubscribe link", () => {
    const roster = rosterDraftEmail({
      firstName: "Pat",
      teamName: "TEST Hawks Dance",
      rosterUrl: "https://example.invalid/roster",
      unsubscribeUrl: "https://example.invalid/unsubscribe",
    });
    const pack = [
      approvedEmail({ firstName: "Pat", teamName: "TEST Hawks Dance", startWindow: "Nov 15", dashboardUrl: "https://example.invalid/dash", unsubscribeUrl: "https://example.invalid/unsubscribe" }),
      parentInviteEmail({ teamName: "TEST Hawks Dance", startWindow: "Nov 15", goal: "$2,000", signupUrl: "https://example.invalid/join", unsubscribeUrl: "https://example.invalid/unsubscribe" }),
      roster,
    ];
    expect(pack).toHaveLength(3);
    expect(roster.text).toContain("Families sign up their own participants, and each one gets a link to share with supporters.");
    expect(roster.text).toContain("Bags are $12 (GST included), and your group keeps $5 on every bag. That's about 42% of every sale.");
    expect(roster.text).toContain("Unsubscribe: https://example.invalid/unsubscribe");
    expect(roster.text).not.toContain("Add participant names");
    expect(roster.html).toContain('href="https://example.invalid/unsubscribe"');
    expect(`${roster.subject}\n${roster.preview}\n${roster.text}\n${roster.html}`).not.toContain("DRAFT");
    const source = readFileSync("lib/flow-mail.ts", "utf8");
    const fn = source.slice(source.indexOf("async function sendApprovedPack"), source.indexOf("async function sendAlternateOffer"));
    expect(fn.indexOf("approvedEmail")).toBeLessThan(fn.indexOf("parentInviteEmail"));
    expect(fn.indexOf("parentInviteEmail")).toBeLessThan(fn.indexOf("sendRosterDraft"));
    expect(readFileSync("lib/roster-mail.ts", "utf8")).toContain('"prospect_roster"');
  });
});

describe("public sign-up token", () => {
  it("does not open the organizer dashboard", () => {
    const secret = "test-secret";
    const id = "11111111-1111-4111-8111-111111111111";
    const signup = signOrganizerAction(id, "signup", secret);
    expect(verifyOrganizerAction(signup, "signup", secret)?.organizerId).toBe(id);
    expect(verifyOrganizerAction(signup, "dashboard", secret)).toBeNull();
    expect(shopPhase("2026-12-01", "2026-12-20", "2026-11-01")).toBe("before");
    expect(shopPhase("2026-12-01", "2026-12-20", "2026-12-20")).toBe("open");
    expect(shopPhase("2026-12-01", "2026-12-20", "2026-12-21")).toBe("after");
    const form = readFileSync("components/FlowScreens.tsx", "utf8");
    expect(readFileSync("lib/launch.ts", "utf8")).toContain("OK to show my participant's name in group updates");
    expect(form).toContain('name="leaderboard"');
    expect(form).not.toContain("defaultChecked");
    const join = readFileSync("app/p/join/[token]/page.tsx", "utf8");
    const doneAt = join.indexOf("if (done && !adding)");
    const formAt = join.indexOf("<ParentSignupForm");
    expect(doneAt).toBeGreaterThan(-1);
    expect(formAt).toBeGreaterThan(doneAt);
    expect(readFileSync("components/ConfirmRequestForm.tsx", "utf8")).toContain("Confirm your fundraiser");
    expect(readFileSync("components/ConfirmRequestForm.tsx", "utf8")).toContain("Send my request");
    expect(readFileSync("components/ConfirmRequestForm.tsx", "utf8")).toContain("disabled={pending}");
    expect(readFileSync("lib/confirm-copy.ts", "utf8")).toContain("We've got your ${team} request!");
    expect(readFileSync("lib/confirm-copy.ts", "utf8")).toContain("confirm your start window ${shortly}");
    expect(readFileSync("app/api/o/start/route.ts", "utf8")).not.toContain("redirect(");
    expect(readFileSync("app/api/o/start/route.ts", "utf8")).toContain("is(\"request_submitted_at\", null)");
    expect(readFileSync("app/api/apply/route.ts", "utf8")).toContain("after(");
    expect(readFileSync("components/FlowScreens.tsx", "utf8")).not.toContain("48 hours");
    expect(readFileSync("components/FlowScreens.tsx", "utf8")).not.toContain("is not on sale yet");
    expect(readFileSync("components/FlowScreens.tsx", "utf8")).toContain("Not right now");
    expect(readFileSync("app/o/start/[token]/page.tsx", "utf8")).toContain("first_name");
    const signupForm = readFileSync("components/FlowScreens.tsx", "utf8");
    const names = readFileSync("components/ParticipantNameFields.tsx", "utf8");
    expect(signupForm).not.toMatch(/\b(child|children|kid|kids)\b/i);
    expect(names).toContain("Same as parent");
    expect(names).toContain("Participant first name");
    expect(names).toContain("Participant last name");
    expect(readFileSync("lib/email/copy.ts", "utf8")).toContain("[PLACEHOLDER — CORA] Your participant's supporter link");
    expect(readFileSync("app/api/p/join/route.ts", "utf8")).toContain("supporter link email failed");
    expect(names).not.toMatch(/\b(child|children|kid|kids)\b/i);
    expect(readFileSync("app/api/p/join/route.ts", "utf8")).not.toContain("child2First");
    expect(join).not.toContain("done=1&add=1");
    expect(readFileSync("supabase/migrations/20261109140000_leaderboard_opt_in.sql", "utf8")).toContain("leaderboard_opt_in boolean not null default false");
    const request = requestReceivedEmail({
      firstName: "Pat",
      teamName: "Hawks",
      startWindow: "Nov 15",
      participants: 18,
      goal: "$2,000",
      unsubscribeUrl: "https://preview.example/o/unsubscribe/token",
    });
    expect(request.subject).toBe("We've got your Hawks request");
    expect(request.preview).toContain("shortly");
    expect(request.text).not.toContain("DRAFT");
    expect(liveMailKind({
      today: "2026-12-01",
      start: "2026-12-01",
      end: "2026-12-20",
      launchSent: false,
      lastProgressOn: null,
      midpointSent: false,
      finalSent: false,
      wrapSent: false,
    })).toBe("launch");
    expect(liveMailKind({
      today: "2026-12-21",
      start: "2026-12-01",
      end: "2026-12-20",
      launchSent: true,
      lastProgressOn: "2026-12-14",
      midpointSent: true,
      finalSent: true,
      wrapSent: false,
    })).toBe("wrap");
  });
});
