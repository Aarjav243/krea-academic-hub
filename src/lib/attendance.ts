// Attendance rules A7.1 to A7.6 (prd.md section 7). Pure functions: no database, no clock.
// ponytail: class times are treated as UTC clock times, no time zones. Add one if the demo ever needs it.

export type Slot = { id: number; dayOfWeek: number; startTime: string; endTime: string; room: string }; // dayOfWeek 1 = Monday ... 7 = Sunday
export type Session = { slotId: number; date: Date; startsAt: Date; endsAt: Date; room: string };
export type MarkedStatus = "PRESENT" | "ABSENT";
export type Status = MarkedStatus | "LEAVE";

const DAY = 86_400_000;
const utcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h * 60 + m) * 60_000;
};

// A7.1: one session per slot per matching date, from term start to today (today included), never past term end.
export function generateSessions(slots: Slot[], term: { start: Date; end: Date }, today: Date): Session[] {
  const last = Math.min(utcDay(term.end), utcDay(today));
  const sessions: Session[] = [];
  for (let day = utcDay(term.start); day <= last; day += DAY) {
    const dow = ((new Date(day).getUTCDay() + 6) % 7) + 1;
    slots
      .filter((s) => s.dayOfWeek === dow)
      .sort((a, b) => clock(a.startTime) - clock(b.startTime))
      .forEach((s) =>
        sessions.push({ slotId: s.id, date: new Date(day), startsAt: new Date(day + clock(s.startTime)), endsAt: new Date(day + clock(s.endTime)), room: s.room }),
      );
  }
  return sessions;
}

// A7.2: the latest manual entry wins; else a punch from 15 min before the start to the end means Present; else Absent.
export function resolveStatus(
  session: { startsAt: Date; endsAt: Date },
  entries: { status: MarkedStatus; createdAt: Date }[],
  punches: { punchedAt: Date }[],
): { status: MarkedStatus; source: "MANUAL" | "BIOMETRIC" | "NONE" } {
  const latest = entries.reduce<(typeof entries)[number] | null>((best, e) => (!best || e.createdAt >= best.createdAt ? e : best), null);
  if (latest) return { status: latest.status, source: "MANUAL" };
  const from = session.startsAt.getTime() - 15 * 60_000;
  if (punches.some((p) => p.punchedAt.getTime() >= from && p.punchedAt <= session.endsAt)) return { status: "PRESENT", source: "BIOMETRIC" };
  return { status: "ABSENT", source: "NONE" };
}

export type Approval = { kind: "ADMIN" | "PROFESSOR"; sectionId: number | null; decision: "APPROVED" | "REJECTED" };

// A7.3: Approved needs admin and the professor of every affected course. Any rejection means Rejected.
export function leaveStatus(approvals: Approval[], affectedSectionIds: number[]): "PENDING" | "APPROVED" | "REJECTED" {
  if (approvals.some((a) => a.decision === "REJECTED")) return "REJECTED";
  const approved = (kind: Approval["kind"], sectionId: number | null) => approvals.some((a) => a.kind === kind && a.sectionId === sectionId);
  return approved("ADMIN", null) && affectedSectionIds.every((id) => approved("PROFESSOR", id)) ? "APPROVED" : "PENDING";
}

// A7.3: pass only leaves that are Approved. Absent inside the range becomes Leave; Present stays Present.
export function withLeave(status: MarkedStatus, date: Date, approvedLeaves: { fromDate: Date; toDate: Date }[]): Status {
  const day = utcDay(date);
  return status === "ABSENT" && approvedLeaves.some((l) => utcDay(l.fromDate) <= day && day <= utcDay(l.toDate)) ? "LEAVE" : status;
}

export type Stats = { present: number; absent: number; leave: number; held: number; pct: number | null; eligible: boolean };

// A7.4 and A7.5. pct is rounded to 1 decimal; the 75 check uses that same number, so what the student sees is what counts.
export function attendanceStats(statuses: Status[]): Stats {
  const count = (s: Status) => statuses.filter((x) => x === s).length;
  const present = count("PRESENT"), absent = count("ABSENT"), leave = count("LEAVE");
  const held = statuses.length;
  const pct = held === 0 ? null : Math.round(((present + leave) * 1000) / held) / 10;
  return { present, absent, leave, held, pct, eligible: pct === null || pct >= 75 };
}

export type MarksRule =
  | { kind: "NONE" }
  | { kind: "ALL_OR_NOTHING"; marks: number; thresholdPct: number }
  | { kind: "PER_CLASS"; perClass: number; cap: number };

// A7.6: Leave counts as present.
export function attendanceMarks(rule: MarksRule, s: Stats): number {
  if (rule.kind === "ALL_OR_NOTHING") return s.pct !== null && s.pct >= rule.thresholdPct ? rule.marks : 0;
  if (rule.kind === "PER_CLASS") return Math.round(Math.min(rule.perClass * (s.present + s.leave), rule.cap) * 100) / 100;
  return 0;
}
