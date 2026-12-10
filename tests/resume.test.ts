import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resumeEstimateEmail } from "@/lib/email/copy";
import { resumeFoundNote, resumeLookupResponse } from "@/lib/resume";
import { resumeEmailsEnabled } from "@/lib/resume-copy";
import { signResumeToken, verifyResumeToken } from "@/lib/resume-token";

const SECRET = "test-secret";
const ORGANIZER = "11111111-1111-4111-8111-111111111111";

describe("resume link", () => {
  it("signs a link that expires and can be used only with the same secret", () => {
    const now = Date.parse("2026-12-07T12:00:00Z");
    const token = signResumeToken(ORGANIZER, SECRET, now);
    expect(verifyResumeToken(token, SECRET, now + 60_000)?.organizerId).toBe(ORGANIZER);
    expect(verifyResumeToken(token, SECRET, now + 25 * 60 * 60 * 1000)).toBeNull();
    expect(verifyResumeToken(`${token}x`, SECRET, now)).toBeNull();
    expect(verifyResumeToken(token, "other-secret", now)).toBeNull();
  });

  it("uses the same answer whether or not the email is on file", () => {
    expect(resumeLookupResponse()).toEqual({ ok: true });
    expect(JSON.stringify(resumeLookupResponse())).not.toMatch(/already|exists|found/i);
  });

  it("keeps the resume letter as placeholder copy with the family sign-off", () => {
    const mail = resumeEstimateEmail({ firstName: "Pat", url: "https://preview.example/?resume=token" });
    expect(mail.subject.startsWith("[PLACEHOLDER — CORA]")).toBe(true);
    expect(mail.text).toContain("[PLACEHOLDER — CORA]");
    expect(mail.text).toContain("The Sweet Success Family");
    expect(mail.text).toContain("https://preview.example/?resume=token");
    expect(resumeFoundNote()).toBe("We found your earlier estimate — check your email for a link to pick up where you left off");
    expect(resumeEmailsEnabled({})).toBe(false);
    expect(resumeEmailsEnabled({ RESUME_EMAIL_ENABLED: "true" })).toBe(true);
    expect(readFileSync("components/ApplyForm.tsx", "utf8")).toContain("resumeEmails");
    expect(readFileSync("lib/resume.ts", "utf8")).toContain("resumeEmailsEnabled");
  });
});
