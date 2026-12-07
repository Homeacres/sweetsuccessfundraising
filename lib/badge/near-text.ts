/**
 * Shared near-match for badge text blocklists.
 * Ignores case, spaces, and punctuation, swaps 1→i, 0→o, and 5→s,
 * then allows small typos: 1 edit for 6–7 letters, 2 for 8 or more.
 * A same-length 2-edit match counts only when the letters are the same (a swap).
 * Phrases of 5 letters or fewer match a whole word only.
 */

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
  const withoutSkipped = parts.filter((token) => !SKIPPED_WORDS.has(token));
  if (withoutSkipped.length) forms.add(withoutSkipped.join(""));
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

function sameLetters(left: string, right: string): boolean {
  return [...left].sort().join("") === [...right].sort().join("");
}

function matchesPhrase(candidate: string, phrase: string): boolean {
  const budget = editBudget(phrase.length);
  const gap = Math.abs(candidate.length - phrase.length);
  if (gap > budget) return false;
  if (budget === 0) return candidate === phrase;
  if (candidate[0] !== phrase[0]) return false;
  const distance = levenshtein(candidate, phrase, budget);
  if (distance <= 1) return true;
  if (distance !== 2 || budget < 2) return false;
  if (gap === 0) return sameLetters(candidate, phrase);
  return gap === 1;
}

/** The listed phrase that the text hits, or null when none do. */
export function listedPhraseInText(value: string, phrases: readonly string[]): string | null {
  const parts = tokensOf(value);
  if (!parts.length) return null;
  const candidates = runs(parts);
  for (const phrase of phrases) {
    for (const form of compacts(phrase)) {
      if (candidates.some((candidate) => matchesPhrase(candidate, form))) return phrase;
    }
  }
  return null;
}
