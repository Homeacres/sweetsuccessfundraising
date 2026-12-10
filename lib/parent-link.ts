/** One log row per participant. No new column. */
export function parentLinkEmailType(cpId: string): string {
  return `parent_link:${cpId}`;
}

const FINISHED = new Set(["cancelled", "closed", "packing", "shipped", "delivered", "paid_out"]);

/**
 * The letter waits for the fundraiser start date in America/Edmonton.
 * A campaign that has ended, or been closed or cancelled, does not get one.
 */
export function parentLinkDue(input: {
  start: string | null;
  end: string | null;
  status: string;
  today: string;
}): boolean {
  const start = (input.start || "").slice(0, 10);
  const end = (input.end || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start > input.today) return false;
  const status = input.status.trim().toLowerCase();
  if (FINISHED.has(status)) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(end) && end < input.today) return false;
  return true;
}

export type ParentLinkCandidate = {
  cpId: string;
  shareToken: string;
  parentEmail: string;
  parentFirst: string;
  participantName: string;
  start: string | null;
  end: string | null;
  status: string;
  candyNames?: string[];
  badgeUrl?: string | null;
};

/** Due campaigns only, and never a participant who already has a sent log row. */
export function parentLinksToSend(
  rows: ParentLinkCandidate[],
  today: string,
  alreadySent: ReadonlySet<string>,
): ParentLinkCandidate[] {
  return rows.filter((row) => {
    if (!row.cpId || !row.shareToken || !row.parentEmail) return false;
    if (alreadySent.has(row.cpId)) return false;
    return parentLinkDue({ start: row.start, end: row.end, status: row.status, today });
  });
}

export async function dispatchParentLinks(input: {
  today: string;
  rows: ParentLinkCandidate[];
  alreadySent: Set<string>;
  send: (row: ParentLinkCandidate) => Promise<boolean>;
}): Promise<{ sent: string[] }> {
  const due = parentLinksToSend(input.rows, input.today, input.alreadySent);
  const sent: string[] = [];
  for (const row of due) {
    const ok = await input.send(row);
    if (!ok) continue;
    input.alreadySent.add(row.cpId);
    sent.push(row.cpId);
  }
  return { sent };
}
