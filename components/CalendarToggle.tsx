"use client";

import Link from "next/link";
import type { CalendarMode } from "@/lib/calendar";

const YEAR = 60 * 60 * 24 * 365;

export function CalendarToggle({ month, view }: { month: string; view: CalendarMode }) {
  return (
    <div className="calendar-toggle" role="group" aria-label="Calendar view">
      <ModeLink month={month} view="fulfillment" current={view}>Fulfillment</ModeLink>
      <ModeLink month={month} view="selling" current={view}>Selling</ModeLink>
    </div>
  );
}

function ModeLink({ month, view, current, children }: { month: string; view: CalendarMode; current: CalendarMode; children: string }) {
  return (
    <Link
      href={`/admin/calendar?month=${month}&view=${view}`}
      aria-current={current === view ? "page" : undefined}
      onClick={() => {
        document.cookie = `ssf_calendar_view=${view}; Path=/; Max-Age=${YEAR}; SameSite=Lax`;
      }}
    >
      {children}
    </Link>
  );
}
