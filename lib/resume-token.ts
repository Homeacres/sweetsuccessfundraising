import { createHmac, timingSafeEqual } from "node:crypto";

export const RESUME_LINK_MS = 24 * 60 * 60 * 1000;

export function signResumeToken(organizerId: string, secret: string, now = Date.now()): string {
  const exp = now + RESUME_LINK_MS;
  const body = `resume.${organizerId}.${exp}`;
  const mac = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verifyResumeToken(
  token: string,
  secret: string,
  now = Date.now(),
): { organizerId: string; mac: string } | null {
  const split = token.lastIndexOf(".");
  if (split <= 0) return null;
  const body = token.slice(0, split);
  const mac = token.slice(split + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  const match = body.match(/^resume\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(\d+)$/i);
  if (!match) return null;
  const exp = Number(match[2]);
  if (!Number.isFinite(exp) || exp < now) return null;
  return { organizerId: match[1], mac };
}
