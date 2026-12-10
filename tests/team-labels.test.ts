import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  customerCandyName,
  mergeTeamCandyNames,
  packingCandyLabel,
  parseTeamCandyName,
  stripTeamCandyName,
  withCustomerCandyNames,
} from "@/lib/team-labels";

const ORIGINAL = "29ce3a95-2e29-4d74-aac8-f4d1bb1a1c3d";
const BERRY = "90ded53c-3771-4d23-9230-2db740c9aa58";

describe("team candy labels", () => {
  it("keeps a clean name, strips odd characters, and refuses a candy brand", () => {
    expect(stripTeamCandyName("  Hawks★ Crunch!! ")).toBe("Hawks Crunch");
    expect(parseTeamCandyName("Hawks Crunch")).toEqual({ ok: true, name: "Hawks Crunch" });
    expect(parseTeamCandyName("   ")).toEqual({ ok: false, code: "empty" });
    expect(parseTeamCandyName("A".repeat(23)).ok).toBe(false);
    expect(parseTeamCandyName("Skittles Pop")).toEqual({ ok: false, code: "brand" });
  });

  it("reads a product id or a flavour slug, and otherwise uses the house name", () => {
    const stored = { Bag: "Celly Crunches", [ORIGINAL]: "Hawks Crunch", berry: "Club Berry" };
    expect(customerCandyName(stored, ORIGINAL, "original")).toBe("Hawks Crunch");
    expect(customerCandyName(stored, BERRY, "berry")).toBe("Club Berry");
    expect(customerCandyName(stored, "missing", "sour")).toBe("Sour");
    expect(customerCandyName({ [ORIGINAL]: "Skittles" }, ORIGINAL, "original")).toBe("Original");
  });

  it("merges names without dropping older keys, and packing keeps the house name", () => {
    const merged = mergeTeamCandyNames({ Bag: "Celly Crunches" }, [{ productId: ORIGINAL, name: "Hawks Crunch" }]);
    expect(merged.Bag).toBe("Celly Crunches");
    expect(merged[ORIGINAL]).toBe("Hawks Crunch");
    expect(packingCandyLabel("Hawks Crunch", "Original")).toBe("Hawks Crunch (Original)");
    expect(packingCandyLabel("Original", "Original")).toBe("Original");
    const labeled = withCustomerCandyNames(
      [{ productId: ORIGINAL, flavour: "original" as const, displayName: "Celly Crunches" }],
      { [ORIGINAL]: "Hawks Crunch" },
    );
    expect(labeled[0].displayName).toBe("Hawks Crunch");
  });

  it("puts the name step and the badge builder on the organizer page", () => {
    const page = readFileSync("app/o/customize/[token]/page.tsx", "utf8");
    expect(page).toContain("<BadgeBuilder");
    expect(page).toContain("Share participant links");
    expect(readFileSync("app/o/dashboard/[token]/page.tsx", "utf8")).toContain('signOrganizerAction(parsed.organizerId, "customize"');
    expect(readFileSync("components/Shop.tsx", "utf8")).toContain("<TeamBadge");
    expect(readFileSync("supabase/migrations/20261209120000_campaign_badge_preview.sql", "utf8")).toContain("add column if not exists badge_preview");
  });
});
