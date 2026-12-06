/**
 * Draft idea lists (copy v1). Not official bag or product names.
 * Delete one quoted line from `names` to remove that suggestion.
 * "Use this idea" fills Original, Berry, and Sour from the chosen line and the next two.
 * The owner may cut some names before organizers see this page.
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

export type IdeaList = {
  names: readonly string[];
  moods: readonly ColourMood[];
};

/** Original, Berry, then Sour, starting at `start` and wrapping the list. */
export function ideaNamesAt(names: readonly string[], start: number): { original: string; berry: string; sour: string } {
  const count = names.length;
  const at = (offset: number) => (count ? names[(start + offset) % count] : "");
  return { original: at(0), berry: at(1), sour: at(2) };
}

export const BADGE_IDEAS = {
  dance: {
    names: [
      "Spotlight Crunch",
      "Curtain Call Crunch",
      "Kick Line Crunch",
      "First Position Crunch",
      "Recital Rainbows",
      "Centre Stage Crunch",
      "Pointe Crunch",
      "Encore Crunch",
    ],
    moods: [
      { name: "Spotlight", background: "#0F172A", accent: "#F8FAFC", text: "#FFFFFF", outline: true },
      { name: "Blush", background: "#FDF2F8", accent: "#831843", text: "#1F2937", outline: false },
      { name: "Plum", background: "#2E1065", accent: "#F5F3FF", text: "#FFFFFF", outline: false },
    ],
  },
  hockey: {
    names: [
      "Celly Crunch",
      "Hat Trick Crunch",
      "Breakaway Crunch",
      "Puck Drop Crunch",
      "Barn Burner Crunch",
      "Overtime Crunch",
      "Rink Rainbows",
      "Power Play Crunch",
    ],
    moods: [
      { name: "Ice", background: "#F0F9FF", accent: "#1E3A5F", text: "#0F172A", outline: false },
      { name: "Midnight", background: "#0F172A", accent: "#E0F2FE", text: "#FFFFFF", outline: true },
      { name: "Arena", background: "#1F2937", accent: "#F9FAFB", text: "#FFFFFF", outline: false },
    ],
  },
  school: {
    names: [
      "Spirit Crunch",
      "Pep Rally Crunch",
      "Pop Quiz Crunch",
      "Recess Rainbows",
      "Homeroom Crunch",
      "Schoolyard Crunch",
      "Pride Crunch",
      "Yearbook Crunch",
    ],
    moods: [
      { name: "Chalkboard", background: "#1C1917", accent: "#F5F5F4", text: "#FAFAF9", outline: true },
      { name: "Spirit", background: "#1E3A8A", accent: "#FEF3C7", text: "#FFFFFF", outline: false },
      { name: "Recess", background: "#FFFBEB", accent: "#1E3A8A", text: "#1C1917", outline: false },
    ],
  },
  church: {
    names: [
      "Kindness Crunch",
      "Potluck Crunch",
      "Fellowship Crunch",
      "Open Door Crunch",
      "Welcome Crunch",
      "Together Crunch",
      "Choir Crunch",
      "Gathering Crunch",
    ],
    moods: [
      { name: "Quiet", background: "#FFFBEB", accent: "#44403C", text: "#1C1917", outline: false },
      { name: "Welcome", background: "#FAF5EF", accent: "#3F4A3C", text: "#1C1917", outline: false },
      { name: "Candlelight", background: "#1C1917", accent: "#FEF3C7", text: "#FFFBEB", outline: true },
    ],
  },
  scouts: {
    names: [
      "Camp Crunch",
      "Trail Crunch",
      "Campfire Crunch",
      "Compass Crunch",
      "Adventure Crunch",
      "Campout Crunch",
      "Night Hike Crunch",
      "Knot Crunch",
    ],
    moods: [
      { name: "Trail", background: "#14532D", accent: "#F0FDF4", text: "#FFFFFF", outline: true },
      { name: "Campfire", background: "#FFF7ED", accent: "#431407", text: "#1C1917", outline: false },
      { name: "Night sky", background: "#0B1220", accent: "#FEF9C3", text: "#FFFFFF", outline: false },
    ],
  },
  other: {
    names: [
      "Team Crunch",
      "Victory Crunch",
      "Club Crunch",
      "Champion Crunch",
      "Rainbow Crunch",
      "Sideline Crunch",
      "Celebration Crunch",
      "Group Crunch",
    ],
    moods: [
      { name: "Clean", background: "#FFFFFF", accent: "#111827", text: "#111827", outline: false },
      { name: "Bold", background: "#111827", accent: "#F8FAFC", text: "#FFFFFF", outline: true },
      { name: "Classic", background: "#1E3A8A", accent: "#F8FAFC", text: "#FFFFFF", outline: false },
    ],
  },
} as const satisfies Record<string, IdeaList>;
