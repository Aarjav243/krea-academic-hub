// Rules for the BigBlueButton demo (tasks.md 5.6). Pure: no database.
export function validateLive(x: { title: string; startsAt: Date | null; minutes: number }): string | null {
  const title = x.title.trim();
  if (!title) return "Give the class a title.";
  if (title.length > 120) return "A title can be 120 letters at most.";
  if (!x.startsAt || Number.isNaN(x.startsAt.getTime())) return "Pick a start date and time.";
  if (!Number.isInteger(x.minutes) || x.minutes < 15 || x.minutes > 240) return "A class lasts 15 to 240 minutes.";
  return null;
}

export function classState(startsAt: Date, minutes: number, now: Date): "upcoming" | "live" | "over" {
  if (now < startsAt) return "upcoming";
  return now < new Date(startsAt.getTime() + minutes * 60_000) ? "live" : "over";
}
