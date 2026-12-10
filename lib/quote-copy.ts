import type { BagEstimate } from "@/lib/estimate";
import { formatTeamCad } from "@/lib/money";

export const OFFER_LINE =
  "Bags are $12 (GST included), and your group keeps $5 on every bag. That's about 42% of every sale.";

export const TEAM_KEEP_ABOUT = OFFER_LINE;

export const SHELF_STABLE_HEADING = "Freeze-dried candy for local groups";

export const SHELF_STABLE_NOTE =
  "Our freeze-dried treats are shelf stable, so nothing needs to be kept cold. There's no rush to hand out orders, so deliver them at practices and meetups that are already on the schedule.";

export type ProspectFields = {
  firstName: string;
  teamName: string;
  goal: string;
  bags: string;
  bagsEach: string;
  startUrl: string;
  unsubscribeUrl: string;
  sport?: string;
};

export function formatQuoteGoal(dollars: number): string {
  return formatTeamCad(Math.round(dollars) * 100);
}

export function prospectFields(input: {
  firstName: string;
  teamName: string;
  summary: BagEstimate;
  startUrl: string;
  unsubscribeUrl: string;
  sport?: string;
}): ProspectFields {
  return {
    firstName: input.firstName,
    teamName: input.teamName,
    goal: formatQuoteGoal(input.summary.goalDollars),
    bags: input.summary.totalBags.toLocaleString("en-CA"),
    bagsEach: input.summary.bagsEach.toLocaleString("en-CA"),
    startUrl: input.startUrl,
    unsubscribeUrl: input.unsubscribeUrl,
    sport: input.sport,
  };
}

export function onPageQuote(fields: Pick<ProspectFields, "goal" | "bags" | "bagsEach">): string[] {
  return [
    `Here's your estimate. To raise ${fields.goal}, your group would sell about ${fields.bags} bags, which is about ${fields.bagsEach} bags per participant.`,
    TEAM_KEEP_ABOUT,
  ];
}
