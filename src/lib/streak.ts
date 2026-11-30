// Days in a row with nothing missed: counted from the day of the last missed due date (or the term start) up to today. UTC days.
export function streakDays(missedDue: Date[], termStart: Date, now: Date): number {
  const day = (t: Date) => Math.floor(t.getTime() / 86_400_000);
  const anchor = Math.max(day(termStart), ...missedDue.filter((t) => t <= now).map(day));
  return Math.max(0, day(now) - anchor);
}
