import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appUrl } from "@/lib/env";

const OLD_HOST = "https://sweetsuccessfundraising-git-cur-793878-chris-o-brien-s-projects.vercel.app";
const BRANCH_HOST = "sweetsuccessfundraising-git-cur-224191-chris-o-brien-s-projects.vercel.app";

describe("app origin", () => {
  it("uses the preview branch host and ignores NEXT_PUBLIC_APP_URL", () => {
    expect(appUrl({
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_APP_URL: OLD_HOST,
      VERCEL_BRANCH_URL: BRANCH_HOST,
      VERCEL_URL: "sweetsuccessfundraising-abc123.vercel.app",
    })).toBe(`https://${BRANCH_HOST}`);
    expect(appUrl({
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_APP_URL: OLD_HOST,
      VERCEL_URL: "sweetsuccessfundraising-abc123.vercel.app",
    })).toBe("https://sweetsuccessfundraising-abc123.vercel.app");
  });

  it("keeps the public site URL in production and locally", () => {
    expect(appUrl({
      VERCEL_ENV: "production",
      NEXT_PUBLIC_APP_URL: "https://sweetsuccessfundraising.com",
      VERCEL_BRANCH_URL: BRANCH_HOST,
      VERCEL_URL: "sweetsuccessfundraising-abc123.vercel.app",
    })).toBe("https://sweetsuccessfundraising.com");
    expect(appUrl({ NEXT_PUBLIC_APP_URL: "http://localhost:3000" })).toBe("http://localhost:3000");
  });

  it("does not hard-code the old preview host, and preview navigation stays relative", () => {
    const page = readFileSync("app/admin/preview-links/page.tsx", "utf8");
    expect(page).not.toContain("793878");
    expect(page).not.toContain("appUrl(");
    expect(page).toContain('href={`/p/join/${tokenOf(links.signupUrl)}`}');
    expect(readFileSync("lib/env.ts", "utf8")).toContain("VERCEL_BRANCH_URL");
  });
});
