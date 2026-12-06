import { blockedBadgeFields } from "@/lib/badge/brand-names";
import { allowRequest, requestRateKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRODUCT_FIELDS = ["original", "berry", "sour"] as const;

function textField(record: Record<string, unknown> | null, key: string): string {
  if (!record || !(key in record)) return "";
  const value = record[key];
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
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const namesRecord = record && record.names && typeof record.names === "object" ? (record.names as Record<string, unknown>) : null;
  const names = {
    original: textField(namesRecord, PRODUCT_FIELDS[0]),
    berry: textField(namesRecord, PRODUCT_FIELDS[1]),
    sour: textField(namesRecord, PRODUCT_FIELDS[2]),
  };
  const fields = blockedBadgeFields({
    names,
    groupName: textField(record, "groupName"),
  });
  if (fields.length) return Response.json({ ok: false, code: "brand", fields }, { status: 400 });
  return Response.json({ ok: true, code: "ok", fields: [] });
}
