// Calendar rules (tasks.md 3.15). Pure: dates are UTC, like everywhere on the site.
export type CalView = "month" | "week" | "agenda";
export type CalItem = {
  key: string; // "class-12", "assignment-4", "event-7": unique on one page
  kind: "class" | "assignment" | "event";
  sectionId: number | null; // null = a personal event
  title: string;
  startsAt: Date | null; // null = undated (assignments with no due date)
  endsAt: Date | null;
  location?: string | null;
  details?: string;
  link?: string;
  editable?: boolean; // the viewer may change or delete this event
};

const DAY = 86_400_000;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const startOfDay = (d: Date) => utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const startOfWeek = (d: Date) => new Date(startOfDay(d).getTime() - d.getUTCDay() * DAY); // Sunday first, as in Canvas

export const AGENDA_DAYS = 30;

// The dates a view shows: start inclusive, end exclusive.
export function viewRange(view: CalView, anchor: Date): { start: Date; end: Date } {
  if (view === "week") {
    const start = startOfWeek(anchor);
    return { start, end: new Date(start.getTime() + 7 * DAY) };
  }
  if (view === "agenda") {
    const start = startOfDay(anchor);
    return { start, end: new Date(start.getTime() + AGENDA_DAYS * DAY) };
  }
  const first = utc(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1);
  const last = utc(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0);
  const start = startOfWeek(first);
  return { start, end: new Date(startOfWeek(last).getTime() + 7 * DAY) };
}

// Next (+1) or previous (-1) page. A month keeps the day number when the new month has it, else its last day.
export function shiftAnchor(view: CalView, anchor: Date, dir: 1 | -1): Date {
  if (view === "week") return new Date(startOfDay(anchor).getTime() + dir * 7 * DAY);
  if (view === "agenda") return new Date(startOfDay(anchor).getTime() + dir * AGENDA_DAYS * DAY);
  const y = anchor.getUTCFullYear(), m = anchor.getUTCMonth() + dir;
  const daysThere = utc(y, m + 1, 0).getUTCDate();
  return utc(y, m, Math.min(anchor.getUTCDate(), daysThere));
}

export const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export type Placed = { item: CalItem; top: number; height: number; col: number; cols: number }; // minutes from midnight; col of cols = side-by-side place

// Places one day's dated items on an hourly grid. No end time (a due date, say) = 30 minutes. Items that overlap in time share the width.
export function layoutDay(items: CalItem[]): Placed[] {
  const mins = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();
  const rows = items.filter((i) => i.startsAt).map((item) => {
    const top = mins(item.startsAt!);
    const end = item.endsAt && dayKey(item.endsAt) === dayKey(item.startsAt!) ? mins(item.endsAt) : top;
    return { item, top, height: Math.max(30, end - top), col: 0, cols: 1 };
  }).sort((a, b) => a.top - b.top || b.height - a.height);
  let cluster: typeof rows = [], clusterEnd = 0, colEnds: number[] = [];
  const close = () => { for (const r of cluster) r.cols = colEnds.length; cluster = []; colEnds = []; };
  for (const r of rows) {
    if (cluster.length && r.top >= clusterEnd) close();
    let col = colEnds.findIndex((e) => e <= r.top);
    if (col < 0) col = colEnds.length;
    colEnds[col] = r.top + r.height;
    r.col = col;
    clusterEnd = cluster.length ? Math.max(clusterEnd, colEnds[col]) : colEnds[col];
    cluster.push(r);
  }
  close();
  return rows;
}

// null when fine, else the message to show.
export function validateEvent(e: { title: string; startsAt: Date; endsAt: Date | null }): string | null {
  if (!e.title.trim()) return "Give the event a title.";
  if (Number.isNaN(e.startsAt.getTime())) return "Choose a start date.";
  if (e.endsAt && e.endsAt.getTime() <= e.startsAt.getTime()) return "The end must be after the start.";
  return null;
}

// Course colours for the CALENDARS list: the same course always gets the same colour (by its place in the person's list).
export const CAL_COLOURS = ["#2B5A9A", "#B8312F", "#2E7D32", "#8A5A00", "#6A3FA0", "#007A87", "#C2185B", "#5D6B7A"];

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

// An .ics file for the calendar feed link. Undated items are left out (an .ics event needs a date).
export function toIcs(items: CalItem[], now: Date): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Krea Academic Hub (demo)//EN", "CALSCALE:GREGORIAN"];
  for (const i of items) {
    if (!i.startsAt) continue;
    lines.push("BEGIN:VEVENT", `UID:${i.key}@demo.krea-hub.test`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(i.startsAt)}`);
    if (i.endsAt) lines.push(`DTEND:${stamp(i.endsAt)}`);
    lines.push(`SUMMARY:${esc(i.title)}`);
    if (i.location) lines.push(`LOCATION:${esc(i.location)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
