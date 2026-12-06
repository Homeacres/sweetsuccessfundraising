import { arcTextRadius, fitCurvedLabel, heroRadius, placeArcText, type ArcSide, type FittedArc } from "@/lib/badge/arc-text";
import { badgeInitials, badgeLayout, outlineInk, paintColours, type BadgeDesign } from "@/lib/badge/spec";

export type BadgeFonts = {
  display: string;
  text: string;
};

export type DrawOptions = {
  sheetPx: number;
  guides: boolean;
  fonts: BadgeFonts;
};

type LogoImage = CanvasImageSource & { width: number; height: number };

function fontStack(family: string, fallback: string): string {
  const clean = family.replace(/["']/g, "").trim();
  return clean ? `"${clean}", "${fallback}", sans-serif` : `"${fallback}", sans-serif`;
}

function loadImage(src: string): Promise<LogoImage | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function drawContained(ctx: CanvasRenderingContext2D, image: LogoImage, x: number, y: number, width: number, height: number) {
  const sourceWidth = image.width || width;
  const sourceHeight = image.height || height;
  if (!sourceWidth || !sourceHeight) return;
  const scale = Math.min(width / sourceWidth, height / sourceHeight);
  const dw = sourceWidth * scale;
  const dh = sourceHeight * scale;
  ctx.drawImage(image, x + (width - dw) / 2, y + (height - dh) / 2, dw, dh);
}

export async function drawBadge(
  ctx: CanvasRenderingContext2D,
  design: BadgeDesign,
  options: DrawOptions,
  isCurrent: () => boolean = () => true,
): Promise<void> {
  const logo = design.logoDataUrl ? await loadImage(design.logoDataUrl) : null;
  if (!isCurrent()) return;
  paintBadge(ctx, design, logo, options);
}

export function paintBadge(ctx: CanvasRenderingContext2D, design: BadgeDesign, logo: LogoImage | null, options: DrawOptions): void {
  const { sheetPx, guides } = options;
  const layout = badgeLayout(sheetPx);
  const paint = paintColours(design);
  const { cx, cy, bleedR, cutR, innerR, safeR } = layout;
  const display = fontStack(options.fonts.display, "Barlow Condensed");

  ctx.clearRect(0, 0, sheetPx, sheetPx);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, bleedR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = paint.ring;
  ctx.fillRect(0, 0, sheetPx, sheetPx);

  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = paint.background;
  ctx.fill();

  const fundraiser = design.fundraiserName.trim();
  const group = design.groupName.trim();
  const top = fundraiser ? measureArc(ctx, fundraiser, 800, safeR, "top", paint.outline, display) : null;
  const bottom = group ? measureArc(ctx, group, 700, safeR, "bottom", paint.outline, display) : null;
  const hero = heroRadius(safeR, top, bottom);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, safeR, 0, Math.PI * 2);
  ctx.clip();

  if (logo && hero > 8) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, hero, 0, Math.PI * 2);
    ctx.clip();
    drawContained(ctx, logo, cx - hero, cy - hero, hero * 2, hero * 2);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, hero, 0, Math.PI * 2);
    ctx.strokeStyle = paint.accent;
    ctx.lineWidth = Math.max(2, hero * 0.035);
    ctx.stroke();
  } else {
    const initials = badgeInitials(group, fundraiser);
    if (initials && hero > 8) drawMonogram(ctx, initials, cx, cy, hero, display, paint.text, paint.accent, paint.outline);
  }

  if (top) drawArcLabel(ctx, top, cx, cy, display, 800, paint.text, paint.outline);
  if (bottom) drawArcLabel(ctx, bottom, cx, cy, display, 700, paint.text, paint.outline);
  ctx.restore();
  ctx.restore();

  if (guides) {
    strokeRing(ctx, cx, cy, cutR, [8, 6], "rgba(255,255,255,0.95)", Math.max(2, sheetPx * 0.006), 0);
    strokeRing(ctx, cx, cy, cutR, [8, 6], "rgba(17,24,39,0.82)", Math.max(1.5, sheetPx * 0.004), 8);
    strokeRing(ctx, cx, cy, safeR, [1.2, 5], "rgba(255,255,255,0.95)", Math.max(1.5, sheetPx * 0.004), 0);
    strokeRing(ctx, cx, cy, safeR, [1.2, 5], "rgba(17,24,39,0.8)", Math.max(1.25, sheetPx * 0.003), 3);
  }
}

type MeasuredArc = FittedArc & { text: string; widths: number[]; side: ArcSide };

function measureArc(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  safeR: number,
  side: ArcSide,
  outline: boolean,
  stack: string,
): MeasuredArc {
  const chars = [...text];
  ctx.font = `${weight} 100px ${stack}`;
  const widthsAtOne = chars.map((char) => (ctx.measureText(char).width + 10) / 100);
  const fitted = fitCurvedLabel(widthsAtOne, safeR, side, outline);
  return {
    ...fitted,
    side,
    text,
    widths: widthsAtOne.map((width) => width * fitted.size),
    radius: arcTextRadius(safeR, fitted.size, outline),
  };
}

function drawArcLabel(
  ctx: CanvasRenderingContext2D,
  arc: MeasuredArc,
  cx: number,
  cy: number,
  stack: string,
  weight: number,
  fill: string,
  outline: boolean,
) {
  const glyphs = placeArcText(arc.text, arc.widths, arc.radius, arc.side);
  ctx.font = `${weight} ${arc.size}px ${stack}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  const ink = outlineInk(fill);
  for (const glyph of glyphs) {
    ctx.save();
    ctx.translate(cx + arc.radius * Math.cos(glyph.angle), cy + arc.radius * Math.sin(glyph.angle));
    ctx.rotate(glyph.rotation);
    if (outline) {
      ctx.lineWidth = Math.max(1, arc.size * 0.12);
      ctx.strokeStyle = ink;
      ctx.strokeText(glyph.char, 0, 0);
    }
    ctx.fillStyle = fill;
    ctx.fillText(glyph.char, 0, 0);
    ctx.restore();
  }
}

function drawMonogram(
  ctx: CanvasRenderingContext2D,
  initials: string,
  cx: number,
  cy: number,
  radius: number,
  stack: string,
  fill: string,
  accent: string,
  outline: boolean,
) {
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(2, radius * 0.045);
  ctx.stroke();
  let size = radius * 0.72;
  ctx.font = `800 ${size}px ${stack}`;
  while (size > 12 && ctx.measureText(initials).width > radius * 1.35) {
    size -= 1;
    ctx.font = `800 ${size}px ${stack}`;
  }
  drawLabel(ctx, initials, 800, size, cx, cy, stack, fill, outline);
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  label: string,
  weight: number,
  size: number,
  x: number,
  y: number,
  stack: string,
  fill: string,
  outline: boolean,
) {
  ctx.font = `${weight} ${size}px ${stack}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  if (outline) {
    ctx.lineWidth = Math.max(1, size * 0.1);
    ctx.strokeStyle = outlineInk(fill);
    ctx.strokeText(label, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(label, x, y);
}

function strokeRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  dash: number[],
  color: string,
  width: number,
  offset: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.setLineDash(dash.map((part) => part * (width > 2 ? 1 : 1)));
  ctx.lineDashOffset = offset;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}
