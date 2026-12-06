import { normalizeHex, relativeLuminance, type BadgeDesign } from "@/lib/badge/spec";

export type Rgba = [number, number, number, number];

export type LogoPalette = {
  background: string;
  accent: string;
  text: string;
  outline: boolean;
};

const TEXT_DARK = "#111827";
const TEXT_LIGHT = "#FFFFFF";
/** Curved type should clear this. Below it, the outline comes on. */
const STRONG_CONTRAST = 4.5;
/** Below this, a logo colour is too close to read, so text falls back to black or white. */
const FLOOR_CONTRAST = 3;

function channelHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function isNearWhite(r: number, g: number, b: number): boolean {
  return r >= 230 && g >= 226 && b >= 214;
}

/** 3–6 main colours. Transparent and near-white pixels are left out. */
export function logoColoursFromSamples(pixels: readonly Rgba[], limit = 6): string[] {
  const cap = Math.min(6, Math.max(1, limit));
  const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
  let counted = 0;
  for (const [r, g, b, a] of pixels) {
    if (a < 128 || isNearWhite(r, g, b)) continue;
    counted += 1;
    const qr = Math.min(255, Math.round(r / 24) * 24);
    const qg = Math.min(255, Math.round(g / 24) * 24);
    const qb = Math.min(255, Math.round(b / 24) * 24);
    const key = `${qr},${qg},${qb}`;
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  const ranked = [...buckets.values()].sort((left, right) => right.n - left.n);
  const colors: string[] = [];
  for (const bucket of ranked) {
    if (colors.length >= cap) break;
    if (colors.length > 0 && bucket.n < Math.max(2, counted * 0.012)) continue;
    const color = channelHex(bucket.r / bucket.n, bucket.g / bucket.n, bucket.b / bucket.n);
    if (isNearWhite(...hexRgb(color)) || relativeLuminance(color) > 0.82) continue;
    if (!colors.includes(color)) colors.push(color);
  }
  return colors;
}

function hexRgb(hex: string): [number, number, number] {
  const normalized = normalizeHex(hex) ?? "#000000";
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16),
  ];
}

export function contrastRatio(a: string, b: string): number {
  const left = relativeLuminance(a);
  const right = relativeLuminance(b);
  const lighter = Math.max(left, right);
  const darker = Math.min(left, right);
  return (lighter + 0.05) / (darker + 0.05);
}

function colourDistance(a: string, b: string): number {
  const [ar, ag, ab] = hexRgb(a);
  const [br, bg, bb] = hexRgb(b);
  return (ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2;
}

function bestFallback(background: string): string {
  return contrastRatio(TEXT_DARK, background) >= contrastRatio(TEXT_LIGHT, background) ? TEXT_DARK : TEXT_LIGHT;
}

/**
 * A readable background, accent, and text from logo colours.
 * Does not choose a flavour-rim colour. Outline turns on when the pair is weak.
 */
export function readableLogoCombo(colours: readonly string[]): LogoPalette {
  const palette = colours
    .map((color) => normalizeHex(color))
    .filter((color): color is string => color !== null)
    .filter((color) => !isNearWhite(...hexRgb(color)));
  const background = palette[0] ?? "#FFFFFF";
  let text = "";
  let best = 0;
  for (const candidate of palette) {
    if (candidate === background) continue;
    const score = contrastRatio(candidate, background);
    if (score > best) {
      best = score;
      text = candidate;
    }
  }
  if (!text || best < FLOOR_CONTRAST) text = bestFallback(background);
  const score = contrastRatio(text, background);
  let accent = text;
  let accentDistance = -1;
  for (const candidate of palette) {
    if (candidate === background || candidate === text) continue;
    const distance = colourDistance(candidate, background) + colourDistance(candidate, text);
    if (distance > accentDistance) {
      accentDistance = distance;
      accent = candidate;
    }
  }
  if (accent === background) accent = text === TEXT_LIGHT ? TEXT_DARK : TEXT_LIGHT;
  return { background, accent, text, outline: score < STRONG_CONTRAST };
}

/** Copies only the inside colours. The flavour, and therefore the rim, stays put. */
export function applyLogoPalette(design: BadgeDesign, palette: LogoPalette): BadgeDesign {
  return {
    flavour: design.flavour,
    fundraiserName: design.fundraiserName,
    groupName: design.groupName,
    background: palette.background,
    accent: palette.accent,
    text: palette.text,
    outline: palette.outline,
    logoDataUrl: design.logoDataUrl,
  };
}

/** Read a logo in the browser. Safe to call after an upload or a website pick. */
export function coloursFromLogoUrl(src: string): Promise<string[]> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const edge = 72;
      const longest = Math.max(image.width, image.height, 1);
      const scale = Math.min(1, edge / longest);
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        resolve([]);
        return;
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const pixels: Rgba[] = [];
      for (let index = 0; index < data.length; index += 4) {
        pixels.push([data[index], data[index + 1], data[index + 2], data[index + 3]]);
      }
      resolve(logoColoursFromSamples(pixels));
    };
    image.onerror = () => resolve([]);
    image.src = src;
  });
}
