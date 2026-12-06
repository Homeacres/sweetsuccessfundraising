import { badgeLayout, outlineInk, paintColours, type BadgeDesign } from "@/lib/badge/spec";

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

function fitSize(ctx: CanvasRenderingContext2D, label: string, weight: number, start: number, min: number, maxWidth: number, stack: string): number {
  let size = start;
  while (size > min) {
    ctx.font = `${weight} ${size}px ${stack}`;
    if (ctx.measureText(label).width <= maxWidth) return size;
    size -= 1;
  }
  ctx.font = `${weight} ${min}px ${stack}`;
  return min;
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

  ctx.beginPath();
  ctx.arc(cx, cy, cutR * 0.9, 0, Math.PI * 2);
  ctx.strokeStyle = paint.accent;
  ctx.lineWidth = Math.max(1, cutR * 0.012);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.strokeStyle = paint.accent;
  ctx.lineWidth = Math.max(2, cutR * 0.045);
  ctx.stroke();

  const fundraiser = design.fundraiserName.trim();
  const group = design.groupName.trim();
  const maxWidth = safeR * 1.7;
  const nameSize = fundraiser ? fitSize(ctx, fundraiser, 800, sheetPx * 0.072, sheetPx * 0.028, maxWidth, display) : 0;
  const groupSize = group ? fitSize(ctx, group, 700, sheetPx * 0.04, sheetPx * 0.02, maxWidth, display) : 0;
  let logoBox = logo ? (fundraiser ? safeR * 0.62 : safeR * 1.2) : 0;
  const gap = sheetPx * 0.02;
  const underline = fundraiser ? Math.max(2, sheetPx * 0.008) : 0;
  let block = logoBox + (logoBox ? gap : 0) + nameSize + (underline ? gap * 0.45 + underline : 0) + (groupSize ? gap * 0.7 + groupSize : 0);
  const maxBlock = safeR * 1.65;
  if (block > maxBlock && logoBox > 0) {
    logoBox = Math.max(0, logoBox - (block - maxBlock));
    block = maxBlock;
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, safeR, 0, Math.PI * 2);
  ctx.clip();

  let y = cy - block / 2;
  if (logo && logoBox > 8) {
    drawContained(ctx, logo, cx - logoBox / 2, y, logoBox, logoBox);
    y += logoBox + gap;
  }
  if (fundraiser && nameSize) {
    drawLabel(ctx, fundraiser, 800, nameSize, cx, y + nameSize / 2, display, paint.text, paint.outline);
    y += nameSize;
    if (underline) {
      y += gap * 0.35;
      ctx.font = `800 ${nameSize}px ${display}`;
      const width = Math.min(maxWidth, ctx.measureText(fundraiser).width);
      ctx.fillStyle = paint.accent;
      ctx.fillRect(cx - width / 2, y, width, underline);
      y += underline;
    }
  }
  if (group && groupSize) {
    y += gap * 0.7;
    drawLabel(ctx, group, 700, groupSize, cx, y + groupSize / 2, display, paint.text, paint.outline);
  }
  ctx.restore();
  ctx.restore();

  if (guides) {
    strokeRing(ctx, cx, cy, cutR, [8, 6], "rgba(255,255,255,0.95)", Math.max(2, sheetPx * 0.006), 0);
    strokeRing(ctx, cx, cy, cutR, [8, 6], "rgba(17,24,39,0.82)", Math.max(1.5, sheetPx * 0.004), 8);
    strokeRing(ctx, cx, cy, safeR, [1.2, 5], "rgba(255,255,255,0.95)", Math.max(1.5, sheetPx * 0.004), 0);
    strokeRing(ctx, cx, cy, safeR, [1.2, 5], "rgba(17,24,39,0.8)", Math.max(1.25, sheetPx * 0.003), 3);
  }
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
