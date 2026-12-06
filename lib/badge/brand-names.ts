/**
 * Candy brand names that must not be printed on a badge.
 * Add or remove a quoted line to change the list. Matching is loose on purpose:
 * case, spaces, punctuation, 1/0/5 lookalikes, and simple plurals or possessives.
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

const SKIPPED_WORDS = new Set(["and", "the", "a", "of"]);

function swapLookalikes(value: string): string {
  return value.toLowerCase().replace(/1/g, "i").replace(/0/g, "o").replace(/5/g, "s");
}

function tokensOf(value: string): string[] {
  return swapLookalikes(value)
    .split(/[^a-z]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0 && !SKIPPED_WORDS.has(token));
}

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

function squeeze(value: string): string {
  return value.replace(/(.)\1+/g, "$1");
}

type PreparedBrand = {
  label: string;
  tokens: string[];
  compact: string;
  squeezed: string;
};

const PREPARED: PreparedBrand[] = CANDY_BRANDS.map((label) => {
  const parts = tokensOf(label);
  const compact = parts.join("");
  return { label, tokens: parts.map(stem), compact, squeezed: squeeze(compact) };
});

function tokensInOrder(haystack: string[], needles: string[]): boolean {
  let index = 0;
  for (const token of haystack) {
    const folded = squeeze(token);
    const needle = needles[index];
    if (token === needle || folded === squeeze(needle)) index += 1;
    if (index === needles.length) return true;
  }
  return false;
}

/** The blocked brand, or null when the text is safe to print. */
export function brandInText(value: string): string | null {
  const parts = tokensOf(value);
  if (!parts.length) return null;
  const compact = parts.join("");
  const squeezed = squeeze(compact);
  const stemmed = parts.map(stem);
  for (const brand of PREPARED) {
    if (compact === brand.compact || stem(compact) === stem(brand.compact)) return brand.label;
    if (brand.compact.length >= 5 && (compact.includes(brand.compact) || (brand.squeezed.length >= 5 && squeezed.includes(brand.squeezed)))) {
      return brand.label;
    }
    if (brand.tokens.length > 1 && tokensInOrder(stemmed, brand.tokens)) return brand.label;
    if (brand.tokens.length === 1 && stemmed.some((token) => token === brand.tokens[0] || squeeze(token) === brand.squeezed)) {
      return brand.label;
    }
  }
  return null;
}

export type BadgeTextFields = {
  fundraiserName?: string;
  groupName?: string;
};

export type BadgeTextField = "fundraiserName" | "groupName";

/** Every typed badge string. Add a field here when new text can be printed. */
export function blockedBadgeFields(fields: BadgeTextFields): BadgeTextField[] {
  const blocked: BadgeTextField[] = [];
  if (brandInText(fields.fundraiserName ?? "")) blocked.push("fundraiserName");
  if (brandInText(fields.groupName ?? "")) blocked.push("groupName");
  return blocked;
}
