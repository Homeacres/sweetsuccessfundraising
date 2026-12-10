import { deflateSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fitCurvedLabel, heroRadius, maxArcSpan, placeArcText } from "@/lib/badge/arc-text";
import { CANDY_BRANDS, brandInText } from "@/lib/badge/brand-names";
import { INAPPROPRIATE_WORDS, inappropriateInText } from "@/lib/badge/blocked-words";
import { applyLogoPalette, contrastRatio, logoColoursFromSamples, readableLogoCombo } from "@/lib/badge/logo-colours";
import { fetchPublic, PublicUrlError } from "@/lib/badge/fetch-public";
import { dominantColors } from "@/lib/badge/image-color";
import { BADGE_IDEAS, HELD_NAMES, cycleSetIndex, namesFromSet } from "@/lib/badge/ideas";
import { lookupWebsite } from "@/lib/badge/lookup";
import { cssColorToHex, parseLogoPage } from "@/lib/badge/logo-html";
import { BADGE_COPY, FLAVOUR_LABELS } from "@/lib/badge/copy";
import {
  BADGE_BLEED_IN,
  BADGE_BLEED_PX,
  BADGE_CUT_PX,
  BADGE_DIAMETER_IN,
  BADGE_DPI,
  BADGE_PREVIEW_PX,
  BADGE_SHEET_PX,
  BUNDLE_FILENAME,
  EMPTY_DESIGN,
  FLAVOUR_IDS,
  LOGO_MAX_BYTES,
  NAME_MAX,
  RIM_IN,
  RIM_PX,
  SAFE_MARGIN_PX,
  applyIdea,
  badgeFileName,
  badgeInitials,
  badgeLayout,
  dataUrlLooksLikePngOrJpeg,
  designForFlavour,
  issuesForLock,
  lockedRing,
  productNamesLocked,
  logoFileAllowed,
  paintColours,
} from "@/lib/badge/spec";
import { zipStored } from "@/lib/badge/zip";
import { PublicUrlError as UrlError, checkPublicUrl, isBlockedAddress, normalizeWebsite } from "@/lib/badge/ssrf";

const RINGS = {
  original: "#EA580C",
  berry: "#DC2626",
  sour: "#84CC16",
} as const;

function crc32(buf: Buffer): number {
  let crc = ~0;
  for (const byte of buf) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodeRgbPng(width: number, height: number, rgb: number[]): Buffer {
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 3);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const source = (y * width + x) * 3;
      const dest = row + 1 + x * 3;
      raw[dest] = rgb[source];
      raw[dest + 1] = rgb[source + 1];
      raw[dest + 2] = rgb[source + 2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const publicResolve = async () => ["93.184.216.34"];

describe("locked flavour ring", () => {
  it("maps each flavour to its ring colour and ignores any other colour", () => {
    expect(FLAVOUR_IDS).toEqual(["original", "berry", "sour"]);
    expect(lockedRing("original")).toBe(RINGS.original);
    expect(lockedRing("berry")).toBe(RINGS.berry);
    expect(lockedRing("sour")).toBe(RINGS.sour);
    for (const flavour of FLAVOUR_IDS) {
      const painted = paintColours({ ...designForFlavour(EMPTY_DESIGN, flavour), ring: "#000000" });
      expect(painted.ring).toBe(RINGS[flavour]);
    }
  });

  it("fills all three names from an idea and keeps the shared group name and logo", () => {
    const design = {
      ...EMPTY_DESIGN,
      groupName: "River Hawks",
      outline: true,
      logoDataUrl: "data:image/png;base64,iVBORw0KGgo",
    };
    const names = namesFromSet(BADGE_IDEAS.hockey.sets[0]);
    const next = applyIdea(design, names, BADGE_IDEAS.hockey.moods[0]);
    expect(next.names).toEqual({
      original: "Puck Drop Crunch",
      berry: "Power Play Crunch",
      sour: "Overtime Crunch",
    });
    expect(next.groupName).toBe("River Hawks");
    expect(next.outline).toBe(BADGE_IDEAS.hockey.moods[0].outline);
    expect(next.logoDataUrl).toBe(design.logoDataUrl);
    expect(next.background).toBe("#F0F9FF");
    expect(paintColours(designForFlavour(next, "original")).ring).toBe(RINGS.original);
    expect(paintColours(designForFlavour(next, "berry")).ring).toBe(RINGS.berry);
    expect(paintColours(designForFlavour(next, "sour")).ring).toBe(RINGS.sour);
    expect(designForFlavour(next, "berry")).not.toHaveProperty("ring");
    expect(namesFromSet(BADGE_IDEAS.hockey.sets[1])).toEqual({
      original: "Breakaway Crunch",
      berry: "Hat Trick Crunch",
      sour: "Celly Crunch",
    });
    expect(cycleSetIndex(0, BADGE_IDEAS.hockey.sets.length)).toBe(1);
    expect(cycleSetIndex(1, BADGE_IDEAS.hockey.sets.length)).toBe(0);
  });
});

describe("badge export dimensions", () => {
  it("builds a 600 dpi circle with die-cut bleed and a smaller preview", () => {
    expect(BADGE_DIAMETER_IN).toBe(1.65);
    expect(BADGE_DPI).toBe(600);
    expect(BADGE_CUT_PX).toBe(990);
    expect(BADGE_CUT_PX).toBe(BADGE_DIAMETER_IN * BADGE_DPI);
    expect(BADGE_BLEED_IN).toBe(0.05);
    expect(BADGE_BLEED_PX).toBe(30);
    expect(BADGE_BLEED_PX).toBe(BADGE_BLEED_IN * BADGE_DPI);
    expect(BADGE_SHEET_PX).toBe(BADGE_CUT_PX + BADGE_BLEED_PX * 2);
    expect(BADGE_SHEET_PX).toBe(1050);
    expect(BADGE_PREVIEW_PX).toBe(350);
    expect(BADGE_SHEET_PX / BADGE_PREVIEW_PX).toBe(3);
    expect(BADGE_PREVIEW_PX).toBeLessThan(BADGE_CUT_PX);

    expect(RIM_IN).toBe(0.07);
    expect(Math.round(RIM_IN * BADGE_DPI)).toBe(RIM_PX);
    expect(RIM_PX).toBeGreaterThanOrEqual(35);
    expect(RIM_PX).toBeLessThanOrEqual(50);
    expect(RIM_IN).toBeGreaterThanOrEqual(0.06);
    expect(RIM_IN).toBeLessThanOrEqual(0.08);

    const print = badgeLayout(BADGE_SHEET_PX);
    expect(print.cutR * 2).toBe(990);
    expect(print.bleedR * 2).toBe(1050);
    expect(print.cutR - print.innerR).toBe(RIM_PX);
    expect(print.bleedR - print.innerR).toBe(RIM_PX + BADGE_BLEED_PX);
    expect(print.innerR - print.safeR).toBe(SAFE_MARGIN_PX);
    expect(print.safeR).toBeLessThan(print.innerR);
    expect(print.innerR).toBeLessThan(print.cutR);
    expect(print.cutR).toBeLessThan(print.bleedR);
    expect(print.safeR).toBeGreaterThan(print.cutR * 0.8);

    const preview = badgeLayout(BADGE_PREVIEW_PX);
    expect(preview.cutR * 2).toBe(330);
    expect(preview.bleedR * 2).toBe(350);

    const builder = readFileSync("components/BadgeBuilder.tsx", "utf8");
    const draw = readFileSync("lib/badge/draw.ts", "utf8");
    expect(builder).toContain("BADGE_SHEET_PX");
    expect(builder).toContain("BADGE_PREVIEW_PX");
    expect(builder).toContain("guides: false");
    expect(draw).toContain("paintColours");
    expect(draw).not.toContain("design.ring");
    expect(draw).toContain("if (guides)");
    expect(draw).toContain("placeArcText");
    expect(draw).not.toContain("cutR * 0.9");
    const builderCalls = readFileSync("components/BadgeBuilder.tsx", "utf8");
    expect(builderCalls).toContain("drawBadge");
  });
});

describe("badge copy and idea lists", () => {
  it("uses the draft wording and keeps every suggestion short enough to edit by deleting a line", () => {
    expect(BADGE_COPY.rights).toBe("I have the right to use this logo.");
    expect(BADGE_COPY.lockTitle).toBe("Lock this design?");
    expect(BADGE_COPY.signOff).toBe("The Sweet Success Family");
    expect(FLAVOUR_LABELS.original).toBe("Original (orange rim)");
    expect(FLAVOUR_LABELS.berry).toBe("Berry (red rim)");
    expect(FLAVOUR_LABELS.sour).toBe("Sour (lime rim)");
    expect(BADGE_COPY.intro).toBe("Design three round badges for your group, one for each flavour: Original, Berry and Sour. Each outer ring is set by its flavour’s colour and stays put. Everything inside is yours. Your group name, logo and colours carry across all three, and each one gets its own name.");
    expect(BADGE_COPY.downloadBundle).toBe("Download all files");
    expect(BADGE_COPY.downloadBundleHelp).toBe("A zip with all three print files and previews.");
    expect(BADGE_COPY.intro).not.toContain("PLACEHOLDER");
    expect(BADGE_COPY.downloadBundle).not.toContain("PLACEHOLDER");
    expect(BADGE_COPY.inappropriateName).toContain("[PLACEHOLDER — CORA]");
    expect(BADGE_COPY.productsHeading).toBe("Name your products");
    expect(BADGE_COPY.productsHelp).toBe("You’ll be offering all three flavours, so give each one its own name. This is your chance to personalize your fundraiser. Please refrain from using candy brand names.");
    expect(BADGE_COPY.backgroundHelp).toContain("inside the rim");
    expect(NAME_MAX).toBe(22);

    const rings = new Set<string>(Object.values(RINGS));
    const shown = new Set<string>();
    for (const list of Object.values(BADGE_IDEAS)) {
      expect(list.sets.length).toBeGreaterThan(0);
      expect(list.moods).toHaveLength(3);
      for (const set of list.sets) {
        expect(set).toHaveLength(3);
        for (const name of set) {
          expect([...name].length).toBeLessThanOrEqual(22);
          expect(name.trim()).toBe(name);
          shown.add(name);
        }
      }
      const outlines = new Set(list.moods.map((mood) => mood.outline));
      expect(outlines.size).toBeGreaterThan(0);
      for (const mood of list.moods) {
        expect(typeof mood.outline).toBe("boolean");
        for (const color of [mood.background, mood.accent, mood.text]) {
          expect(color).toMatch(/^#[0-9A-F]{6}$/);
          expect(rings.has(color)).toBe(false);
        }
      }
    }
    expect(shown.size).toBe(36);
    for (const name of HELD_NAMES) expect(shown.has(name), name).toBe(false);

    const files = [
      "lib/badge/copy.ts",
      "lib/badge/ideas.ts",
      "components/BadgeBuilder.tsx",
      "app/o/badge/page.tsx",
    ];
    const banned = [/skittles/i, /jolly\s*ranch/i, /\bgumm(?:y|ies)\b/i, /starburst/i, /haribo/i, /\$\s?\d/, /\b20\d{2}\b/, /Original Fruit/, /Sour Fruit/];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const pattern of banned) expect(source, file).not.toMatch(pattern);
    }
  });

  it("requires all three product names, and logo rights, before locking", () => {
    const named = { original: "Camp Crunch", berry: "Berry Crunch", sour: "Sour Crunch" };
    expect(issuesForLock({ names: { ...named, original: "   " }, groupName: "", hasLogo: false, rights: false })).toContain("original_empty");
    expect(issuesForLock({ names: { ...named, berry: "" }, groupName: "", hasLogo: false, rights: false })).toContain("berry_empty");
    expect(issuesForLock({ names: { ...named, sour: "" }, groupName: "", hasLogo: false, rights: false })).toContain("sour_empty");
    expect(issuesForLock({ names: { original: "x".repeat(23), berry: "Berry Crunch", sour: "Sour Crunch" }, groupName: "y".repeat(23), hasLogo: false, rights: false })).toEqual(["original_long", "group_long"]);
    expect(issuesForLock({ names: named, groupName: "Pack", hasLogo: true, rights: false })).toContain("rights");
    expect(issuesForLock({ names: named, groupName: "Pack", hasLogo: true, rights: true })).toEqual([]);
    expect(issuesForLock({ names: { ...named, berry: "Skitles" }, groupName: "Pack", hasLogo: false, rights: false })).toContain("berry_brand");
    expect(issuesForLock({ names: { ...named, sour: "sk1ttlez" }, groupName: "Pack", hasLogo: false, rights: false })).toContain("sour_brand");
    expect(issuesForLock({ names: { ...named, original: "sh1t" }, groupName: "Pack", hasLogo: false, rights: false })).toContain("original_inappropriate");
    expect(productNamesLocked(0)).toBe(false);
    expect(productNamesLocked(1)).toBe(true);
    expect(badgeFileName("original", "print")).toBe("rainbow-shells-original-print.png");
    expect(badgeFileName("berry", "preview")).toBe("rainbow-shells-berry-preview.png");
    expect(badgeFileName("sour", "print")).toBe("rainbow-shells-sour-print.png");
    expect(BUNDLE_FILENAME).toBe("rainbow-shells-badges.zip");
    const zip = zipStored([
      { name: badgeFileName("original", "print"), bytes: Uint8Array.from([1, 2, 3]) },
      { name: badgeFileName("sour", "preview"), bytes: Uint8Array.from([4, 5]) },
    ]);
    expect(Buffer.from(zip).includes(Buffer.from("rainbow-shells-original-print.png"))).toBe(true);
    expect(Buffer.from(zip).includes(Buffer.from("rainbow-shells-sour-preview.png"))).toBe(true);
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    expect(logoFileAllowed("image/svg+xml", "mark.svg", 1000)).toBe("type");
    expect(logoFileAllowed("image/jpeg", "mark.jpg", LOGO_MAX_BYTES + 1)).toBe("size");
    expect(logoFileAllowed("image/png", "mark.png", 1000)).toBe("ok");
  });
});

describe("curved badge text", () => {
  it("keeps a 22-character name upright on the curves and inside the safe circle", () => {
    const safeR = badgeLayout(BADGE_SHEET_PX).safeR;
    const longName = "First Position Crunch";
    expect([...longName].length).toBeLessThanOrEqual(22);
    const widthsAtOne = [...longName].map(() => 0.52);
    const top = fitCurvedLabel(widthsAtOne, safeR, "top", true);
    expect(top.span).toBeLessThanOrEqual(maxArcSpan("top") + 0.001);
    expect(top.radius + top.size * 0.7).toBeLessThanOrEqual(safeR + 0.01);
    const glyphs = placeArcText(longName, widthsAtOne.map((width) => width * top.size), top.radius, "top");
    expect(glyphs[0].angle).toBeLessThan(-Math.PI / 2);
    expect(glyphs[glyphs.length - 1].angle).toBeGreaterThan(-Math.PI / 2);
    expect(Math.abs(glyphs[Math.floor(glyphs.length / 2)].rotation)).toBeLessThan(0.25);

    const group = "River Hawks";
    const bottomWidths = [...group].map(() => 0.5);
    const bottom = fitCurvedLabel(bottomWidths, safeR, "bottom", false);
    const bottomGlyphs = placeArcText(group, bottomWidths.map((width) => width * bottom.size), bottom.radius, "bottom");
    expect(bottomGlyphs[0].angle).toBeGreaterThan(Math.PI / 2);
    expect(bottomGlyphs[bottomGlyphs.length - 1].angle).toBeLessThan(Math.PI / 2);
    for (const glyph of bottomGlyphs) {
      const upright = Math.atan2(Math.sin(glyph.rotation), Math.cos(glyph.rotation));
      expect(Math.abs(upright)).toBeLessThan(Math.PI / 2);
    }
    expect(heroRadius(safeR, top, bottom)).toBeLessThan(Math.min(top.radius, bottom.radius));
    expect(badgeInitials("River Hawks", "Celly Crunch")).toBe("RH");
    expect(badgeInitials("", "Spotlight Crunch")).toBe("SC");
    expect(badgeInitials("", "")).toBe("");
  });
});

describe("logo colour extraction", () => {
  it("ignores transparent and near-white pixels, then picks a readable combo that leaves the rim alone", () => {
    const pixels: [number, number, number, number][] = [];
    for (let index = 0; index < 80; index += 1) pixels.push([45, 26, 78, 255]);
    for (let index = 0; index < 40; index += 1) pixels.push([201, 168, 76, 255]);
    for (let index = 0; index < 30; index += 1) pixels.push([250, 250, 250, 255]);
    for (let index = 0; index < 24; index += 1) pixels.push([236, 228, 214, 255]);
    for (let index = 0; index < 20; index += 1) pixels.push([201, 168, 76, 0]);
    const colours = logoColoursFromSamples(pixels);
    expect(colours.length).toBeGreaterThanOrEqual(2);
    expect(colours.length).toBeLessThanOrEqual(6);
    expect(colours).toContain("#2D1A4E");
    expect(colours).toContain("#C9A84C");
    expect(colours.some((color) => color.startsWith("#F"))).toBe(false);

    const combo = readableLogoCombo(colours);
    expect(Object.keys(combo).sort()).toEqual(["accent", "background", "outline", "text"]);
    expect(combo.background).toBe("#2D1A4E");
    expect(contrastRatio(combo.text, combo.background)).toBeGreaterThanOrEqual(3);
    if (contrastRatio(combo.text, combo.background) < 4.5) expect(combo.outline).toBe(true);

    const weak = readableLogoCombo(["#D8D0C4", "#E6DCC8"]);
    expect(contrastRatio(weak.text, weak.background)).toBeGreaterThanOrEqual(3);
    if (contrastRatio(weak.text, weak.background) < 4.5) expect(weak.outline).toBe(true);
    expect([weak.background, weak.accent, weak.text]).not.toContain("#EA580C");
    expect([weak.background, weak.accent, weak.text]).not.toContain("#DC2626");
    expect([weak.background, weak.accent, weak.text]).not.toContain("#84CC16");

    const design = { ...EMPTY_DESIGN, names: { original: "Camp Crunch", berry: "Celly Crunch", sour: "Sour Crunch" }, groupName: "River Hawks" };
    const next = applyLogoPalette(design, combo);
    expect(next.names).toEqual(design.names);
    expect(paintColours(designForFlavour(next, "berry")).ring).toBe("#DC2626");
    expect(paintColours(designForFlavour(next, "original")).ring).toBe("#EA580C");
    expect(paintColours(designForFlavour(next, "sour")).ring).toBe("#84CC16");
    expect(next.background).toBe(combo.background);
    expect(next.text).toBe(combo.text);
    expect(next.outline).toBe(combo.outline);
  });
});

describe("candy brand guard", () => {
  it("blocks disguised brand names and lets every idea name through", () => {
    expect(brandInText("Skittles")).toBeTruthy();
    expect(brandInText("sk1ttles")).toBeTruthy();
    expect(brandInText("skit tles")).toBeTruthy();
    expect(brandInText("skittle's")).toBeTruthy();
    expect(brandInText("Skitles")).toBeTruthy();
    expect(brandInText("Skittel")).toBeTruthy();
    expect(brandInText("SKITTLE")).toBeTruthy();
    expect(brandInText("sk1ttlez")).toBeTruthy();
    expect(brandInText("skittels")).toBeTruthy();
    expect(brandInText("skittl")).toBeTruthy();
    expect(brandInText("skkittles")).toBeTruthy();
    expect(brandInText("s k i t t l e s")).toBeTruthy();
    expect(brandInText("skittlez")).toBeTruthy();
    expect(brandInText("Jolly Rancher")).toBeTruthy();
    expect(brandInText("m&m")).toBeTruthy();
    expect(brandInText("M and Ms")).toBeTruthy();
    expect(brandInText("sour-patch")).toBeTruthy();
    expect(brandInText("life savers")).toBeTruthy();
    expect(brandInText("sweet tarts")).toBeTruthy();
    expect(brandInText("Skitles Crunch")).toBeTruthy();
    for (const safe of ["Skate", "Kittens", "Marshmallow", "Nerdy", "Smartest", "Marshall", "Smart", "marshmallow night", "Celly Crunch", "First Position Crunch"]) {
      expect(brandInText(safe), safe).toBeNull();
    }
    for (const brand of CANDY_BRANDS) expect(brandInText(brand), brand).toBeTruthy();
    for (const list of Object.values(BADGE_IDEAS)) {
      for (const set of list.sets) {
        for (const name of set) expect(brandInText(name), name).toBeNull();
      }
    }
    for (const name of HELD_NAMES) expect(brandInText(name), name).toBeNull();
    for (const word of INAPPROPRIATE_WORDS) expect(inappropriateInText(word), word).toBeTruthy();
    expect(inappropriateInText("sh1t")).toBeTruthy();
    expect(inappropriateInText("fuk crunch")).toBeTruthy();
    for (const safe of ["class", "hello", "assistant", "classic", "Scunthorpe", "peacock", "Team Crunch", "Club Crunch", "Group Crunch"]) {
      expect(inappropriateInText(safe), safe).toBeNull();
    }
    for (const list of Object.values(BADGE_IDEAS)) {
      for (const set of list.sets) {
        for (const name of set) expect(inappropriateInText(name), name).toBeNull();
      }
    }
    expect(readFileSync("components/BadgeBuilder.tsx", "utf8")).not.toContain("HELD_NAMES");
    expect(issuesForLock({
      names: { original: "Camp Crunch", berry: "sk1ttles", sour: "Sour Crunch" },
      groupName: "River Hawks",
      hasLogo: false,
      rights: false,
    })).toContain("berry_brand");
    expect(issuesForLock({
      names: { original: "Skitles", berry: "Berry Crunch", sour: "Sour Crunch" },
      groupName: "Smartest",
      hasLogo: false,
      rights: false,
    })).toEqual(["original_brand"]);
  });
});

describe("website logo lookup guards", () => {
  it("blocks private and internal addresses", async () => {
    await expect(checkPublicUrl("http://127.0.0.1/latest")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://10.1.2.3/")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://169.254.169.254/latest")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://192.168.0.4/")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://172.16.0.8/")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://[::1]/")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://2130706433/")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://127.0.0.01/")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("file:///etc/passwd")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://user:pass@example.com/")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://localhost/admin")).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("http://example.com/", async () => ["8.8.8.8", "10.0.0.2"])).rejects.toBeInstanceOf(UrlError);
    await expect(checkPublicUrl("https://example.com/", publicResolve)).resolves.toMatchObject({ address: "93.184.216.34" });
    expect(isBlockedAddress("169.254.169.254")).toBe(true);
    expect(isBlockedAddress("8.8.8.8")).toBe(false);
    expect(normalizeWebsite("yourstudio.ca")).toBe("https://yourstudio.ca/");
    expect(normalizeWebsite("javascript:alert(1)")).toBeNull();
  });

  it("does not follow a redirect onto an internal address", async () => {
    const calls: string[] = [];
    await expect(fetchPublic("http://example.com/start", {
      maxBytes: 1000,
      timeoutMs: 1000,
      accept: "text/html",
      deps: {
        resolve: publicResolve,
        request: async (url, address) => {
          calls.push(`${address} ${url.href}`);
          return { status: 302, headers: { location: "http://169.254.169.254/latest" }, body: Buffer.alloc(0) };
        },
      },
    })).rejects.toBeInstanceOf(PublicUrlError);
    expect(calls).toEqual(["93.184.216.34 http://example.com/start"]);
  });

  it("reads logo candidates and theme colour from a page", () => {
    const html = `
      <meta name="theme-color" content="#123456">
      <meta content="https://cdn.example/og.png" property="og:image">
      <link rel="apple-touch-icon" href="/apple.png">
      <img src="/assets/logo.jpg" alt="Studio mark" class="header">
      <img src="/pixel.gif" alt="logo" width="1" height="1">
    `;
    const parsed = parseLogoPage(html, "https://studio.example/about");
    expect(parsed.colors).toEqual(["#123456"]);
    expect(parsed.images.map((item) => item.url)).toEqual([
      "https://cdn.example/og.png",
      "https://studio.example/apple.png",
      "https://studio.example/assets/logo.jpg",
    ]);
    expect(cssColorToHex("rgb(10, 20, 30)")).toBe("#0A141E");
  });

  it("returns logos and colours from a public page, and refuses a private host", async () => {
    const png = encodeRgbPng(2, 2, [220, 20, 60, 220, 20, 60, 220, 20, 60, 220, 20, 60]);
    expect(dominantColors(png, "image/png")).toEqual(["#DC143C"]);
    expect(dataUrlLooksLikePngOrJpeg(`data:image/png;base64,${png.toString("base64")}`)).toBe(true);

    let requests = 0;
    const found = await lookupWebsite("https://studio.example/about", {
      resolve: publicResolve,
      request: async (url) => {
        requests += 1;
        if (url.pathname.endsWith(".png")) {
          return { status: 200, headers: { "content-type": "image/png" }, body: png };
        }
        const html = `<meta name="theme-color" content="#123456"><meta property="og:image" content="https://studio.example/logo.png">`;
        return { status: 200, headers: { "content-type": "text/html" }, body: Buffer.from(html) };
      },
    });
    expect(found.ok).toBe(true);
    if (found.ok) {
      expect(found.code).toBe("found");
      expect(found.logos).toHaveLength(1);
      expect(found.logos[0].dataUrl.startsWith("data:image/png;base64,")).toBe(true);
      expect(found.colors).toContain("#123456");
      expect(found.colors).toContain("#DC143C");
    }
    expect(requests).toBeGreaterThan(0);

    requests = 0;
    const blocked = await lookupWebsite("http://127.0.0.1/secret", {
      resolve: publicResolve,
      request: async () => {
        requests += 1;
        return { status: 200, headers: {}, body: Buffer.from("no") };
      },
    });
    expect(blocked).toEqual({ ok: false, code: "bad_address" });
    expect(requests).toBe(0);
  });
});
