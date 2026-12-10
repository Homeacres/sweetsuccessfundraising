import { dominantColors, imagePayload } from "@/lib/badge/image-color";
import { fetchPublic, PublicUrlError, type FetchDeps } from "@/lib/badge/fetch-public";
import { parseLogoPage, type LogoSource } from "@/lib/badge/logo-html";
import { normalizeWebsite } from "@/lib/badge/ssrf";

export type LookupLogo = {
  source: LogoSource;
  dataUrl: string;
};

export type LookupResult =
  | { ok: false; code: "bad_address" }
  | { ok: true; code: "found" | "partial" | "not_found"; logos: LookupLogo[]; colors: string[] };

const HTML_BYTES = 700_000;
const IMAGE_BYTES = 500_000;
const TIMEOUT_MS = 5000;

type Fetcher = typeof fetchPublic;

function dataImage(url: string): { mime: string; body: Buffer } | null {
  const match = url.match(/^data:(image\/(?:png|jpeg|gif|webp|svg\+xml));base64,([a-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const body = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  if (body.length < 16 || body.length > IMAGE_BYTES) return null;
  return imagePayload(body, match[1].toLowerCase());
}

async function loadImage(url: string, fetchImpl: Fetcher, deps?: FetchDeps): Promise<{ sourceReady: { mime: string; body: Buffer } } | null> {
  if (url.startsWith("data:")) {
    const image = dataImage(url);
    return image ? { sourceReady: image } : null;
  }
  const response = await fetchImpl(url, {
    maxBytes: IMAGE_BYTES,
    timeoutMs: TIMEOUT_MS,
    accept: "image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/x-icon,*/*;q=0.1",
    deps,
  });
  const image = imagePayload(response.body, response.contentType);
  if (!image || image.body.length > IMAGE_BYTES) return null;
  return { sourceReady: image };
}

function remember(colors: string[], seen: Set<string>, next: string[]) {
  for (const color of next) {
    if (seen.has(color) || colors.length >= 5) continue;
    seen.add(color);
    colors.push(color);
  }
}

export async function lookupWebsite(raw: string, deps?: FetchDeps): Promise<LookupResult> {
  const normalized = normalizeWebsite(raw);
  if (!normalized) return { ok: false, code: "bad_address" };
  const fetchImpl: Fetcher = (url, options) => fetchPublic(url, { ...options, deps: options.deps ?? deps });
  let page;
  try {
    page = await fetchImpl(normalized, {
      maxBytes: HTML_BYTES,
      timeoutMs: TIMEOUT_MS,
      accept: "text/html,application/xhtml+xml",
    });
  } catch (error) {
    if (error instanceof PublicUrlError) return { ok: false, code: "bad_address" };
    return { ok: true, code: "not_found", logos: [], colors: [] };
  }

  const parsed = parseLogoPage(page.body.toString("utf8"), page.finalUrl);
  const colors: string[] = [];
  const seenColors = new Set<string>();
  remember(colors, seenColors, parsed.colors);

  const loaded = await Promise.all(
    parsed.images.slice(0, 5).map(async (item) => {
      try {
        const image = await loadImage(item.url, fetchImpl, deps);
        if (!image) return null;
        return {
          logo: {
            source: item.source,
            dataUrl: `data:${image.sourceReady.mime};base64,${image.sourceReady.body.toString("base64")}`,
          } satisfies LookupLogo,
          colors: dominantColors(image.sourceReady.body, image.sourceReady.mime),
        };
      } catch {
        return null;
      }
    }),
  );

  for (const item of loaded) {
    if (item) remember(colors, seenColors, item.colors);
  }
  const logos = loaded.flatMap((item) => (item ? [item.logo] : [])).slice(0, 4);
  if (logos.length) return { ok: true, code: "found", logos, colors };
  if (colors.length) return { ok: true, code: "partial", logos: [], colors };
  return { ok: true, code: "not_found", logos: [], colors: [] };
}
