import { describe, expect, it } from "vitest";
import { BADGE_PREVIEW_MAX_BYTES, decideBadgePreview, parseBadgePreview } from "@/lib/badge-preview";

/** 1×1 PNG. */
const TINY_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("badge preview", () => {
  it("accepts a PNG data URL and rejects every other payload", () => {
    expect(parseBadgePreview(`data:image/png;base64,${TINY_PNG}`).ok).toBe(true);
    expect(parseBadgePreview("data:image/jpeg;base64,/9j/4AAQSkZJRg==").ok).toBe(false);
    expect(parseBadgePreview("data:image/svg+xml;base64,PHN2Zy8+").ok).toBe(false);
    expect(parseBadgePreview("<img src=x>").ok).toBe(false);
    expect(parseBadgePreview("data:image/png;base64,AAAA").ok).toBe(false);
    const bad = parseBadgePreview("data:text/html;base64,PGh0bWw+");
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.status).toBe(400);
  });

  it("returns 413 when the decoded file is over 200 KB", () => {
    const padded = Buffer.alloc(BADGE_PREVIEW_MAX_BYTES + 1, 1).toString("base64");
    const tooBig = parseBadgePreview(`data:image/png;base64,${padded}`);
    expect(tooBig).toEqual({ ok: false, status: 413, code: "too_large" });
  });

  it("locks the preview once the campaign has an order", () => {
    const url = `data:image/png;base64,${TINY_PNG}`;
    expect(decideBadgePreview(0, url).ok).toBe(true);
    expect(decideBadgePreview(1, url)).toEqual({ ok: false, status: 409, code: "rename_locked" });
    expect(decideBadgePreview(8, url).ok).toBe(false);
  });
});
