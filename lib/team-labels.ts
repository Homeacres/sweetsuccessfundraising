import { flavourForSort, type FlavourBand } from "@/components/product-photos";
import { brandInText } from "@/lib/badge/brand-names";
import { inappropriateInText } from "@/lib/badge/blocked-words";
import { NAME_MAX } from "@/lib/badge/spec";

/** House names. Custom names are labels on top of these same products. */
export const HOUSE_CANDY_NAME: Record<FlavourBand, string> = {
  original: "Original",
  berry: "Berry",
  sour: "Sour",
};

const DROP_ODD = /[^\p{L}\p{N} '&-]+/gu;

export function stripTeamCandyName(raw: string): string {
  return raw.normalize("NFKC").replace(DROP_ODD, " ").replace(/\s+/g, " ").trim();
}

export type CandyNameCode = "empty" | "long" | "brand" | "inappropriate";

export function parseTeamCandyName(raw: string): { ok: true; name: string } | { ok: false; code: CandyNameCode } {
  const name = stripTeamCandyName(raw);
  if (!name) return { ok: false, code: "empty" };
  if ([...name].length > NAME_MAX) return { ok: false, code: "long" };
  if (brandInText(name)) return { ok: false, code: "brand" };
  if (inappropriateInText(name)) return { ok: false, code: "inappropriate" };
  return { ok: true, name };
}

function recordOf(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/** A saved label keyed by product id or flavour slug. Anything else is ignored. */
export function storedTeamCandyName(productNames: unknown, productId: string, flavour: FlavourBand | null): string | null {
  const record = recordOf(productNames);
  if (!record) return null;
  const candidates = [record[productId]];
  if (flavour) candidates.push(record[flavour]);
  for (const value of candidates) {
    if (typeof value !== "string") continue;
    const parsed = parseTeamCandyName(value);
    if (parsed.ok) return parsed.name;
  }
  return null;
}

/** What a buyer or organizer reads. Falls back to the house name. */
export function customerCandyName(productNames: unknown, productId: string, flavour: FlavourBand | null): string {
  return storedTeamCandyName(productNames, productId, flavour) ?? (flavour ? HOUSE_CANDY_NAME[flavour] : "Freeze-dried candy");
}

/** Production packing line. The house name stays visible when the label differs. */
export function packingCandyLabel(teamName: string, houseName: string): string {
  if (teamName.trim().toLowerCase() === houseName.trim().toLowerCase()) return houseName;
  return `${teamName} (${houseName})`;
}

/** Writes product-id keys and leaves every other key, including older bag names, in place. */
export function mergeTeamCandyNames(existing: unknown, labels: { productId: string; name: string }[]): Record<string, unknown> {
  const base = { ...(recordOf(existing) ?? {}) };
  for (const label of labels) base[label.productId] = label.name;
  return base;
}

export function withCustomerCandyNames<T extends { productId: string; flavour: FlavourBand | null; displayName: string | null }>(
  products: T[],
  productNames: unknown,
): T[] {
  return products.map((product) => ({
    ...product,
    displayName: customerCandyName(productNames, product.productId, product.flavour ?? null),
  }));
}

export function houseNameForSort(sortOrder: number | null | undefined): string {
  const flavour = flavourForSort(sortOrder);
  return flavour ? HOUSE_CANDY_NAME[flavour] : "Freeze-dried candy";
}
