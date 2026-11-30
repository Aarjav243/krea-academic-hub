// Registration rules R10.1 to R10.6 (prd.md section 10). Pure: no database. VERIFY AGAINST OFFICIAL HANDBOOK: the numbers below are the one place to fix.
import { fmtShortDate } from "./format";
import { isPass } from "./grades";

export const NORMAL_LIMIT = 16;
export const OVERLOAD_LIMIT = 20;
export const MAX_OVERLOADS = 2; // trimesters across the whole degree (ASSUMED)
export const ADD_DROP_DAYS = 14;
const DAY = 86_400_000;

// One course the student has taken or is taking (active enrolments only). letter is null until the final grade is in.
export type Attempt = { courseId: number; letter: string | null };

// R10.4: open inside the admin's window (last day included), then closed until the term starts, then open for 14 days of add/drop.
export function changesOpen(today: Date, term: { startDate: Date }, window: { opensAt: Date; closesAt: Date } | null): { open: boolean; why: string } {
  const t = today.getTime();
  if (window && t >= window.opensAt.getTime() && t <= window.closesAt.getTime()) return { open: true, why: "" };
  const addDropEnds = term.startDate.getTime() + ADD_DROP_DAYS * DAY;
  if (t >= term.startDate.getTime() && t < addDropEnds) return { open: true, why: "" };
  if (window && t < window.opensAt.getTime()) return { open: false, why: `Registration opens on ${fmtShortDate(window.opensAt)}.` };
  if (t >= addDropEnds) return { open: false, why: `Add/drop ended on ${fmtShortDate(new Date(addDropEnds - DAY))}. Only the admin can change registration now.` };
  return { open: false, why: `Registration is closed${window ? ` (it ended on ${fmtShortDate(window.closesAt)})` : ""}. It reopens for add/drop when the term starts on ${fmtShortDate(term.startDate)}; until then only the admin can change it.` };
}

// R10.1: 16 credits is normal; up to 20 is an overload, allowed in at most 2 trimesters. `current` is what the student already holds this term.
export function creditError(i: { current: number; add: number; overloadsElsewhere: number }): string | null {
  const total = i.current + i.add;
  if (total > OVERLOAD_LIMIT) return `This would make ${total} credits. The most you can take in one trimester is ${OVERLOAD_LIMIT}.`;
  if (total > NORMAL_LIMIT && i.overloadsElsewhere >= MAX_OVERLOADS) return `This would make ${total} credits. Going above ${NORMAL_LIMIT} is allowed in only ${MAX_OVERLOADS} trimesters, and you have used them.`;
  return null;
}

// R10.2 (the database check inside a transaction is in registration-data.ts)
export const seatError = (taken: number, limit: number) => (taken >= limit ? `This section is full (${taken} of ${limit} seats taken).` : null);

// R10.3: codes of the prerequisites the student has not passed (D or above).
export const unmetPrereqs = (prereqs: { id: number; code: string }[], attempts: Attempt[]) =>
  prereqs.filter((p) => !attempts.some((a) => a.courseId === p.id && a.letter !== null && isPass(a.letter))).map((p) => p.code);

// R10.6: only an E allows the same course again.
export function retakeError(courseId: number, attempts: Attempt[]): string | null {
  const mine = attempts.filter((a) => a.courseId === courseId);
  if (!mine.length) return null;
  if (mine.some((a) => a.letter !== null && isPass(a.letter))) return "You have already passed this course. It can be taken again only after an E.";
  if (mine.some((a) => a.letter === null)) return "You already take or have registered for this course.";
  return null;
}

export type RegisterInput = {
  today: Date; term: { startDate: Date }; window: { opensAt: Date; closesAt: Date } | null;
  courseId: number; credits: number; current: number; overloadsElsewhere: number;
  attempts: Attempt[]; prereqs: { id: number; code: string }[]; seatsTaken: number; seatLimit: number;
  ignoreWindow?: boolean; // the admin may change registration after add/drop; every other rule still holds
};

// The first problem, or null when registering is allowed (R10.1 to R10.6).
export function registerError(i: RegisterInput): string | null {
  if (!i.ignoreWindow) {
    const w = changesOpen(i.today, i.term, i.window);
    if (!w.open) return w.why;
  }
  const retake = retakeError(i.courseId, i.attempts);
  if (retake) return retake;
  const unmet = unmetPrereqs(i.prereqs, i.attempts);
  if (unmet.length) return `Pass ${unmet.join(", ")} first.`;
  return seatError(i.seatsTaken, i.seatLimit) ?? creditError({ current: i.current, add: i.credits, overloadsElsewhere: i.overloadsElsewhere });
}
