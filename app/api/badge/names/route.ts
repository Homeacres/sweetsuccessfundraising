import { blockedBadgeFields } from "@/lib/badge/brand-names";
import { allowRequest, requestRateKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function textField(body: unknown, key: "fundraiserName" | "groupName"): string {
  if (!body || typeof body !== "object" || !(key in body)) return "";
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV === "production") {
    return new Response(null, { status: 404 });
  }
  if (!allowRequest(requestRateKey(request, "badge-names"), 30, 60_000)) {
    return Response.json({ ok: false, code: "rate_limit" }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, code: "brand", fields: [] }, { status: 400 });
  }
  const fields = blockedBadgeFields({
    fundraiserName: textField(body, "fundraiserName"),
    groupName: textField(body, "groupName"),
  });
  if (fields.length) return Response.json({ ok: false, code: "brand", fields }, { status: 400 });
  return Response.json({ ok: true, code: "ok", fields: [] });
}
