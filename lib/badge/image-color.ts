import { inflateSync } from "node:zlib";
import { decode as decodeJpeg } from "jpeg-js";

type Sample = [number, number, number, number];

function hex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((channel) => Math.max(0, Math.min(255, channel)).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

export function dominantFromSamples(pixels: Sample[], limit = 4): string[] {
  const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
  let opaque = 0;
  for (const [r, g, b, a] of pixels) {
    if (a < 128) continue;
    opaque += 1;
    if (r > 245 && g > 245 && b > 245) continue;
    const qr = Math.min(255, Math.round(r / 24) * 24);
    const qg = Math.min(255, Math.round(g / 24) * 24);
    const qb = Math.min(255, Math.round(b / 24) * 24);
    const key = `${qr},${qg},${qb}`;
    const current = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    current.n += 1;
    current.r += r;
    current.g += g;
    current.b += b;
    buckets.set(key, current);
  }
  const ranked = [...buckets.values()].sort((left, right) => right.n - left.n);
  const colors: string[] = [];
  for (const bucket of ranked) {
    if (colors.length >= limit) break;
    if (colors.length > 0 && bucket.n < Math.max(3, opaque * 0.015)) continue;
    const color = hex(Math.round(bucket.r / bucket.n), Math.round(bucket.g / bucket.n), Math.round(bucket.b / bucket.n));
    if (!colors.includes(color)) colors.push(color);
  }
  return colors;
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const pa = Math.abs(estimate - left);
  const pb = Math.abs(estimate - up);
  const pc = Math.abs(estimate - upLeft);
  if (pa <= pb && pa <= pc) return left;
  if (pb <= pc) return up;
  return upLeft;
}

function unfilter(data: Buffer, height: number, rowLength: number, bpp: number): Buffer {
  const out = Buffer.alloc(height * rowLength);
  let offset = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = data[offset];
    offset += 1;
    const row = y * rowLength;
    for (let x = 0; x < rowLength; x += 1) {
      const raw = data[offset];
      offset += 1;
      const left = x >= bpp ? out[row + x - bpp] : 0;
      const up = y > 0 ? out[row - rowLength + x] : 0;
      const upLeft = y > 0 && x >= bpp ? out[row - rowLength + x - bpp] : 0;
      let value = raw;
      if (filter === 1) value = (raw + left) & 255;
      else if (filter === 2) value = (raw + up) & 255;
      else if (filter === 3) value = (raw + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) value = (raw + paeth(left, up, upLeft)) & 255;
      else if (filter !== 0) return Buffer.alloc(0);
      out[row + x] = value;
    }
  }
  return out;
}

function samplesFromPng(buf: Buffer): Sample[] {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(signature)) return [];
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat: Buffer[] = [];
  let palette = Buffer.alloc(0);
  let trns = Buffer.alloc(0);
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const start = offset + 8;
    const end = start + length;
    if (end + 4 > buf.length) return [];
    const data = buf.subarray(start, end);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[12] !== 0) return [];
      if (width < 1 || height < 1 || width > 2048 || height > 2048) return [];
    } else if (type === "PLTE") palette = Buffer.from(data);
    else if (type === "tRNS") trns = Buffer.from(data);
    else if (type === "IDAT") idat.push(Buffer.from(data));
    else if (type === "IEND") break;
    offset = end + 4;
  }
  if (!width || !height || !idat.length) return [];
  const channels = colorType === 0 || colorType === 3 ? 1 : colorType === 4 ? 2 : colorType === 2 ? 3 : colorType === 6 ? 4 : 0;
  if (!channels) return [];
  if (![1, 2, 4, 8].includes(bitDepth)) return [];
  if (bitDepth !== 8 && colorType !== 0 && colorType !== 3) return [];
  const rowLength = Math.ceil((width * bitDepth * channels) / 8);
  const bpp = Math.max(1, Math.ceil((bitDepth * channels) / 8));
  let inflated: Buffer;
  try {
    inflated = inflateSync(Buffer.concat(idat), { maxOutputLength: height * (rowLength + 1) + 64 });
  } catch {
    return [];
  }
  if (inflated.length < height * (rowLength + 1)) return [];
  const raw = unfilter(inflated, height, rowLength, bpp);
  if (!raw.length) return [];
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 4000)));
  const samples: Sample[] = [];
  const readIndex = (x: number, row: Buffer) => {
    if (bitDepth === 8) return row[x];
    const bit = x * bitDepth;
    const byte = row[Math.floor(bit / 8)];
    const shift = 8 - bitDepth - (bit % 8);
    return (byte >> shift) & ((1 << bitDepth) - 1);
  };
  for (let y = 0; y < height; y += step) {
    const row = raw.subarray(y * rowLength, (y + 1) * rowLength);
    for (let x = 0; x < width; x += step) {
      if (colorType === 3) {
        const index = readIndex(x, row);
        const paletteOffset = index * 3;
        if (paletteOffset + 2 >= palette.length) continue;
        const alpha = trns.length > index ? trns[index] : 255;
        samples.push([palette[paletteOffset], palette[paletteOffset + 1], palette[paletteOffset + 2], alpha]);
      } else if (colorType === 0) {
        const gray = bitDepth === 8 ? row[x] : Math.round((readIndex(x, row) * 255) / ((1 << bitDepth) - 1));
        samples.push([gray, gray, gray, 255]);
      } else if (colorType === 4) {
        samples.push([row[x * 2], row[x * 2], row[x * 2], row[x * 2 + 1]]);
      } else if (colorType === 2) {
        const i = x * 3;
        samples.push([row[i], row[i + 1], row[i + 2], 255]);
      } else {
        const i = x * 4;
        samples.push([row[i], row[i + 1], row[i + 2], row[i + 3]]);
      }
    }
  }
  return samples;
}

function samplesFromGif(buf: Buffer): Sample[] {
  if (buf.length < 13) return [];
  const header = buf.toString("ascii", 0, 6);
  if (header !== "GIF87a" && header !== "GIF89a") return [];
  const width = buf.readUInt16LE(6);
  const height = buf.readUInt16LE(8);
  if (width > 2048 || height > 2048) return [];
  const packed = buf[10];
  if ((packed & 0x80) === 0) return [];
  const count = 1 << ((packed & 0x07) + 1);
  const samples: Sample[] = [];
  let offset = 13;
  for (let index = 0; index < count && offset + 2 < buf.length; index += 1) {
    samples.push([buf[offset], buf[offset + 1], buf[offset + 2], 255]);
    offset += 3;
  }
  return samples;
}

function samplesFromSvg(text: string): Sample[] {
  const samples: Sample[] = [];
  const re = /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) && samples.length < 24) {
    let body = match[1];
    if (body.length === 3) body = body.split("").map((char) => char + char).join("");
    const r = parseInt(body.slice(0, 2), 16);
    const g = parseInt(body.slice(2, 4), 16);
    const b = parseInt(body.slice(4, 6), 16);
    samples.push([r, g, b, 255]);
  }
  return samples;
}

export function pngDimensions(buf: Buffer): { width: number; height: number } | null {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(signature)) return null;
  if (buf.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

export function sniffImage(buf: Buffer, contentType: string): { mime: string } | null {
  const type = contentType.split(";")[0].trim().toLowerCase();
  if (buf.length >= 8 && buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") {
    const size = pngDimensions(buf);
    if (size && (size.width > 2048 || size.height > 2048 || size.width < 1 || size.height < 1)) return null;
    return { mime: "image/png" };
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg" };
  if (buf.length >= 6 && (buf.toString("ascii", 0, 6) === "GIF87a" || buf.toString("ascii", 0, 6) === "GIF89a")) {
    const width = buf.readUInt16LE(6);
    const height = buf.readUInt16LE(8);
    if (width > 2048 || height > 2048) return null;
    return { mime: "image/gif" };
  }
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { mime: "image/webp" };
  const head = buf.subarray(0, Math.min(buf.length, 240)).toString("utf8").trimStart().toLowerCase();
  if ((type === "image/svg+xml" || head.startsWith("<svg") || head.startsWith("<?xml")) && svgIsSafe(buf.toString("utf8"))) {
    return { mime: "image/svg+xml" };
  }
  if (buf.length >= 6 && buf.readUInt16LE(0) === 0 && buf.readUInt16LE(2) === 1) {
    const png = pngInsideIco(buf);
    if (png) return sniffImage(png, "image/png");
  }
  return null;
}

export function pngInsideIco(buf: Buffer): Buffer | null {
  if (buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const count = buf.readUInt16LE(4);
  let best: Buffer | null = null;
  let bestSize = 0;
  for (let index = 0; index < count; index += 1) {
    const entry = 6 + index * 16;
    if (entry + 16 > buf.length) break;
    const bytes = buf.readUInt32LE(entry + 8);
    const start = buf.readUInt32LE(entry + 12);
    if (start + 8 > buf.length || bytes < 8) continue;
    const chunk = buf.subarray(start, Math.min(buf.length, start + bytes));
    if (chunk[0] === 0x89 && chunk.toString("ascii", 1, 4) === "PNG" && chunk.length > bestSize) {
      best = Buffer.from(chunk);
      bestSize = chunk.length;
    }
  }
  return best;
}

function svgIsSafe(text: string): boolean {
  const lower = text.toLowerCase();
  if (!lower.includes("<svg")) return false;
  if (lower.includes("<script") || lower.includes("<foreignobject") || lower.includes("<iframe") || lower.includes("<embed") || lower.includes("<object")) return false;
  if (lower.includes("javascript:") || /on[a-z]+\s*=/.test(lower)) return false;
  return text.length < 500_000;
}

export function dominantColors(buf: Buffer, mime: string): string[] {
  try {
    if (mime === "image/png") return dominantFromSamples(samplesFromPng(buf));
    if (mime === "image/gif") return dominantFromSamples(samplesFromGif(buf));
    if (mime === "image/svg+xml") return dominantFromSamples(samplesFromSvg(buf.toString("utf8")));
    if (mime === "image/jpeg") {
      const decoded = decodeJpeg(buf, { maxResolutionInMP: 2, maxMemoryUsageInMB: 24, useTArray: true, formatAsRGBA: true });
      if (!decoded.width || !decoded.height || decoded.width > 2048 || decoded.height > 2048) return [];
      const step = Math.max(1, Math.floor(Math.sqrt((decoded.width * decoded.height) / 4000)));
      const samples: Sample[] = [];
      for (let y = 0; y < decoded.height; y += step) {
        for (let x = 0; x < decoded.width; x += step) {
          const i = (y * decoded.width + x) * 4;
          samples.push([decoded.data[i], decoded.data[i + 1], decoded.data[i + 2], decoded.data[i + 3]]);
        }
      }
      return dominantFromSamples(samples);
    }
  } catch {
    return [];
  }
  return [];
}

export function imagePayload(buf: Buffer, contentType: string): { mime: string; body: Buffer } | null {
  const ico = pngInsideIco(buf);
  const source = ico ?? buf;
  const sniffed = sniffImage(source, ico ? "image/png" : contentType);
  if (!sniffed) return null;
  return { mime: sniffed.mime, body: source };
}
