import { lookupWebsite } from "@/lib/badge/lookup";
import { allowRequest, requestRateKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV === "production") {
    return new Response(null, { status: 404 });
  }
  if (!allowRequest(requestRateKey(request, "badge-logo"), 6, 60_000)) {
    return Response.json({ ok: false, code: "rate_limit" }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, code: "bad_address" }, { status: 400 });
  }
  const url = body && typeof body === "object" && "url" in body && typeof (body as { url?: unknown }).url === "string"
    ? (body as { url: string }).url
    : "";
  try {
    const result = await lookupWebsite(url);
    if (!result.ok) return Response.json(result, { status: 400 });
    return Response.json(result);
  } catch {
    console.error("badge logo lookup failed");
    return Response.json({ ok: true, code: "not_found", logos: [], colors: [] });
  }
}
