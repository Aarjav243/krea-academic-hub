// Reads attendance from the database and works out each student's status, percentage and leave, using the rules in attendance.ts.
// No permission checks here: the loaders in src/data and the actions in src/actions call authorize() first, then call this.
import { attendanceStats, leaveStatus, resolveStatus, withLeave, type MarkedStatus, type Stats, type Status } from "./attendance";
import { db } from "./db";

const DAY = 86_400_000;
const day = (d: Date) => Math.floor(d.getTime() / DAY);

export type Cell = {
  sessionId: number;
  date: Date;
  startsAt: Date;
  endsAt: Date;
  room: string;
  status: Status; // with approved leave applied
  rawStatus: MarkedStatus; // manual or biometric, before leave
  source: "MANUAL" | "BIOMETRIC" | "NONE";
  device: string | null;
  punchedAt: Date | null;
  manual: { byId: number; reason: string | null; at: Date } | null;
  runningPct: number | null; // % after this session
};
export type LeaveState = {
  id: number;
  studentId: number;
  fromDate: Date;
  toDate: Date;
  reason: string;
  createdAt: Date;
  status: "PENDING" | "APPROVED" | "REJECTED";
  affectedSectionIds: number[]; // courses where the student was absent inside the dates
  approvals: { kind: "ADMIN" | "PROFESSOR"; sectionId: number | null; approverId: number; decision: "APPROVED" | "REJECTED"; createdAt: Date }[];
};
export type StudentAttendance = { cells: Cell[]; stats: Stats };
export type SectionAttendance = { sessions: { id: number; date: Date; startsAt: Date; endsAt: Date; room: string }[]; byStudent: Map<number, StudentAttendance> };

type Raw = Map<number, Map<number, Omit<Cell, "status" | "runningPct">[]>>; // sectionId -> studentId -> cells

// Status per student per session, before leave. `studentIds` limits who is loaded (default: everyone enrolled).
async function loadRaw(sectionIds: number[], today: Date, studentIds?: number[]) {
  const sessions = await db.classSession.findMany({ where: { sectionId: { in: sectionIds }, date: { lte: today } }, orderBy: [{ date: "asc" }, { startsAt: "asc" }] });
  const enrols = await db.enrollment.findMany({ where: { sectionId: { in: sectionIds }, role: "STUDENT", status: "ACTIVE", ...(studentIds ? { userId: { in: studentIds } } : {}) }, select: { userId: true, sectionId: true } });
  const students = [...new Set(enrols.map((e) => e.userId))];
  const bySection = new Map<number, typeof sessions>();
  for (const s of sessions) (bySection.get(s.sectionId) ?? bySection.set(s.sectionId, []).get(s.sectionId)!).push(s);

  // SQLite allows only 999 ? in one query, so long id lists go in chunks.
  const entries: Awaited<ReturnType<typeof db.attendanceEntry.findMany>> = [];
  for (let i = 0; i < sessions.length; i += 500) {
    entries.push(...(await db.attendanceEntry.findMany({ where: { sessionId: { in: sessions.slice(i, i + 500).map((s) => s.id) }, ...(studentIds ? { studentId: { in: studentIds } } : {}) } })));
  }
  entries.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id);
  const entryBy = new Map<string, typeof entries>();
  for (const e of entries) (entryBy.get(`${e.sessionId}:${e.studentId}`) ?? entryBy.set(`${e.sessionId}:${e.studentId}`, []).get(`${e.sessionId}:${e.studentId}`)!).push(e);

  const punchBy = new Map<number, { punchedAt: Date; device: string }[]>();
  if (sessions.length && students.length) {
    const from = new Date(Math.min(...sessions.map((s) => s.startsAt.getTime())) - 15 * 60_000);
    const to = new Date(Math.max(...sessions.map((s) => s.endsAt.getTime())));
    for (let i = 0; i < students.length; i += 900) {
      // No SQL sort and only the columns we use: this query is most of the cost of the school-wide reports. Sorted per student below.
      for (const p of await db.biometricPunch.findMany({ where: { studentId: { in: students.slice(i, i + 900) }, punchedAt: { gte: from, lte: to } }, select: { studentId: true, punchedAt: true, device: true } })) {
        (punchBy.get(p.studentId) ?? punchBy.set(p.studentId, []).get(p.studentId)!).push(p);
      }
    }
    for (const list of punchBy.values()) list.sort((x, y) => x.punchedAt.getTime() - y.punchedAt.getTime());
  }

  const raw: Raw = new Map();
  for (const { userId, sectionId } of enrols) {
    const punches = punchBy.get(userId) ?? [];
    const cells = (bySection.get(sectionId) ?? []).map((s) => {
      const es = entryBy.get(`${s.id}:${userId}`) ?? [];
      const r = resolveStatus(s, es, punches);
      const from = s.startsAt.getTime() - 15 * 60_000;
      const punch = r.source === "BIOMETRIC" ? punches.find((p) => p.punchedAt.getTime() >= from && p.punchedAt <= s.endsAt) : undefined;
      const last = r.source === "MANUAL" ? es[es.length - 1] : undefined;
      return {
        sessionId: s.id, date: s.date, startsAt: s.startsAt, endsAt: s.endsAt, room: s.room,
        rawStatus: r.status, source: r.source, device: punch?.device ?? null, punchedAt: punch?.punchedAt ?? null,
        manual: last ? { byId: last.markedById, reason: last.reason, at: last.createdAt } : null,
      };
    });
    (raw.get(sectionId) ?? raw.set(sectionId, new Map()).get(sectionId)!).set(userId, cells);
  }
  return { raw, sessions: bySection, students };
}

const findLeaves = (studentIds: number[], lo: Date, hi: Date) =>
  db.leaveRequest.findMany({ where: { studentId: { in: studentIds }, fromDate: { lte: hi }, toDate: { gte: lo } }, include: { approvals: true } });

// Everything the attendance screens need for these courses as of `today`, leave included.
export async function loadAttendance(sectionIds: number[], today: Date, studentIds?: number[]) {
  const { raw, sessions, students } = await loadRaw(sectionIds, today, studentIds);

  // Leave requests of these students that touch a held session.
  const allDays = [...sessions.values()].flat().map((s) => day(s.date));
  const leaveRows: Awaited<ReturnType<typeof findLeaves>> = [];
  if (allDays.length) {
    const lo = new Date(Math.min(...allDays) * DAY), hi = new Date(Math.max(...allDays) * DAY);
    for (let i = 0; i < students.length; i += 400) leaveRows.push(...(await findLeaves(students.slice(i, i + 400), lo, hi)));
    leaveRows.sort((a, b) => a.id - b.id);
  }

  // A leave affects every course where the student was absent inside its dates, also courses we did not load above.
  const lookup = new Map(raw);
  const leaveStudents = [...new Set(leaveRows.map((l) => l.studentId))];
  if (leaveStudents.length) {
    const lo = new Date(Math.min(...leaveRows.map((l) => l.fromDate.getTime())));
    const hi = new Date(Math.max(...leaveRows.map((l) => l.toDate.getTime())));
    const others = await db.enrollment.findMany({
      where: { userId: { in: leaveStudents }, role: "STUDENT", status: "ACTIVE", sectionId: { notIn: sectionIds }, section: { term: { startDate: { lte: hi }, endDate: { gte: lo } } } },
      select: { sectionId: true },
    });
    const extra = [...new Set(others.map((o) => o.sectionId))];
    if (extra.length) for (const [k, v] of (await loadRaw(extra, today, leaveStudents)).raw) lookup.set(k, v);
  }
  const leaves: LeaveState[] = leaveRows.map((l) => {
    const affected = [...lookup]
      .filter(([, byStudent]) => byStudent.get(l.studentId)?.some((c) => c.rawStatus === "ABSENT" && day(c.date) >= day(l.fromDate) && day(c.date) <= day(l.toDate)))
      .map(([sectionId]) => sectionId)
      .sort((a, b) => a - b);
    return {
      id: l.id, studentId: l.studentId, fromDate: l.fromDate, toDate: l.toDate, reason: l.reason, createdAt: l.createdAt, affectedSectionIds: affected,
      status: leaveStatus(l.approvals, affected),
      approvals: l.approvals.map((a) => ({ kind: a.kind, sectionId: a.sectionId, approverId: a.approverId, decision: a.decision, createdAt: a.createdAt })),
    };
  });
  const approved = new Map<number, LeaveState[]>();
  for (const l of leaves) if (l.status === "APPROVED") (approved.get(l.studentId) ?? approved.set(l.studentId, []).get(l.studentId)!).push(l);

  const sections = new Map<number, SectionAttendance>();
  for (const sectionId of sectionIds) {
    const byStudent = new Map<number, StudentAttendance>();
    for (const [studentId, cells] of raw.get(sectionId) ?? []) {
      let good = 0;
      const full: Cell[] = cells.map((c, i) => {
        const status = withLeave(c.rawStatus, c.date, approved.get(studentId) ?? []);
        if (status !== "ABSENT") good++;
        return { ...c, status, runningPct: Math.round((good * 1000) / (i + 1)) / 10 };
      });
      byStudent.set(studentId, { cells: full, stats: attendanceStats(full.map((c) => c.status)) });
    }
    sections.set(sectionId, { sessions: (sessions.get(sectionId) ?? []).map((s) => ({ id: s.id, date: s.date, startsAt: s.startsAt, endsAt: s.endsAt, room: s.room })), byStudent });
  }
  return { sections, leaves };
}

const label = (s: Status) => (s === "PRESENT" ? "Present" : s === "LEAVE" ? "Leave" : "Absent");

// A7.7: adds a manual entry and its change log row together. Nothing is edited or deleted.
export async function recordAttendance(input: { sessionId: number; studentId: number; status: MarkedStatus; reason: string; actorId: number; today: Date }) {
  const session = await db.classSession.findUniqueOrThrow({ where: { id: input.sessionId } });
  if (session.date > input.today) throw new Error("That class has not held yet.");
  const enrolled = await db.enrollment.findFirst({ where: { userId: input.studentId, sectionId: session.sectionId, role: "STUDENT", status: "ACTIVE" } });
  if (!enrolled) throw new Error("That student is not in this course.");
  const now = (await loadAttendance([session.sectionId], input.today, [input.studentId])).sections.get(session.sectionId)!.byStudent.get(input.studentId)!.cells.find((c) => c.sessionId === session.id)!;
  if (now.rawStatus === input.status) throw new Error(`Already marked ${label(input.status)}.`);
  const reason = input.reason.trim() || null;
  await db.$transaction([
    db.attendanceEntry.create({ data: { sessionId: session.id, studentId: input.studentId, status: input.status, markedById: input.actorId, reason } }),
    db.changeLog.create({ data: { actorId: input.actorId, recordType: "attendance", targetUserId: input.studentId, sectionId: session.sectionId, oldValue: label(now.status), newValue: label(input.status), reason } }),
  ]);
  return { sectionId: session.sectionId };
}
