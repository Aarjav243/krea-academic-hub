// Timetable views: pure, no database. Class times are UTC clock times like attendance.ts.
const DAY = 86_400_000;

// One weekly class of one section. term bounds the dates it runs on.
export type Entry = {
  id: number; sectionId: number; code: string; name: string; dayOfWeek: number; startTime: string; endTime: string; room: string; teacher: string;
  term: { start: Date; end: Date };
};

const utcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
export const dowOf = (d: Date) => ((d.getUTCDay() + 6) % 7) + 1; // 1 = Monday ... 7 = Sunday

// Monday to Friday of the week holding `date` (a Sunday belongs to the week before it).
export function weekDays(date: Date): Date[] {
  const monday = utcDay(date) - (dowOf(date) - 1) * DAY;
  return [0, 1, 2, 3, 4].map((i) => new Date(monday + i * DAY));
}

// Classes held on one date, earliest first.
export const classesOn = (entries: Entry[], date: Date) =>
  entries.filter((x) => x.dayOfWeek === dowOf(date) && utcDay(x.term.start) <= utcDay(date) && utcDay(date) <= utcDay(x.term.end)).sort((a, b) => a.startTime.localeCompare(b.startTime));

// Ids of entries that overlap another on the same weekday (back to back is fine). "HH:MM" strings compare correctly as text.
export function clashingIds(entries: Entry[]): Set<number> {
  const out = new Set<number>();
  entries.forEach((a, i) => entries.slice(i + 1).forEach((b) => {
    if (a.dayOfWeek === b.dayOfWeek && a.startTime < b.endTime && b.startTime < a.endTime) out.add(a.id).add(b.id);
  }));
  return out;
}
