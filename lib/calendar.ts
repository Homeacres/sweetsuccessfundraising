import { campaignDisplay, type StageTone } from "@/lib/campaign-stage";
import { formatUserDate } from "@/lib/dates";
import { addCalendarDays, goalDate, promiseDate, type FulfillmentSettings } from "@/lib/fulfillment-clock";

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_ONLY = /^(\d{4})-(\d{2})$/;

export type CalendarEntry = {
  kind: "booked" | "requested";
  stage: StageTone | null;
  id: string;
  href: string;
  title: string;
  detail: string;
  start: string;
  end: string;
  goalOn: string | null;
  promiseOn: string | null;
  pipeline: boolean;
  closingSoon: boolean;
  overdue: boolean;
};

export type OpenWindow = {
  id: string;
  label: string;
  start: string;
  end: string;
};

export type DayMarker = { id: string; name: string; kind: "goal" | "promise" };

export type AgendaWeek = {
  start: string;
  end: string;
  label: string;
  windows: string[];
  items: CalendarEntry[];
  markers: DayMarker[];
};

export type GridDay = {
  date: string;
  day: number;
  inMonth: boolean;
  open: boolean;
  today: boolean;
  markers: DayMarker[];
};

export type GridBar = {
  key: string;
  href: string;
  kind: "booked" | "requested";
  stage: StageTone | null;
  overdue: boolean;
  label: string;
  startCol: number;
  span: number;
};

export type GridWeek = {
  days: GridDay[];
  windows: string[];
  bars: GridBar[];
};

export type MonthView = {
  month: string;
  label: string;
  prev: string;
  next: string;
  bookedCount: number;
  requestedCount: number;
  agenda: AgendaWeek[];
  grid: GridWeek[];
};

export function dateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const day = value.trim().slice(0, 10);
  return parseDate(day) ? day : null;
}

export function parseDate(value: string): { year: number; month: number; day: number } | null {
  const match = DATE_ONLY.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function currentMonth(today: string): string {
  return today.slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const match = MONTH_ONLY.exec(month);
  if (!match) return month;
  const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + delta, 1));
  return isoMonth(utc.getUTCFullYear(), utc.getUTCMonth() + 1);
}

export function monthBounds(month: string): { start: string; end: string; label: string } | null {
  const match = MONTH_ONLY.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const monthNum = Number(match[2]);
  if (monthNum < 1 || monthNum > 12) return null;
  const last = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const start = isoDate(year, monthNum, 1);
  const end = isoDate(year, monthNum, last);
  const label = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, monthNum - 1, 1)));
  return { start, end, label };
}

export function bookedEntry(
  row: { id: string; name: string; sport: string; status: string; start: string; end: string; shippingMethod?: string | null },
  today: string,
  settings?: FulfillmentSettings,
): CalendarEntry | null {
  const start = dateOnly(row.start);
  const end = dateOnly(row.end);
  if (!start || !end || end < start) return null;
  const display = campaignDisplay({ status: row.status, start, end, today, shippingMethod: row.shippingMethod });
  const status = row.status.trim().toLowerCase();
  const pipeline = status === "closed" || status === "packing" || status === "shipped" || status === "delivered";
  const closingSoon = status === "active" && end >= today && end <= addCalendarDays(today, 14);
  const due = settings ? promiseDate(end, settings) : null;
  return {
    kind: "booked",
    stage: display.tone,
    id: row.id,
    href: `/admin/campaigns/${row.id}`,
    title: row.name,
    detail: `${row.sport} · ${display.label}`,
    start,
    end,
    goalOn: settings ? goalDate(end, settings) : null,
    promiseOn: due,
    pipeline,
    closingSoon,
    overdue: pipeline && status !== "delivered" && due != null && today > due,
  };
}

export function requestedEntry(row: { id: string; organization: string; contact: string; start: string; end: string }): CalendarEntry | null {
  const start = dateOnly(row.start);
  const end = dateOnly(row.end);
  if (!start || !end || end < start) return null;
  const contact = row.contact.trim();
  const organization = row.organization.trim() || "Group";
  return {
    kind: "requested",
    stage: null,
    id: row.id,
    href: "/admin/reviews",
    title: contact ? `${organization} · ${contact}` : organization,
    detail: "Requested",
    start,
    end,
    goalOn: null,
    promiseOn: null,
    pipeline: false,
    closingSoon: false,
    overdue: false,
  };
}

export type CalendarMode = "fulfillment" | "selling";

/** Fulfillment sits on the deliver-by date. Selling keeps the sale dates. */
export function entriesForMode(entries: CalendarEntry[], mode: CalendarMode): CalendarEntry[] {
  if (mode === "selling") {
    return entries
      .filter((entry) => entry.kind === "requested" || (entry.kind === "booked" && (entry.stage === "coming" || entry.stage === "live")))
      .map((entry) => ({ ...entry, goalOn: null, promiseOn: null }));
  }
  return entries.filter((entry) => entry.kind === "booked" && (entry.pipeline || entry.closingSoon)).map((entry) => {
    const on = entry.promiseOn || entry.end;
    const detail = entry.closingSoon && !entry.pipeline ? entry.detail.replace(/ · [^·]+$/, " · Closing soon") : entry.detail;
    return { ...entry, start: on, end: on, promiseOn: null, detail };
  });
}

export function buildMonthView(month: string, today: string, entries: CalendarEntry[], windows: OpenWindow[]): MonthView | null {
  const bounds = monthBounds(month);
  if (!bounds) return null;
  const visible = entries
    .filter((entry) => overlaps(entry.start, entry.end, bounds.start, bounds.end))
    .sort(byEntry);
  const open = windows
    .filter((window) => overlaps(window.start, window.end, bounds.start, bounds.end))
    .sort((a, b) => a.start.localeCompare(b.start) || a.label.localeCompare(b.label));
  return {
    month,
    label: bounds.label,
    prev: shiftMonth(month, -1),
    next: shiftMonth(month, 1),
    bookedCount: visible.filter((entry) => entry.kind === "booked").length,
    requestedCount: visible.filter((entry) => entry.kind === "requested").length,
    agenda: agendaWeeks(bounds.start, bounds.end, visible, open, entries),
    grid: gridWeeks(bounds.start, bounds.end, today, visible, open, entries),
  };
}

function agendaWeeks(start: string, end: string, entries: CalendarEntry[], windows: OpenWindow[], markerEntries: CalendarEntry[]): AgendaWeek[] {
  const weeks: AgendaWeek[] = [];
  let cursor = start;
  while (cursor <= end) {
    const weekEnd = addDays(cursor, 6 - weekdayMondayIndex(cursor));
    const clipped = weekEnd < end ? weekEnd : end;
    weeks.push({
      start: cursor,
      end: clipped,
      label: rangeLabel(cursor, clipped),
      windows: windowLabels(cursor, clipped, windows),
      items: entries.filter((entry) => overlaps(entry.start, entry.end, cursor, clipped)),
      markers: markersBetween(cursor, clipped, markerEntries),
    });
    cursor = addDays(clipped, 1);
  }
  return weeks;
}

function gridWeeks(monthStart: string, monthEnd: string, today: string, entries: CalendarEntry[], windows: OpenWindow[], markerEntries: CalendarEntry[]): GridWeek[] {
  const gridStart = addDays(monthStart, -weekdayMondayIndex(monthStart));
  const gridEnd = addDays(monthEnd, 6 - weekdayMondayIndex(monthEnd));
  const weeks: GridWeek[] = [];
  for (let cursor = gridStart; cursor <= gridEnd; cursor = addDays(cursor, 7)) {
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(cursor, index);
      return {
        date,
        day: Number(date.slice(8, 10)),
        inMonth: date >= monthStart && date <= monthEnd,
        open: windows.some((window) => date >= window.start && date <= window.end),
        today: date === today,
        markers: markersOn(date, markerEntries),
      };
    });
    const weekEnd = days[6].date;
    weeks.push({
      days,
      windows: windowLabels(cursor, weekEnd, windows),
      bars: entries
        .map((entry) => barForWeek(entry, cursor, weekEnd))
        .filter((bar): bar is GridBar => bar != null),
    });
  }
  return weeks;
}

function barForWeek(entry: CalendarEntry, weekStart: string, weekEnd: string): GridBar | null {
  if (!overlaps(entry.start, entry.end, weekStart, weekEnd)) return null;
  const start = entry.start > weekStart ? entry.start : weekStart;
  const end = entry.end < weekEnd ? entry.end : weekEnd;
  const startCol = weekdayMondayIndex(start);
  const span = weekdayMondayIndex(end) - startCol + 1;
  return {
    key: `${entry.kind}-${entry.id}-${weekStart}`,
    href: entry.href,
    kind: entry.kind,
    stage: entry.stage,
    overdue: entry.overdue,
    label: `${entry.title} · ${entry.detail}`,
    startCol,
    span,
  };
}

function markersOn(date: string, entries: CalendarEntry[]): DayMarker[] {
  const markers: DayMarker[] = [];
  for (const entry of entries) {
    if (entry.goalOn === date) markers.push({ id: `${entry.id}-goal`, name: entry.title, kind: "goal" });
    if (entry.promiseOn === date) markers.push({ id: `${entry.id}-promise`, name: entry.title, kind: "promise" });
  }
  return markers;
}

function markersBetween(start: string, end: string, entries: CalendarEntry[]): DayMarker[] {
  const markers: DayMarker[] = [];
  for (const entry of entries) {
    if (entry.goalOn && entry.goalOn >= start && entry.goalOn <= end) markers.push({ id: `${entry.id}-goal`, name: entry.title, kind: "goal" });
    if (entry.promiseOn && entry.promiseOn >= start && entry.promiseOn <= end) markers.push({ id: `${entry.id}-promise`, name: entry.title, kind: "promise" });
  }
  return markers;
}

function windowLabels(start: string, end: string, windows: OpenWindow[]): string[] {
  return windows.filter((window) => overlaps(window.start, window.end, start, end)).map((window) => window.label);
}

function byEntry(a: CalendarEntry, b: CalendarEntry): number {
  return a.start.localeCompare(b.start) || kindOrder(a.kind) - kindOrder(b.kind) || a.title.localeCompare(b.title);
}

function kindOrder(kind: CalendarEntry["kind"]): number {
  return kind === "booked" ? 0 : 1;
}

function overlaps(start: string, end: string, rangeStart: string, rangeEnd: string): boolean {
  return start <= rangeEnd && end >= rangeStart;
}

function rangeLabel(start: string, end: string): string {
  if (start === end) return formatUserDate(start);
  return `${formatUserDate(start)} – ${formatUserDate(end)}`;
}

function weekdayMondayIndex(value: string): number {
  const parsed = parseDate(value);
  if (!parsed) return 0;
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  return (utc.getUTCDay() + 6) % 7;
}

function addDays(value: string, days: number): string {
  const parsed = parseDate(value);
  if (!parsed) return value;
  const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  return isoDate(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
}

function isoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isoMonth(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}
