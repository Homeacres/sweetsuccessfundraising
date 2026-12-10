export type ArcSide = "top" | "bottom";

export type ArcGlyph = {
  char: string;
  /** Canvas angle of the glyph centre. 0 is the right, and positive angles run clockwise. */
  angle: number;
  /** Rotation that keeps the letter upright along that side of the circle. */
  rotation: number;
};

/** How far the curve may travel. Stops the top and bottom lines from meeting at the sides. */
export function maxArcSpan(side: ArcSide): number {
  return side === "top" ? Math.PI * 0.92 : Math.PI * 0.7;
}

/**
 * Glyph-centre radius just inside the safe circle.
 * Outline strokes need a little more room so they are not cut by the guide.
 */
export function arcTextRadius(safeR: number, fontSize: number, outline: boolean): number {
  const pad = fontSize * (outline ? 0.7 : 0.56);
  return Math.max(safeR * 0.42, safeR - pad);
}

export type FittedArc = {
  size: number;
  radius: number;
  span: number;
};

/**
 * Shrink the font until the words sit on a gentle arc inside the safe circle.
 * `widthsAtOnePx` is each character's advance at a font size of 1.
 */
export function fitCurvedLabel(widthsAtOnePx: number[], safeR: number, side: ArcSide, outline: boolean): FittedArc {
  const totalAtOne = widthsAtOnePx.reduce((sum, width) => sum + width, 0) || 0.5;
  const maxSpan = maxArcSpan(side);
  const start = safeR * (side === "top" ? 0.2 : 0.15);
  const min = Math.max(10, safeR * 0.055);
  let size = start;
  while (size > min) {
    const radius = arcTextRadius(safeR, size, outline);
    const span = (totalAtOne * size) / radius;
    if (span <= maxSpan) return { size, radius, span };
    size -= 1;
  }
  const radius = arcTextRadius(safeR, min, outline);
  return { size: min, radius, span: (totalAtOne * min) / radius };
}

/**
 * Top letters stand with their tops outward and read left to right.
 * Bottom letters stay upright (tops toward the centre) and also read left to right.
 */
export function placeArcText(text: string, widths: number[], radius: number, side: ArcSide): ArcGlyph[] {
  const chars = [...text];
  const total = widths.reduce((sum, width) => sum + width, 0);
  const span = radius > 0 ? total / radius : 0;
  if (side === "top") {
    let angle = -Math.PI / 2 - span / 2;
    return chars.map((char, index) => {
      const half = radius > 0 ? widths[index] / 2 / radius : 0;
      angle += half;
      const glyph = { char, angle, rotation: angle + Math.PI / 2 };
      angle += half;
      return glyph;
    });
  }
  let angle = Math.PI / 2 + span / 2;
  return chars.map((char, index) => {
    const half = radius > 0 ? widths[index] / 2 / radius : 0;
    angle -= half;
    const glyph = { char, angle, rotation: angle - Math.PI / 2 };
    angle -= half;
    return glyph;
  });
}

/** Room for the centre logo, inside the curved type. */
export function heroRadius(safeR: number, top: FittedArc | null, bottom: FittedArc | null): number {
  let limit = safeR * 0.7;
  if (top && top.size > 0) limit = Math.min(limit, top.radius - top.size * 0.62);
  if (bottom && bottom.size > 0) limit = Math.min(limit, bottom.radius - bottom.size * 0.62);
  return Math.max(safeR * 0.28, limit);
}
