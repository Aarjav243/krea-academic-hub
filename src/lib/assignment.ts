// Assignment rules. Pure: no database. `now` is always the demo clock, never the real date.

export type Dates = { dueAt: Date | null; availableFrom: Date | null; availableUntil: Date | null };
export type Override = Dates & { userId: number | null; groupId: number | null };

// The dates one student gets. Their own override wins, then an override for one of their groups, then the assignment's own dates.
export function datesFor(base: Dates, overrides: Override[], userId: number, groupIds: number[]): Dates {
  const pick = overrides.find((o) => o.userId === userId) ?? overrides.find((o) => o.groupId != null && groupIds.includes(o.groupId));
  return pick ? { dueAt: pick.dueAt, availableFrom: pick.availableFrom, availableUntil: pick.availableUntil } : base;
}

export type State = "locked" | "due" | "missing" | "submitted" | "graded" | "excused";

export function studentStatus(x: { dates: Dates; now: Date; submittedAt: Date | null; graded: boolean; excused: boolean }): { state: State; late: boolean } {
  const { dates, now, submittedAt } = x;
  const late = submittedAt != null && dates.dueAt != null && submittedAt > dates.dueAt;
  if (x.excused) return { state: "excused", late: false };
  if (x.graded) return { state: "graded", late };
  if (submittedAt) return { state: "submitted", late };
  if (dates.availableFrom && now < dates.availableFrom) return { state: "locked", late: false };
  if (dates.dueAt && now > dates.dueAt) return { state: "missing", late: false };
  return { state: "due", late: false };
}

// Why a student cannot submit right now, or null when they can. A late hand-in is allowed until the assignment closes.
export function submitBlock(x: { dates: Dates; now: Date; attemptsUsed: number; allowedAttempts: number | null }): string | null {
  if (x.dates.availableFrom && x.now < x.dates.availableFrom) return "This assignment is not open yet.";
  if (x.dates.availableUntil && x.now > x.dates.availableUntil) return "This assignment is closed.";
  if (x.allowedAttempts != null && x.attemptsUsed >= x.allowedAttempts) return "You have used all the attempts for this assignment.";
  return null;
}

// The demo date plus the real time of day, so a hand-in made "today" has a time that is before or after a 23:59 deadline like a real one would.
export const demoNow = (today: Date, real = new Date()) => new Date(today.getTime() + (real.getTime() % 86_400_000));
