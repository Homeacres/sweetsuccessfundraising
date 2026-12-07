import { createHash } from "node:crypto";
import { allowRequest, requestRateKey } from "@/lib/rate-limit";
import { resumeLookupResponse, sendResumeIfKnown } from "@/lib/resume";
import { isEmail } from "@/lib/text";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const same = resumeLookupResponse();
  if (!allowRequest(requestRateKey(request, "apply-resume"), 5, 10 * 60_000)) {
    return Response.json(same);
  }
  let email = "";
  try {
    const body = await request.json();
    email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  } catch {
    return Response.json(same);
  }
  if (!isEmail(email)) return Response.json(same);
  const emailKey = createHash("sha256").update(email).digest("hex").slice(0, 20);
  if (!allowRequest(`resume-email:${emailKey}`, 3, 60 * 60_000)) return Response.json(same);
  try {
    await sendResumeIfKnown(email);
  } catch (error) {
    console.error("resume email failed", error instanceof Error ? error.message : "error");
  }
  return Response.json(same);
}
