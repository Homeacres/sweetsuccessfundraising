import { blockedBadgeFields } from "@/lib/badge/brand-names";
import type { ColourMood } from "@/lib/badge/ideas";

/** Finished die-cut circle. 1.65 in at 600 dpi. */
export const BADGE_DIAMETER_IN = 1.65;
export const BADGE_DPI = 600;
export const BADGE_CUT_PX = 990;

/** Extra colour past the cut so the die does not leave a gap. 0.05 in at 600 dpi. */
export const BADGE_BLEED_IN = 0.05;
export const BADGE_BLEED_PX = 30;
export const BADGE_SHEET_PX = 1050;

/** Smaller PNG of the same artwork. 350 keeps the print sheet at an exact 3× scale. */
export const BADGE_PREVIEW_PX = 350;

export const PRINT_FILENAME = "rainbow-shells-badge-print.png";
export const PREVIEW_FILENAME = "rainbow-shells-badge-preview.png";

/**
 * Flavour rim on the finished sticker. 0.07 in (42 px at 600 dpi) sits in the
 * 0.06–0.08 in range. The same colour continues out through the bleed.
 */
export const RIM_IN = 0.07;
export const RIM_PX = 42;
/** Space between the rim and the dotted safe line, so names stay off the cut. 0.05 in. */
export const SAFE_MARGIN_IN = 0.05;
export const SAFE_MARGIN_PX = 30;

export const NAME_MAX = 22;
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/** Placeholder ring before a flavour is picked. Not one of the three flavour colours. */
export const NEUTRAL_RING = "#E7E5E4";

export const FLAVOUR_IDS = ["original", "berry", "sour"] as const;
export type FlavourId = (typeof FLAVOUR_IDS)[number];

const FLAVOUR_RING: Record<FlavourId, string> = {
  original: "#EA580C",
  berry: "#DC2626",
  sour: "#84CC16",
};

export function isFlavour(value: string): value is FlavourId {
  return value === "original" || value === "berry" || value === "sour";
}

/** Ring colour for a flavour. Callers cannot pass a replacement colour. */
export function lockedRing(flavour: FlavourId): string {
  return FLAVOUR_RING[flavour];
}

export type BadgeDesign = {
  flavour: FlavourId | null;
  fundraiserName: string;
  groupName: string;
  background: string;
  accent: string;
  text: string;
  outline: boolean;
  logoDataUrl: string | null;
};

export const EMPTY_DESIGN: BadgeDesign = {
  flavour: null,
  fundraiserName: "",
  groupName: "",
  background: "#FFFFFF",
  accent: "#2D1A4E",
  text: "#2D1A4E",
  outline: true,
  logoDataUrl: null,
};

export type PaintedBadge = {
  ring: string;
  background: string;
  accent: string;
  text: string;
  outline: boolean;
};

/**
 * Colours actually painted. The ring always comes from the flavour.
 * A stray `ring` field is ignored on purpose.
 */
export function paintColours(design: BadgeDesign & { ring?: string }): PaintedBadge {
  return {
    ring: design.flavour ? lockedRing(design.flavour) : NEUTRAL_RING,
    background: normalizeHex(design.background) ?? "#FFFFFF",
    accent: normalizeHex(design.accent) ?? "#2D1A4E",
    text: normalizeHex(design.text) ?? "#2D1A4E",
    outline: design.outline,
  };
}

/** Apply a suggested name and curved-text treatment. Flavour, group name, and logo stay as they are. */
export function applyIdea(design: BadgeDesign, name: string, mood: ColourMood): BadgeDesign {
  return {
    flavour: design.flavour,
    fundraiserName: name,
    groupName: design.groupName,
    background: mood.background,
    accent: mood.accent,
    text: mood.text,
    outline: mood.outline,
    logoDataUrl: design.logoDataUrl,
  };
}

/** Centre letters when there is no logo. Uses the group name, then the fundraiser name. */
export function badgeInitials(groupName: string, fundraiserName: string): string {
  const source = groupName.trim() || fundraiserName.trim();
  if (!source) return "";
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words.slice(0, 3).map((word) => word[0] ?? "").join("").toUpperCase();
}

export type BadgeIssue = "flavour" | "fundraiser_empty" | "fundraiser_long" | "group_long" | "fundraiser_brand" | "group_brand" | "rights";

export function issuesForLock(input: {
  flavour: FlavourId | null;
  fundraiserName: string;
  groupName: string;
  hasLogo: boolean;
  rights: boolean;
}): BadgeIssue[] {
  const issues: BadgeIssue[] = [];
  if (!input.flavour) issues.push("flavour");
  const fundraiser = input.fundraiserName.trim();
  if (!fundraiser) issues.push("fundraiser_empty");
  else if ([...fundraiser].length > NAME_MAX) issues.push("fundraiser_long");
  if ([...input.groupName.trim()].length > NAME_MAX) issues.push("group_long");
  const blocked = blockedBadgeFields({ fundraiserName: input.fundraiserName, groupName: input.groupName });
  if (blocked.includes("fundraiserName")) issues.push("fundraiser_brand");
  if (blocked.includes("groupName")) issues.push("group_brand");
  if (input.hasLogo && !input.rights) issues.push("rights");
  return issues;
}

export function printableDesign(design: BadgeDesign): BadgeDesign {
  return {
    ...design,
    fundraiserName: design.fundraiserName.trim(),
    groupName: design.groupName.trim(),
  };
}

export type BadgeLayout = {
  cx: number;
  cy: number;
  bleedR: number;
  cutR: number;
  innerR: number;
  safeR: number;
};

export function badgeLayout(sheetPx: number): BadgeLayout {
  const scale = sheetPx / BADGE_SHEET_PX;
  const cutR = (BADGE_CUT_PX / 2) * scale;
  const rim = RIM_PX * scale;
  const innerR = cutR - rim;
  return {
    cx: sheetPx / 2,
    cy: sheetPx / 2,
    bleedR: sheetPx / 2,
    cutR,
    innerR,
    safeR: innerR - SAFE_MARGIN_PX * scale,
  };
}

export function normalizeHex(value: string): string | null {
  const raw = value.trim();
  const match = raw.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3) hex = hex.split("").map((char) => char + char).join("");
  return `#${hex.toUpperCase()}`;
}

export function relativeLuminance(hex: string): number {
  const normalized = normalizeHex(hex);
  if (!normalized) return 0;
  const channels = [1, 3, 5].map((index) => {
    const value = parseInt(normalized.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** Thin outline ink. Light letters get a dark edge, dark letters get a light edge. */
export function outlineInk(textHex: string): string {
  return relativeLuminance(textHex) > 0.55 ? "#1C1917" : "#FFFFFF";
}

export function logoFileAllowed(type: string, name: string, size: number): "ok" | "type" | "size" {
  if (size > LOGO_MAX_BYTES) return "size";
  const typed = type.toLowerCase();
  if (typed === "image/png" || typed === "image/jpeg" || typed === "image/jpg" || typed === "image/pjpeg") return "ok";
  if ((typed === "" || typed === "application/octet-stream") && /\.(png|jpe?g)$/i.test(name)) return "ok";
  return "type";
}

export function dataUrlLooksLikePngOrJpeg(value: string): boolean {
  const match = value.match(/^data:image\/(png|jpe?g);base64,([a-z0-9+/]+)/i);
  if (!match) return false;
  const head = match[2].slice(0, 16);
  if (match[1].toLowerCase() === "png") return head.startsWith("iVBORw0KGgo");
  return head.startsWith("/9j/");
}
