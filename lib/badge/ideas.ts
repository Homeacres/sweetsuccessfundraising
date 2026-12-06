/**
 * Draft idea lists (copy v1). Not official bag or product names.
 * Each set is Original, then Berry, then Sour. Delete one set to remove that suggestion.
 * "Use this idea" fills all three names from the chosen set. Shuffle moves to the next set.
 * HELD_NAMES is not shown. The owner has not decided whether those names come back.
 * Colour moods stay off the three flavour rings (#EA580C, #DC2626, #84CC16).
 */

export type ColourMood = {
  name: string;
  background: string;
  accent: string;
  text: string;
  /** Curved-text treatment. Light letters usually want the outline on. */
  outline: boolean;
};

/** Original, Berry, Sour. */
export type NameSet = readonly [string, string, string];

export type IdeaList = {
  sets: readonly NameSet[];
  moods: readonly ColourMood[];
};

export function namesFromSet(set: NameSet): { original: string; berry: string; sour: string } {
  return { original: set[0], berry: set[1], sour: set[2] };
}

/** Next set, wrapping to the first. */
export function cycleSetIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return (index + 1) % count;
}

export const HELD_NAMES = [
  "First Position Crunch",
  "Pointe Crunch",
  "Barn Burner Crunch",
  "Rink Rainbows",
  "Schoolyard Crunch",
  "Yearbook Crunch",
  "Fellowship Crunch",
  "Choir Crunch",
  "Camp Crunch",
  "Knot Crunch",
  "Champion Crunch",
  "Rainbow Crunch",
] as const;

export const BADGE_IDEAS = {
  dance: {
    sets: [
      ["Spotlight Crunch", "Curtain Call Crunch", "Encore Crunch"],
      ["Kick Line Crunch", "Centre Stage Crunch", "Recital Rainbows"],
    ],
    moods: [
      { name: "Spotlight", background: "#0F172A", accent: "#F8FAFC", text: "#FFFFFF", outline: true },
      { name: "Blush", background: "#FDF2F8", accent: "#831843", text: "#1F2937", outline: false },
      { name: "Plum", background: "#2E1065", accent: "#F5F3FF", text: "#FFFFFF", outline: false },
    ],
  },
  hockey: {
    sets: [
      ["Puck Drop Crunch", "Power Play Crunch", "Overtime Crunch"],
      ["Breakaway Crunch", "Hat Trick Crunch", "Celly Crunch"],
    ],
    moods: [
      { name: "Ice", background: "#F0F9FF", accent: "#1E3A5F", text: "#0F172A", outline: false },
      { name: "Midnight", background: "#0F172A", accent: "#E0F2FE", text: "#FFFFFF", outline: true },
      { name: "Arena", background: "#1F2937", accent: "#F9FAFB", text: "#FFFFFF", outline: false },
    ],
  },
  school: {
    sets: [
      ["Homeroom Crunch", "Recess Rainbows", "Pop Quiz Crunch"],
      ["Spirit Crunch", "Pep Rally Crunch", "Pride Crunch"],
    ],
    moods: [
      { name: "Chalkboard", background: "#1C1917", accent: "#F5F5F4", text: "#FAFAF9", outline: true },
      { name: "Spirit", background: "#1E3A8A", accent: "#FEF3C7", text: "#FFFFFF", outline: false },
      { name: "Recess", background: "#FFFBEB", accent: "#1E3A8A", text: "#1C1917", outline: false },
    ],
  },
  church: {
    sets: [
      ["Welcome Crunch", "Kindness Crunch", "Together Crunch"],
      ["Open Door Crunch", "Potluck Crunch", "Gathering Crunch"],
    ],
    moods: [
      { name: "Quiet", background: "#FFFBEB", accent: "#44403C", text: "#1C1917", outline: false },
      { name: "Welcome", background: "#FAF5EF", accent: "#3F4A3C", text: "#1C1917", outline: false },
      { name: "Candlelight", background: "#1C1917", accent: "#FEF3C7", text: "#FFFBEB", outline: true },
    ],
  },
  scouts: {
    sets: [
      ["Trail Crunch", "Compass Crunch", "Night Hike Crunch"],
      ["Campout Crunch", "Campfire Crunch", "Adventure Crunch"],
    ],
    moods: [
      { name: "Trail", background: "#14532D", accent: "#F0FDF4", text: "#FFFFFF", outline: true },
      { name: "Campfire", background: "#FFF7ED", accent: "#431407", text: "#1C1917", outline: false },
      { name: "Night sky", background: "#0B1220", accent: "#FEF9C3", text: "#FFFFFF", outline: false },
    ],
  },
  other: {
    sets: [
      ["Team Crunch", "Club Crunch", "Group Crunch"],
      ["Sideline Crunch", "Victory Crunch", "Celebration Crunch"],
    ],
    moods: [
      { name: "Clean", background: "#FFFFFF", accent: "#111827", text: "#111827", outline: false },
      { name: "Bold", background: "#111827", accent: "#F8FAFC", text: "#FFFFFF", outline: true },
      { name: "Classic", background: "#1E3A8A", accent: "#F8FAFC", text: "#FFFFFF", outline: false },
    ],
  },
} as const satisfies Record<string, IdeaList>;
