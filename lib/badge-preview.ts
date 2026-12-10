import { productNamesLocked } from "@/lib/badge/spec";

/** Decoded PNG bytes. The shop image is a label, so it stays small. */
export const BADGE_PREVIEW_MAX_BYTES = 200 * 1024;

/** Client render size before the file is checked against the cap. */
export const BADGE_SHOP_PX = 512;

const PREFIX = "data:image/png;base64,";
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export type BadgePreviewDecision =
  | { ok: true; dataUrl: string }
  | { ok: false; status: 400 | 409 | 413; code: "invalid" | "too_large" | "rename_locked" };

/** A PNG data URL the shop may put in an img src. Anything else is refused. */
export function parseBadgePreview(raw: unknown): { ok: true; dataUrl: string } | { ok: false; status: 400 | 413; code: "invalid" | "too_large" } {
  if (typeof raw !== "string" || !raw.startsWith(PREFIX)) return { ok: false, status: 400, code: "invalid" };
  const b64 = raw.slice(PREFIX.length);
  if (!b64 || b64.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(b64)) return { ok: false, status: 400, code: "invalid" };
  const maxChars = Math.ceil(BADGE_PREVIEW_MAX_BYTES / 3) * 4;
  if (b64.length > maxChars) return { ok: false, status: 413, code: "too_large" };
  const bytes = Buffer.from(b64, "base64");
  if (bytes.length > BADGE_PREVIEW_MAX_BYTES) return { ok: false, status: 413, code: "too_large" };
  if (!pngDecodes(bytes)) return { ok: false, status: 400, code: "invalid" };
  return { ok: true, dataUrl: PREFIX + b64 };
}

/** Bytes for the public PNG route. Null when the stored value is not a PNG data URL. */
export function badgePreviewBytes(raw: unknown): Buffer | null {
  const parsed = parseBadgePreview(raw);
  if (!parsed.ok) return null;
  return Buffer.from(parsed.dataUrl.slice(PREFIX.length), "base64");
}

/** Absolute PNG URL for email. Empty when there is no saved badge. */
export function emailBadgeUrl(origin: string, campaignId: string, preview: unknown): string | null {
  if (!badgePreviewBytes(preview)) return null;
  return `${origin.replace(/\/$/, "")}/api/badge/preview/${campaignId}`;
}

/** The first order freezes the preview. The same rule as product names. */
export function decideBadgePreview(orderCount: number, raw: unknown): BadgePreviewDecision {
  if (productNamesLocked(orderCount)) return { ok: false, status: 409, code: "rename_locked" };
  return parseBadgePreview(raw);
}

function pngDecodes(bytes: Buffer): boolean {
  if (bytes.length < 29 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return false;
  let offset = 8;
  let sawHeader = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    if (length > bytes.length - offset - 12) return false;
    const type = bytes.subarray(offset + 4, offset + 8).toString("ascii");
    const next = offset + 12 + length;
    if (offset === 8) {
      if (type !== "IHDR" || length !== 13) return false;
      sawHeader = true;
    }
    if (type === "IEND") return sawHeader && next === bytes.length;
    offset = next;
  }
  return false;
}
