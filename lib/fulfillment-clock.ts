import { todayInEdmonton } from "@/lib/dates";

export type FulfillmentSettings = { promiseDays: number; goalDays: number };

export const DEFAULT_FULFILLMENT: FulfillmentSettings = { promiseDays: 14, goalDays: 7 };

const PIPELINE = new Set(["closed", "packing", "shipped"]);

export type FulfillmentClock =
  | { kind: "countdown"; text: string }
  | { kind: "past_goal"; text: "Past goal" }
  | { kind: "overdue"; text: "OVERDUE" }
  | { kind: "delivered"; text: string; withinGoal: boolean };

export type FulfillmentStats = {
  deliveredCount: number;
  averageDays: number | null;
  goalPercent: number | null;
  promisePercent: number | null;
  inProgress: number;
  overdue: number;
};

export function readFulfillmentSettings(rows: { key: string; value: unknown }[] | null | undefined): FulfillmentSettings {
  const byKey = new Map((rows ?? []).map((row) => [row.key, row.value]));
  return {
    promiseDays: parseDays(byKey.get("fulfillment_days"), DEFAULT_FULFILLMENT.promiseDays),
    goalDays: parseDays(byKey.get("fulfillment_goal_days"), DEFAULT_FULFILLMENT.goalDays),
  };
}

export function fulfillmentClock(input: {
  status: string;
  end: string | null;
  deliveredAt: string | null;
  today: string;
  settings: FulfillmentSettings;
}): FulfillmentClock | null {
  const status = input.status.trim().toLowerCase();
  const end = dateOnly(input.end);
  if (input.deliveredAt && end) {
    const deliveredOn = edmontonDate(input.deliveredAt);
    if (deliveredOn) {
      const days = wholeDays(end, deliveredOn);
      return {
        kind: "delivered",
        text: deliveredText(days),
        withinGoal: days <= input.settings.goalDays,
      };
    }
  }
  if (!PIPELINE.has(status) || !end) return null;
  const goal = addCalendarDays(end, input.settings.goalDays);
  const promise = addCalendarDays(end, input.settings.promiseDays);
  const goalLeft = wholeDays(input.today, goal);
  const promiseLeft = wholeDays(input.today, promise);
  if (promiseLeft < 0) return { kind: "overdue", text: "OVERDUE" };
  if (goalLeft < 0) return { kind: "past_goal", text: "Past goal" };
  return { kind: "countdown", text: `Goal: ${left(goalLeft)} · Promise: ${left(promiseLeft)}` };
}

export function fulfillmentStats(rows: {
  status: string;
  end: string | null;
  deliveredAt: string | null;
}[], today: string, settings: FulfillmentSettings): FulfillmentStats {
  const deliveredDays: number[] = [];
  let inProgress = 0;
  let overdue = 0;
  for (const row of rows) {
    const status = row.status.trim().toLowerCase();
    const end = dateOnly(row.end);
    const clock = fulfillmentClock({ status, end, deliveredAt: row.deliveredAt, today, settings });
    if (clock?.kind === "delivered" && end && row.deliveredAt) {
      const deliveredOn = edmontonDate(row.deliveredAt);
      if (deliveredOn) deliveredDays.push(wholeDays(end, deliveredOn));
    }
    if (PIPELINE.has(status)) {
      inProgress += 1;
      if (clock?.kind === "overdue") overdue += 1;
    }
  }
  if (!deliveredDays.length) {
    return { deliveredCount: 0, averageDays: null, goalPercent: null, promisePercent: null, inProgress, overdue };
  }
  const average = deliveredDays.reduce((sum, days) => sum + days, 0) / deliveredDays.length;
  return {
    deliveredCount: deliveredDays.length,
    averageDays: Math.round(average * 10) / 10,
    goalPercent: percent(deliveredDays.filter((days) => days <= settings.goalDays).length, deliveredDays.length),
    promisePercent: percent(deliveredDays.filter((days) => days <= settings.promiseDays).length, deliveredDays.length),
    inProgress,
    overdue,
  };
}

export function promiseDate(end: string, settings: FulfillmentSettings): string {
  return addCalendarDays(end, settings.promiseDays);
}

export function goalDate(end: string, settings: FulfillmentSettings): string {
  return addCalendarDays(end, settings.goalDays);
}

function deliveredText(days: number): string {
  if (days < 0) {
    const before = Math.abs(days);
    return `Delivered ${before} day${before === 1 ? "" : "s"} before the close`;
  }
  return `Delivered in ${days} day${days === 1 ? "" : "s"}`;
}

function left(days: number): string {
  if (days === 0) return "due today";
  if (days === 1) return "1 day left";
  return `${days} days left`;
}

function percent(part: number, total: number): number {
  return Math.round((part / total) * 100);
}

function parseDays(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 365) return fallback;
  return parsed;
}

function dateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const day = value.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

export function edmontonDate(iso: string): string | null {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return todayInEdmonton(parsed);
}

export function addCalendarDays(value: string, days: number): string {
  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function wholeDays(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}
