import { listedPhraseInText } from "@/lib/badge/near-text";

/**
 * Candy brand names that must not be printed on a badge.
 * Add or remove a quoted line to change the list.
 * Matching lives in lib/badge/near-text.ts.
 */
export const CANDY_BRANDS = [
  "skittles",
  "skittle",
  "mars",
  "wrigley",
  "starburst",
  "airheads",
  "nerds",
  "jolly rancher",
  "sour patch",
  "haribo",
  "trolli",
  "mike and ike",
  "life savers",
  "lifesavers",
  "gushers",
  "m&m",
  "mms",
  "smarties",
  "twizzlers",
  "swedish fish",
  "sweetarts",
  "laffy taffy",
  "warheads",
] as const;

/** The blocked brand, or null when the text is safe to print. */
export function brandInText(value: string): string | null {
  return listedPhraseInText(value, CANDY_BRANDS);
}

const PRODUCT_FIELDS = ["original", "berry", "sour"] as const;
export type ProductField = (typeof PRODUCT_FIELDS)[number];

export type BadgeTextFields = {
  names?: Partial<Record<ProductField, string>>;
  groupName?: string;
};

export type BadgeTextField = ProductField | "groupName";

/** Every typed badge string. Add a field here when new text can be printed. */
export function blockedBadgeFields(fields: BadgeTextFields): BadgeTextField[] {
  const blocked: BadgeTextField[] = [];
  for (const field of PRODUCT_FIELDS) {
    if (brandInText(fields.names?.[field] ?? "")) blocked.push(field);
  }
  if (brandInText(fields.groupName ?? "")) blocked.push("groupName");
  return blocked;
}
