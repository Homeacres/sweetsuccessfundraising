/**
 * Candy brand names that must not be printed on a badge.
 * Add or remove a quoted line to change the list.
 * Matching ignores case, spaces, and punctuation, swaps 1→i, 0→o, and 5→s,
 * and then allows small typos: 1 edit for 6–7 letter brands, 2 for 8 or more.
 * A same-length 2-edit match counts only when the letters are the same (a swap),
 * so a different word such as Smartest does not match smarties.
 * Brands of 5 letters or fewer, such as mars, m&m, and nerds, match a whole word only.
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

function editBudget(length: number): number {
  if (length <= 5) return 0;
  if (length <= 7) return 1;
  return 2;
}

function levenshtein(left: string, right: string, max: number): number {
  if (Math.abs(left.length - right.length) > max) return max + 1;
  if (left === right) return 0;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    let rowMin = row;
    for (let column = 1; column <= right.length; column += 1) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;
      const value = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + cost);
      current.push(value);
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return max + 1;
    previous = current;
  }
  return previous[right.length];
}

function compacts(value: string): string[] {
  const parts = tokensOf(value);
  const forms = new Set<string>();
  if (parts.length) forms.add(parts.join(""));
  const withoutAnd = parts.filter((token) => !SKIPPED_WORDS.has(token));
  if (withoutAnd.length) forms.add(withoutAnd.join(""));
  return [...forms];
}

function runs(tokens: string[]): string[] {
  const found: string[] = [];
  for (let start = 0; start < tokens.length; start += 1) {
    let joined = "";
    for (let end = start; end < tokens.length; end += 1) {
      joined += tokens[end];
      found.push(joined);
    }
  }
  return found;
}

const PREPARED = CANDY_BRANDS.map((label) => ({
  label,
  forms: compacts(label),
}));

function sameLetters(left: string, right: string): boolean {
  return [...left].sort().join("") === [...right].sort().join("");
}

function matchesBrand(candidate: string, brand: string): boolean {
  const budget = editBudget(brand.length);
  const gap = Math.abs(candidate.length - brand.length);
  if (gap > budget) return false;
  if (budget === 0) return candidate === brand;
  if (candidate[0] !== brand[0]) return false;
  const distance = levenshtein(candidate, brand, budget);
  if (distance <= 1) return true;
  if (distance !== 2 || budget < 2) return false;
  if (gap === 0) return sameLetters(candidate, brand);
  return gap === 1;
}

/** The blocked brand, or null when the text is safe to print. */
export function brandInText(value: string): string | null {
  const parts = tokensOf(value).filter((token) => !SKIPPED_WORDS.has(token));
  if (!parts.length) return null;
  const candidates = runs(parts);
  for (const brand of PREPARED) {
    for (const form of brand.forms) {
      if (candidates.some((candidate) => matchesBrand(candidate, form))) return brand.label;
    }
  }
  return null;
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
