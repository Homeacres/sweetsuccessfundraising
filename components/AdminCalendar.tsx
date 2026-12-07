import Link from "next/link";
import type { GridBar, MonthView } from "@/lib/calendar";
import { formatUserDate } from "@/lib/dates";

export function AdminCalendar({ view }: { view: MonthView }) {
  return (
    <div className="calendar">
      <ul className="calendar-key">
        <li><span className="calendar-swatch coming" aria-hidden="true" /> Coming</li>
        <li><span className="calendar-swatch live" aria-hidden="true" /> Live</li>
        <li><span className="calendar-swatch packing" aria-hidden="true" /> Packing</li>
        <li><span className="calendar-swatch shipped" aria-hidden="true" /> Shipped</li>
        <li><span className="calendar-swatch complete" aria-hidden="true" /> Complete</li>
        <li><span className="calendar-swatch requested" aria-hidden="true" /> Requested</li>
        <li><span className="calendar-swatch window" aria-hidden="true" /> Open window</li>
      </ul>
      <div className="calendar-toolbar">
        <Link className="btn btn-ghost" href={`/admin/calendar?month=${view.prev}`} aria-label="Previous month">Prev</Link>
        <h2>{view.label}</h2>
        <Link className="btn btn-ghost" href={`/admin/calendar?month=${view.next}`} aria-label="Next month">Next</Link>
      </div>
      <p className="muted">{view.bookedCount} booked · {view.requestedCount} requested this month</p>

      <div className="calendar-agenda">
        {view.agenda.map((week) => (
          <section key={week.start}>
            <h3>{week.label}</h3>
            {week.windows.map((label) => <p key={label} className="calendar-window-label">Open · {label}</p>)}
            {week.markers.map((marker) => (
              <p key={marker.id} className={`calendar-mark ${marker.kind}`}>{marker.kind === "goal" ? "Goal" : "Deliver by"} · {marker.name}</p>
            ))}
            {week.items.length === 0 && week.markers.length === 0 ? <p className="muted">Nothing this week.</p> : null}
            <div className="calendar-items">
              {week.items.map((item) => (
                <Link key={`${item.kind}-${item.id}`} className={`calendar-item calendar-item-${item.stage ?? "requested"}`} href={item.href}>
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                  <span>{when(item.start, item.end)}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="calendar-month" aria-label="Month">
        <div className="calendar-dow">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day}>{day}</span>)}
        </div>
        {view.grid.map((week) => (
          <section key={week.days[0].date} className="calendar-week">
            <div className="calendar-days">
              {week.days.map((day) => (
                <div key={day.date} className={dayClass(day)}>
                  <span>{day.day}</span>
                  {day.markers.map((marker) => (
                    <span key={marker.id} className={`calendar-mark ${marker.kind}`}>{marker.kind === "goal" ? "Goal" : "By"} {marker.name}</span>
                  ))}
                </div>
              ))}
            </div>
            {week.windows.map((label) => <p key={label} className="calendar-window-label">Open · {label}</p>)}
            <div className="calendar-bars">
              {week.bars.map((bar) => (
                <Link key={bar.key} className={`calendar-bar calendar-item-${bar.stage ?? "requested"}`} href={bar.href} style={barStyle(bar)}>
                  {bar.label}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function when(start: string, end: string): string {
  if (start === end) return formatUserDate(start);
  return `${formatUserDate(start)} – ${formatUserDate(end)}`;
}

function dayClass(day: { inMonth: boolean; open: boolean; today: boolean }): string {
  return ["calendar-day", day.inMonth ? "" : "is-outside", day.open ? "is-window" : "", day.today ? "is-today" : ""].filter(Boolean).join(" ");
}

function barStyle(bar: GridBar): { marginLeft: string; width: string } {
  return {
    marginLeft: `${(bar.startCol / 7) * 100}%`,
    width: `${(bar.span / 7) * 100}%`,
  };
}
