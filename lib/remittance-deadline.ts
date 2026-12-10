const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Payment is due by the campaign close date (`campaigns.end_date`).
 * `platform_config.remittance_deadline` is ignored. An order that is not
 * fully paid by that date stays out of production and the pick list.
 */
export function campaignCloseDate(campaignEnd: string | null | undefined): string | null {
  if (!campaignEnd) return null;
  const day = campaignEnd.trim().slice(0, 10);
  return DATE_ONLY.test(day) ? day : null;
}

/**
 * Card sales count as soon as they are paid. Cash counts only when the
 * remittance cleared on or before the campaign close date (Edmonton calendar date).
 */
export function cashCountsForProduction(input: {
  paymentMethod: string | null;
  paymentStatus: string;
  remittedOn: string | null;
  deadline: string | null;
}): boolean {
  if (input.paymentStatus !== "paid") return false;
  if (input.paymentMethod !== "cash") return true;
  if (!input.remittedOn || !input.deadline) return false;
  return input.remittedOn <= input.deadline;
}
