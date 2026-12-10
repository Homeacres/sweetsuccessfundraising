import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export class PublicUrlError extends Error {
  constructor() {
    super("blocked");
    this.name = "PublicUrlError";
  }
}

const BLOCKED_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.google.com",
]);

export function isBlockedIPv4(ip: string): boolean {
  const parts = ip.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function ipv6Groups(ip: string): number[] | null {
  let value = ip.toLowerCase();
  if (value.includes("%")) return null;
  if (value.includes(".")) {
    const lastColon = value.lastIndexOf(":");
    const tail = value.slice(lastColon + 1);
    const v4 = canonicalIPv4(tail);
    if (!v4) return null;
    const [p0, p1, p2, p3] = v4.split(".").map(Number);
    const hi = ((p0 << 8) | p1).toString(16);
    const lo = ((p2 << 8) | p3).toString(16);
    value = `${value.slice(0, lastColon)}:${hi}:${lo}`;
  }
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (halves.length === 1 && head.length !== 8) return null;
  const missing = 8 - head.length - tail.length;
  if (missing < 0) return null;
  const groups = [...head, ...Array(missing).fill("0"), ...tail];
  if (groups.length !== 8) return null;
  const nums = groups.map((group) => (/^[0-9a-f]{1,4}$/.test(group) ? parseInt(group, 16) : Number.NaN));
  if (nums.some((num) => Number.isNaN(num))) return null;
  return nums;
}

export function isBlockedIPv6(ip: string): boolean {
  const groups = ipv6Groups(ip);
  if (!groups) return true;
  if (groups.every((group) => group === 0)) return true;
  if (groups[0] === 0 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0 && groups[6] === 0 && groups[7] === 1) {
    return true;
  }
  if (groups[0] === 0 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0xffff) {
    const v4 = `${(groups[6] >> 8) & 255}.${groups[6] & 255}.${(groups[7] >> 8) & 255}.${groups[7] & 255}`;
    return isBlockedIPv4(v4);
  }
  const first = groups[0];
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xffc0) === 0xfe80) return true;
  if ((first & 0xffc0) === 0xfec0) return true;
  if ((first & 0xff00) === 0xff00) return true;
  if (first === 0x2001 && groups[1] === 0xdb8) return true;
  if (groups[0] === 0x64 && groups[1] === 0xff9b) return true;
  return false;
}

export function isBlockedAddress(ip: string): boolean {
  const raw = ip.trim().toLowerCase();
  const mapped = raw.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isBlockedIPv4(mapped[1]);
  if (isIP(raw) === 4) return isBlockedIPv4(raw);
  if (raw.includes(":")) return isBlockedIPv6(raw);
  return true;
}

export function canonicalIPv4(host: string): string | null {
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  if (parts.some((part) => !/^\d{1,3}$/.test(part))) return null;
  if (parts.some((part) => part.length > 1 && part.startsWith("0"))) return null;
  const nums = parts.map(Number);
  if (nums.some((num) => num > 255)) return null;
  return nums.join(".");
}

function blockedHostname(hostname: string): boolean {
  const name = hostname.toLowerCase().replace(/\.$/, "");
  if (!name || name.length > 253) return true;
  if (BLOCKED_HOSTS.has(name)) return true;
  if (name.endsWith(".localhost") || name.endsWith(".local") || name.endsWith(".internal") || name.endsWith(".localdomain")) return true;
  if (name.includes("%") || name.includes(" ")) return true;
  if (/^0x[0-9a-f]+$/i.test(name) || /^\d+$/.test(name)) return true;
  if (/^[\d.]+$/.test(name)) return canonicalIPv4(name) === null || isBlockedIPv4(canonicalIPv4(name) as string);
  if (!name.includes(".")) return true;
  const labels = name.split(".");
  if (labels.some((label) => label.length > 63 || !/^[a-z0-9-]+$/i.test(label) || label.startsWith("-") || label.endsWith("-"))) return true;
  return false;
}

export type ResolveFn = (hostname: string) => Promise<string[]>;

export async function defaultResolve(hostname: string): Promise<string[]> {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((record) => record.address);
}

function preferredAddress(addresses: string[]): string {
  return addresses.find((address) => isIP(address) === 4) ?? addresses[0];
}

/** Accept only http(s) URLs whose host is a public address. */
export async function checkPublicUrl(raw: string, resolve: ResolveFn = defaultResolve): Promise<{ url: URL; address: string }> {
  if (raw.length > 2000) throw new PublicUrlError();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new PublicUrlError();
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new PublicUrlError();
  if (url.username || url.password) throw new PublicUrlError();
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (!hostname || blockedHostname(hostname)) throw new PublicUrlError();
  const literal = canonicalIPv4(hostname);
  if (literal) {
    if (isBlockedIPv4(literal)) throw new PublicUrlError();
    return { url, address: literal };
  }
  if (isIP(hostname) === 6) {
    if (isBlockedIPv6(hostname)) throw new PublicUrlError();
    return { url, address: hostname };
  }
  let addresses: string[];
  try {
    addresses = await resolve(hostname);
  } catch (error) {
    if (error instanceof PublicUrlError) throw error;
    throw new PublicUrlError();
  }
  if (!addresses.length || addresses.some((address) => isBlockedAddress(address))) throw new PublicUrlError();
  return { url, address: preferredAddress(addresses) };
}

export function normalizeWebsite(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 300 || /\s/.test(trimmed)) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}
