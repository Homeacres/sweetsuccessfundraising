import { isPersonalGmail } from "@/lib/email/send";

export const DEFAULT_REPLY_TO = "hello@sweetsuccessfundraising.com";

/** Outbound Reply-To. Independent of the inbound webhook domain. */
export function replyToAddress(env: Record<string, string | undefined> = process.env): string {
  const value = (env.REPLY_TO || DEFAULT_REPLY_TO).trim();
  if (!value || isPersonalGmail(value)) throw new Error("REPLY_TO cannot be a personal Gmail");
  return value;
}
