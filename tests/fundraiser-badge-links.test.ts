import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { badgePreviewBytes, emailBadgeUrl } from "@/lib/badge-preview";
import { emailBadgeMarkup, supporterLinkEmail } from "@/lib/email/copy";
import { approvedEmail } from "@/lib/email/flow-copy";
import { DESIGN_BADGE_STEP } from "@/lib/email/prospect";

const TINY_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("confirmed fundraiser badge link", () => {
  it("puts the badge step first in the approval email", () => {
    const customizeUrl = "https://preview.example/o/customize/token";
    const mail = approvedEmail({
      firstName: "Pat",
      teamName: "TEST Hawks Dance",
      startWindow: "Nov 15",
      dashboardUrl: "https://preview.example/o/dashboard/token",
      customizeUrl,
      unsubscribeUrl: "https://preview.example/o/unsubscribe/token",
      sport: "Dance",
    });
    expect(DESIGN_BADGE_STEP).toContain("[PLACEHOLDER — CORA]");
    expect(mail.text.indexOf(DESIGN_BADGE_STEP)).toBeGreaterThan(-1);
    expect(mail.text.indexOf(customizeUrl)).toBeLessThan(mail.text.indexOf("Open your team dashboard"));
    expect(mail.html).toContain(`href="${customizeUrl}"`);
    expect(readFileSync("lib/flow-mail.ts", "utf8")).toContain("customizeUrl: links.customizeUrl");
    expect(readFileSync("app/api/admin/applications/[organizerId]/approve/route.ts", "utf8")).toContain("sendApprovedPack");
  });

  it("shows candy names in the parent email and only a remote badge image", () => {
    const safe = supporterLinkEmail({
      firstName: "Pat",
      participantName: "Riley Alvarez",
      url: "https://preview.example/s/token",
      candyNames: ["Hawks Crunch", "Hawks Berry"],
      badgeUrl: "https://preview.example/api/badge/preview/52c8f3da-7c14-4f57-a5ed-c2cf1182a213",
    });
    expect(safe.html).toContain("Hawks Crunch");
    expect(safe.html).toContain("<img ");
    expect(safe.html).not.toContain("data:");
    const unsafe = supporterLinkEmail({
      firstName: "Pat",
      participantName: "Riley Alvarez",
      url: "https://preview.example/s/token",
      badgeUrl: `data:image/png;base64,${TINY_PNG}`,
    });
    expect(unsafe.html).not.toContain("<img ");
    expect(emailBadgeMarkup(`data:image/png;base64,${TINY_PNG}`)).toBe("");
    expect(emailBadgeUrl("https://preview.example", "52c8f3da-7c14-4f57-a5ed-c2cf1182a213", `data:image/png;base64,${TINY_PNG}`)).toBe(
      "https://preview.example/api/badge/preview/52c8f3da-7c14-4f57-a5ed-c2cf1182a213",
    );
    expect(badgePreviewBytes("not-a-png")).toBeNull();
  });
});
