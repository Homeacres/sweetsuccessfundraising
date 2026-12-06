export type LogoSource = "og" | "icon" | "img";

export type LogoCandidate = {
  url: string;
  source: LogoSource;
};

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function parseAttrs(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([^\s=/"']+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(tag))) {
    attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attrs;
}

export function cssColorToHex(value: string): string | null {
  const trimmed = value.trim();
  const hex = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let body = hex[1];
    if (body.length === 3) body = body.split("").map((char) => char + char).join("");
    return `#${body.toUpperCase()}`;
  }
  const rgb = trimmed.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (!rgb) return null;
  const channels = [rgb[1], rgb[2], rgb[3]].map((part) => Number(part));
  if (channels.some((channel) => channel > 255)) return null;
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function resolveHttp(base: string, href: string): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("javascript:") || trimmed.startsWith("blob:")) return null;
  if (trimmed.startsWith("data:")) {
    if (!/^data:image\/(?:png|jpeg|gif|webp|svg\+xml)/i.test(trimmed)) return null;
    if (trimmed.length > 400_000) return null;
    return trimmed;
  }
  try {
    const url = new URL(trimmed, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.href;
  } catch {
    return null;
  }
}

function push(list: LogoCandidate[], seen: Set<string>, url: string | null, source: LogoSource) {
  if (!url || seen.has(url)) return;
  seen.add(url);
  list.push({ url, source });
}

/** Pull logo candidates and theme colours out of a page. */
export function parseLogoPage(html: string, pageUrl: string): { images: LogoCandidate[]; colors: string[] } {
  const images: LogoCandidate[] = [];
  const seen = new Set<string>();
  const colors: string[] = [];
  const seenColors = new Set<string>();
  const tags = html.match(/<meta\b[^>]*>|<link\b[^>]*>|<img\b[^>]*>/gi) ?? [];

  for (const tag of tags) {
    const attrs = parseAttrs(tag);
    const kind = (/^<([a-z]+)/i.exec(tag)?.[1] || "").toLowerCase();
    if (kind === "meta") {
      const key = (attrs.property || attrs.name || "").toLowerCase();
      if (key === "theme-color" || key === "msapplication-tilecolor") {
        const hex = cssColorToHex(attrs.content || "");
        if (hex && !seenColors.has(hex)) {
          seenColors.add(hex);
          colors.push(hex);
        }
      }
      if (key === "og:image" || key === "og:image:url" || key === "twitter:image" || key === "twitter:image:src") {
        push(images, seen, resolveHttp(pageUrl, attrs.content || ""), "og");
      }
    } else if (kind === "link") {
      const rel = (attrs.rel || "").toLowerCase();
      if (rel.split(/\s+/).some((part) => part === "apple-touch-icon" || part === "apple-touch-icon-precomposed" || part === "icon" || part === "shortcut")) {
        push(images, seen, resolveHttp(pageUrl, attrs.href || ""), "icon");
      }
    } else if (kind === "img") {
      const hay = `${attrs.src || ""} ${attrs.alt || ""} ${attrs.class || ""}`.toLowerCase();
      if (!hay.includes("logo")) continue;
      if (attrs.width === "1" || attrs.height === "1") continue;
      push(images, seen, resolveHttp(pageUrl, attrs.src || ""), "img");
    }
  }

  if (!images.some((item) => item.source === "icon")) {
    push(images, seen, resolveHttp(pageUrl, "/favicon.ico"), "icon");
  }

  return { images: images.slice(0, 6), colors };
}
