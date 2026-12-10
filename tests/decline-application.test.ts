import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { declineApplication, declineSendEnv, type DeclineOrganizer, type DeclineRepo } from "@/lib/decline-application";
import { declineEmail, declineReplyTo, parseDeclineChoice } from "@/lib/decline-email";
import { resendBody } from "@/lib/email/send";

const WAITLIST = "https://sweetsuccessfundraising.com/";

function organizer(overrides: Partial<DeclineOrganizer> = {}): DeclineOrganizer {
  return {
    organizerId: "org-1",
    firstName: "Riley",
    email: "Riley@Example.invalid",
    organizationName: "Screenshot Sprites",
    unsubscribedAt: null,
    declinedAt: null,
    status: "applied",
    ...overrides,
  };
}

function memory(seed?: Partial<DeclineOrganizer>) {
  const org = organizer(seed);
  const logs: { recipient: string; status: string }[] = [];
  const repo: DeclineRepo = {
    async organizer() {
      return org;
    },
    async saveDecline(_id, patch) {
      org.status = "declined";
      org.organizationName = org.organizationName;
      (org as DeclineOrganizer & { reason?: string; note?: string | null }).reason = patch.declineReason;
      (org as DeclineOrganizer & { note?: string | null }).note = patch.declineNote;
      if (patch.declinedAt) org.declinedAt = patch.declinedAt;
    },
    async hasDeclineEmail(email) {
      return logs.some((row) => row.recipient === email.toLowerCase());
    },
    async logDeclineEmail(row) {
      logs.push({ recipient: row.recipient, status: row.status });
    },
  };
  return { org, logs, repo };
}

describe("decline email copy", () => {
  it("uses the approved subject, body, and reply-to", () => {
    const mail = declineEmail({
      firstName: "Riley",
      groupName: "Screenshot Sprites",
      reason: "dates_full",
      note: "This note is not sent",
      waitlistUrl: WAITLIST,
      replyTo: declineReplyTo({}),
    });
    expect(mail.subject).toBe("About your fundraiser application for Screenshot Sprites");
    expect(mail.text).toBe(`Hi Riley,

Thank you for applying to run a fundraiser with us for Screenshot Sprites. We really appreciate you thinking of us.

Unfortunately, we can't fit the dates you asked for. If other dates could work for your group, just reply to this email with a few options and we'll take a look.

Thanks again, and we're cheering for Screenshot Sprites.

The Sweet Success Family`);
    expect(mail.text).not.toContain("This note is not sent");
    expect(mail.headers["Reply-To"]).toBe("hello@sweetsuccessfundraising.com");
    expect(declineReplyTo({ REPLY_TO: "inbox@sweetsuccessfundraising.com" })).toBe("inbox@sweetsuccessfundraising.com");
    expect(mail.headers["Reply-To"]).not.toMatch(/gmail/i);
  });

  it("links the home page for outside our area and escapes an Other note", () => {
    const outside = declineEmail({
      firstName: "Riley",
      groupName: "Screenshot Sprites",
      reason: "outside_area",
      note: null,
      waitlistUrl: WAITLIST,
    });
    expect(outside.text).toContain(`You can join the waitlist for your area here: ${WAITLIST}`);
    const other = declineEmail({
      firstName: "Riley",
      groupName: "Screenshot Sprites",
      reason: "other",
      note: "Hello <b>there</b>",
      waitlistUrl: WAITLIST,
    });
    expect(other.text).toContain("Here's a note from our team:\n\nHello <b>there</b>\n\nIf you have any questions");
    expect(other.html).toContain("<p>Hello &lt;b&gt;there&lt;/b&gt;</p>");
    expect(other.html).not.toContain("<b>there</b>");
  });

  it("requires a note only for Other and ignores it for the other reasons", () => {
    expect(parseDeclineChoice("dates_full", "  leftover  ")).toEqual({ ok: true, reason: "dates_full", note: null });
    expect(parseDeclineChoice("other", "   ")).toEqual({ ok: false, error: "A note is required when the reason is Other." });
    expect(parseDeclineChoice("other", "x".repeat(501)).ok).toBe(false);
    expect(parseDeclineChoice("nope", "hi").ok).toBe(false);
  });
});

describe("decline send", () => {
  it("saves the decline, sends once, and a second decline does not send again", async () => {
    const store = memory();
    const sent: string[] = [];
    const send = async (message: { to: string }) => {
      sent.push(message.to);
      return "re_1";
    };
    const first = await declineApplication(store.repo, {
      organizerId: "org-1",
      reason: "other",
      note: "We need a coach contact.",
      now: "2026-12-07T20:00:00.000Z",
      env: { VERCEL_ENV: "preview" },
      waitlistUrl: WAITLIST,
    }, send);
    const second = await declineApplication(store.repo, {
      organizerId: "org-1",
      reason: "dates_full",
      note: "should not be stored",
      now: "2026-12-07T21:00:00.000Z",
      env: { VERCEL_ENV: "preview" },
      waitlistUrl: WAITLIST,
    }, send);
    expect(first).toEqual({ ok: true, email: "sent" });
    expect(second).toEqual({ ok: true, email: "skipped", reason: "already_sent" });
    expect(sent).toEqual(["Riley@Example.invalid"]);
    expect(store.org.declinedAt).toBe("2026-12-07T20:00:00.000Z");
    expect(store.org.status).toBe("declined");
    expect((store.org as { note?: string | null }).note).toBeNull();
    expect(store.logs).toEqual([{ recipient: "riley@example.invalid", status: "redirected" }]);
  });

  it("does not send when the organizer is unsubscribed, and says so", async () => {
    const store = memory({ unsubscribedAt: "2026-12-01T00:00:00.000Z" });
    const sent: string[] = [];
    const result = await declineApplication(store.repo, {
      organizerId: "org-1",
      reason: "not_a_fit",
      note: "",
      waitlistUrl: WAITLIST,
    }, async () => {
      sent.push("sent");
      return "re_1";
    });
    expect(result).toEqual({ ok: true, email: "skipped", reason: "unsubscribed" });
    expect(sent).toEqual([]);
    expect(store.org.status).toBe("declined");
    expect(store.logs).toHaveLength(0);
  });

  it("sends preview mail only to delivered@resend.dev", () => {
    const message = {
      to: "riley@example.invalid",
      subject: "About your fundraiser application for Screenshot Sprites",
      html: "<p>Hi</p>",
      text: "Hi",
      headers: { "Reply-To": "hello@sweetsuccessfundraising.com" },
    };
    const preview = resendBody(message, declineSendEnv({ VERCEL_ENV: "preview", EMAIL_TEST_RECIPIENT: "person@example.com" }));
    expect(preview.to).toEqual(["delivered@resend.dev"]);
    expect(preview.headers?.["Reply-To"]).toBe("hello@sweetsuccessfundraising.com");
    const local = resendBody(message, declineSendEnv({}));
    expect(local.to).toEqual(["delivered@resend.dev"]);
    const live = resendBody(message, declineSendEnv({ VERCEL_ENV: "production" }));
    expect(live.to).toEqual(["riley@example.invalid"]);
  });

  it("checks the admin session before declining", () => {
    const route = readFileSync("app/api/admin/applications/[organizerId]/decline/route.ts", "utf8");
    expect(route.indexOf("isAdminRequest")).toBeLessThan(route.indexOf("declineApplication"));
    expect(route).toContain('return new Response("Unauthorized", { status: 401 })');
    expect(readFileSync("components/AdminApplications.tsx", "utf8")).toContain("/decline");
  });
});
