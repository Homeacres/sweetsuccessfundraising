import type { FulfillmentSettings, FulfillmentStats } from "@/lib/fulfillment-clock";

export function FulfillmentTracker({ stats, settings }: { stats: FulfillmentStats; settings: FulfillmentSettings }) {
  return (
    <section className="panel fulfillment-tracker">
      <h2>Fulfillment</h2>
      {stats.deliveredCount === 0 ? (
        <p>No deliveries yet</p>
      ) : (
        <div className="fulfillment-stats">
          <p><strong>{formatAverage(stats.averageDays)}</strong><span>Average days, close to delivered</span></p>
          <p><strong>{stats.goalPercent}%</strong><span>Within the {settings.goalDays}-day goal</span></p>
          <p><strong>{stats.promisePercent}%</strong><span>Within the {settings.promiseDays}-day promise</span></p>
        </div>
      )}
      <p className="fulfillment-counts">{stats.inProgress} in progress · {stats.overdue} overdue</p>
    </section>
  );
}

function formatAverage(days: number | null): string {
  if (days == null) return "—";
  return Number.isInteger(days) ? String(days) : days.toFixed(1);
}
