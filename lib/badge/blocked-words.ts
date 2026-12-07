import { listedPhraseInText } from "@/lib/badge/near-text";

/**
 * Words that must not be printed on a badge.
 * Add or remove a quoted line to change the list.
 * Matching is the same near-match as the candy-brand list.
 */
export const INAPPROPRIATE_WORDS = [
  "fuck",
  "fuk",
  "fck",
  "fuq",
  "shit",
  "shyt",
  "bitch",
  "asshole",
  "bastard",
  "damn",
  "hell",
  "ass",
  "dick",
  "cock",
  "piss",
  "slut",
  "whore",
  "porn",
  "nude",
  "sex",
  "cunt",
  "nigger",
  "nigga",
  "faggot",
  "fag",
  "retard",
] as const;

/** The blocked word, or null when the text is safe to print. */
export function inappropriateInText(value: string): string | null {
  return listedPhraseInText(value, INAPPROPRIATE_WORDS);
}
