export const RESUME_FOUND_NOTE = "We found your earlier estimate — check your email for a link to pick up where you left off";

/** Off until the resume letter is approved. Set RESUME_EMAIL_ENABLED=true to send it. */
export function resumeEmailsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const flag = (env.RESUME_EMAIL_ENABLED || "").trim().toLowerCase();
  return flag === "true" || flag === "1" || flag === "yes";
}

export function resumeFoundNote(): string {
  return RESUME_FOUND_NOTE;
}
