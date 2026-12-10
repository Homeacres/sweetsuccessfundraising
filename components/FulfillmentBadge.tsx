import type { FulfillmentClock } from "@/lib/fulfillment-clock";

export function FulfillmentBadge({ clock }: { clock: FulfillmentClock | null }) {
  if (!clock) return null;
  if (clock.kind === "countdown") return <span className="fulfillment-badge">{clock.text}</span>;
  if (clock.kind === "past_goal") return <span className="fulfillment-badge past-goal">Past goal</span>;
  if (clock.kind === "overdue") return <span className="fulfillment-badge overdue">OVERDUE</span>;
  return <span className="fulfillment-badge delivered">{clock.withinGoal ? "✓ " : ""}{clock.text}</span>;
}
