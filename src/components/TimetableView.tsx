import Link from "next/link";
import { Badge } from "./Badge";
import type { loadTimetable } from "@/data/timetable";
import { fmtDate, fmtShortDate, isoDay } from "@/lib/format";

type Data = Awaited<ReturnType<typeof loadTimetable>>;
const DAY = 86_400_000;
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// The week as five day columns, or one day as a list, with "N classes" on each day and a card per class: time, course, room, faculty.
export default function TimetableView({ data }: { data: Data }) {
  const { view, anchor, today, days, clashes } = data;
  const step = view === "week" ? 7 : 1;
  const href = (v: string, d: Date) => `/timetable?view=${v}&date=${isoDay(d)}`;
  const first = days[0].date, last = days[days.length - 1].date;
  const title = view === "week" ? `${fmtShortDate(first)} – ${fmtShortDate(last)}` : fmtDate(anchor);
  const pill = "rounded-md border border-line bg-card px-3 py-1.5 text-sm font-medium hover:bg-soft";
  const on = "rounded-md border border-brand bg-brand-soft px-3 py-1.5 text-sm font-semibold text-brand";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Timetable</h1>
        <nav aria-label="View" className="flex gap-2">
          <Link href={href("day", anchor)} className={view === "day" ? on : pill}>Day</Link>
          <Link href={href("week", anchor)} className={view === "week" ? on : pill}>Week</Link>
        </nav>
        <nav aria-label="Dates" className="flex gap-2">
          <Link href={href(view, new Date(anchor.getTime() - step * DAY))} className={pill} aria-label="Previous">‹</Link>
          <Link href={href(view, today)} className={pill}>Today</Link>
          <Link href={href(view, new Date(anchor.getTime() + step * DAY))} className={pill} aria-label="Next">›</Link>
        </nav>
      </div>
      <p className="mb-3 text-sm text-muted">{title}</p>
      <div className={view === "week" ? "grid gap-3 md:grid-cols-5" : "grid gap-3"}>
        {days.map(({ date, classes }) => (
          <section key={isoDay(date)} aria-label={fmtDate(date)} className="rounded-lg border border-line bg-card p-3">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className={`text-sm font-semibold ${isoDay(date) === isoDay(today) ? "text-brand" : ""}`}>{DAY_NAMES[date.getUTCDay()]} {date.getUTCDate()}</h2>
              <span className="text-xs text-muted">{classes.length === 1 ? "1 class" : `${classes.length} classes`}</span>
            </div>
            {classes.length === 0 && <p className="text-sm text-muted">No classes.</p>}
            <ul className="grid gap-2">
              {classes.map((c) => (
                <li key={c.id} className="rounded-md border border-line bg-soft p-2 text-sm">
                  <p className="font-semibold">{c.startTime}–{c.endTime}</p>
                  <Link href={`/courses/${c.sectionId}`} className="text-brand hover:underline">{c.code}</Link>
                  <p>{c.name}</p>
                  <p className="text-muted">{c.room}{c.teacher && ` · ${c.teacher}`}</p>
                  {clashes.has(c.id) && <Badge tone="amber">Clash</Badge>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
