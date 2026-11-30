import { beforeAll, expect, test } from "vitest";
import { attendanceStats, leaveStatus, resolveStatus, withLeave, type Status } from "@/lib/attendance";
import { GRADE_POINTS } from "@/lib/grades";
import { buildDetail, type Detail } from "./detail";
import { buildPlan, DEMO_TODAY, MEERA_ROLL, type Plan } from "./plan";

// Everything here runs in memory (no database), so it takes seconds, not minutes.
let plan: Plan;
let d: Detail;
beforeAll(() => {
  plan = buildPlan();
  d = buildDetail(plan);
}, 300_000);

const sd = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};
const group = <T, K>(xs: T[], key: (x: T) => K) => {
  const m = new Map<K, T[]>();
  for (const x of xs) (m.get(key(x)) ?? m.set(key(x), []).get(key(x))!).push(x);
  return m;
};

// Attendance for one term, worked out with the real rules (A7.2 to A7.4).
function termStats(termId: number) {
  const secs = plan.sections.filter((s) => s.termId === termId);
  const sessions = group(d.sessions, (s) => s.sectionId);
  const entries = group(d.attendanceEntries, (e) => `${e.sessionId}:${e.studentId}`);
  const punches = group(d.punches, (p) => p.studentId);
  const status = new Map<number, string>(d.leaves.map((l) => {
    const mine = secs.filter((s) => s.studentIds.includes(l.studentId) && (sessions.get(s.id) ?? []).some((x) => x.date >= l.fromDate && x.date <= l.toDate)).map((s) => s.id);
    return [l.id, leaveStatus(d.leaveApprovals.filter((a) => a.leaveId === l.id), mine)];
  }));
  const approved = group(d.leaves.filter((l) => status.get(l.id) === "APPROVED"), (l) => l.studentId);
  const out = new Map<string, { sectionId: number; studentId: number; stats: ReturnType<typeof attendanceStats>; statuses: Status[] }>();
  for (const s of secs) {
    for (const studentId of s.studentIds) {
      const mine = punches.get(studentId) ?? [];
      const statuses = (sessions.get(s.id) ?? []).map((x) => {
        const r = resolveStatus(x, entries.get(`${x.id}:${studentId}`) ?? [], mine);
        return withLeave(r.status, x.date, approved.get(studentId) ?? []);
      });
      out.set(`${studentId}:${s.id}`, { sectionId: s.id, studentId, stats: attendanceStats(statuses), statuses });
    }
  }
  return out;
}

test("the same plan gives the same detail every time", () => {
  const again = buildDetail(plan);
  expect(again.punches.length).toBe(d.punches.length);
  expect(again.attendanceEntries).toEqual(d.attendanceEntries);
  expect(again.assignments.slice(0, 300)).toEqual(d.assignments.slice(0, 300));
  expect(again.finalGrades.slice(0, 300)).toEqual(d.finalGrades.slice(0, 300));
});

test("sessions: none for the next term, none after today, each on its slot's weekday", () => {
  const term = new Map(plan.sections.map((s) => [s.id, s.termId]));
  expect(d.sessions.some((s) => term.get(s.sectionId) === plan.nextTermId)).toBe(false);
  expect(d.sessions.every((s) => s.date <= DEMO_TODAY)).toBe(true);
  const slotDay = new Map(plan.slots.map((s) => [s.id, s.dayOfWeek]));
  const wrong = d.sessions.filter((s) => ((s.date.getUTCDay() + 6) % 7) + 1 !== slotDay.get(s.slotId));
  expect(wrong).toEqual([]);
});

test("current-term attendance is wide, not uniform, and about 5% of students fall below 75 somewhere", () => {
  const all = [...termStats(plan.currentTermId).values()];
  const perStudent = [...group(all, (x) => x.studentId).values()].map((rows) => {
    const held = rows.reduce((n, r) => n + r.stats.held, 0);
    return { pct: (rows.reduce((n, r) => n + r.stats.present + r.stats.leave, 0) / held) * 100, low: rows.some((r) => r.stats.pct !== null && r.stats.pct < 75) };
  });
  const pcts = perStudent.map((s) => s.pct);
  expect(sd(pcts)).toBeGreaterThan(6);
  expect(Math.min(...pcts)).toBeLessThan(75);
  expect(Math.max(...pcts)).toBeGreaterThan(97);
  const mean = pcts.reduce((a, b) => a + b, 0) / pcts.length;
  expect(mean).toBeGreaterThan(80);
  expect(mean).toBeLessThan(92);
  const lowShare = perStudent.filter((s) => s.low).length / perStudent.length;
  expect(lowShare).toBeGreaterThan(0.03);
  expect(lowShare).toBeLessThan(0.08);
});

test("manual fixes carry a reason, are logged, and only staff of that section made them", () => {
  expect(d.attendanceEntries.length).toBeGreaterThan(1000);
  expect(d.attendanceEntries.every((e) => (e.reason ?? "").length > 0)).toBe(true);
  expect(d.changeLog.filter((c) => c.recordType === "attendance")).toHaveLength(d.attendanceEntries.length);
  const staff = new Map(plan.sections.map((s) => [s.id, new Set([s.teacherId, s.taId])]));
  const sectionOf = new Map(d.sessions.map((s) => [s.id, s.sectionId]));
  expect(d.attendanceEntries.filter((e) => !staff.get(sectionOf.get(e.sessionId)!)!.has(e.markedById))).toEqual([]);
});

test("leave requests: every state exists now, past terms are decided, statuses follow rule A7.3", () => {
  const cur = plan.sections.filter((s) => s.termId === plan.currentTermId);
  const curStudents = new Set(cur.flatMap((s) => s.studentIds));
  const sessions = group(d.sessions, (s) => s.sectionId);
  const statusOf = (l: Detail["leaves"][number]) => {
    const mine = plan.sections.filter((s) => s.studentIds.includes(l.studentId) && (sessions.get(s.id) ?? []).some((x) => x.date >= l.fromDate && x.date <= l.toDate)).map((s) => s.id);
    return leaveStatus(d.leaveApprovals.filter((a) => a.leaveId === l.id), mine);
  };
  const now = d.leaves.filter((l) => curStudents.has(l.studentId) && l.toDate > plan.terms.find((t) => t.id === plan.currentTermId)!.startDate);
  expect(new Set(now.map(statusOf))).toEqual(new Set(["PENDING", "APPROVED", "REJECTED"]));
  const past = d.leaves.filter((l) => l.toDate < plan.terms.find((t) => t.id === plan.currentTermId)!.startDate);
  expect(past.length).toBeGreaterThan(50);
  expect(past.filter((l) => statusOf(l) === "PENDING")).toEqual([]);
  expect(d.leaves.every((l) => l.fromDate <= l.toDate && l.toDate <= DEMO_TODAY)).toBe(true);
});

test("final grades: past terms full, current term none, and the spread is wide", () => {
  const termOf = new Map(plan.sections.map((s) => [s.id, s.termId]));
  const studentEnr = plan.enrollments.map((e, i) => ({ ...e, id: i + 1 })).filter((e) => e.role === "STUDENT");
  const past = studentEnr.filter((e) => termOf.get(e.sectionId)! < plan.currentTermId);
  expect(new Set(d.finalGrades.map((g) => g.enrollmentId))).toEqual(new Set(past.map((e) => e.id)));
  expect(d.finalGrades).toHaveLength(past.length);
  const letters = d.finalGrades.map((g) => g.letter);
  expect(letters.every((l) => l in GRADE_POINTS)).toBe(true);
  expect(new Set(letters).size).toBeGreaterThanOrEqual(10);
  const pts = letters.map((l) => GRADE_POINTS[l]);
  expect(sd(pts)).toBeGreaterThan(1);
  const eShare = letters.filter((l) => l === "E").length / letters.length;
  expect(eShare).toBeGreaterThan(0.005);
  expect(eShare).toBeLessThan(0.05);
  expect(new Set(d.finalGrades.map((g) => g.trajectory)).size).toBe(5);
  expect(d.changeLog.filter((c) => c.recordType === "final_grade")).toHaveLength(d.finalGrades.length);
});

test("courses differ in difficulty", () => {
  const secCourse = new Map(plan.sections.map((s) => [s.id, s.courseId]));
  const enr = new Map(plan.enrollments.map((e, i) => [i + 1, e]));
  const byCourse = group(d.finalGrades, (g) => secCourse.get(enr.get(g.enrollmentId)!.sectionId)!);
  const means = [...byCourse.values()].filter((g) => g.length >= 30).map((g) => g.reduce((n, x) => n + GRADE_POINTS[x.letter], 0) / g.length);
  expect(Math.max(...means) - Math.min(...means)).toBeGreaterThan(0.7);
});

test("each retake pair: the first attempt is an E, the later one is not (or is still running)", () => {
  expect(plan.retakes).toHaveLength(30);
  const enrId = new Map(plan.enrollments.map((e, i) => [`${e.userId}:${e.sectionId}`, i + 1]));
  const sec = (courseId: number, termId: number, userId: number) => plan.sections.find((s) => s.courseId === courseId && s.termId === termId && s.studentIds.includes(userId))!;
  const grade = new Map(d.finalGrades.map((g) => [g.enrollmentId, g.letter]));
  for (const r of plan.retakes) {
    expect(grade.get(enrId.get(`${r.userId}:${sec(r.courseId, r.fromTermId, r.userId).id}`)!)).toBe("E");
    const later = grade.get(enrId.get(`${r.userId}:${sec(r.courseId, r.toTermId, r.userId).id}`)!);
    if (r.toTermId === plan.currentTermId) expect(later).toBeUndefined();
    else expect(later).not.toBe("E");
  }
});

test("assignments: every running section has some, scores fit, nothing is dated after today", () => {
  const points = new Map(d.assignments.map((a) => [a.id, a.points]));
  const perSection = group(d.assignments, (a) => a.sectionId);
  for (const s of plan.sections.filter((x) => x.termId !== plan.nextTermId)) expect(perSection.get(s.id)?.length ?? 0).toBeGreaterThanOrEqual(2);
  expect(plan.sections.filter((x) => x.termId === plan.nextTermId).every((s) => !perSection.has(s.id))).toBe(true);
  const subs = new Map(d.submissions.map((s) => [s.id, s]));
  for (const g of d.gradeEntries) {
    const s = subs.get(g.submissionId)!;
    expect(g.score).toBeLessThanOrEqual(points.get(s.assignmentId)!);
    expect(g.createdAt <= DEMO_TODAY).toBe(true);
    expect(g.createdAt >= s.submittedAt!).toBe(true);
  }
  expect(d.submissions.every((s) => s.submittedAt! <= DEMO_TODAY)).toBe(true);
  const graded = new Set(d.gradeEntries.map((g) => g.submissionId));
  expect(d.submissions.filter((s) => s.status === "graded").every((s) => graded.has(s.id))).toBe(true);
  expect(d.submissions.some((s) => s.status === "submitted")).toBe(true); // current-term work still waiting for a grade
});

test("demo story: DATA202 section A is ready", () => {
  const meera = plan.profiles.find((p) => p.rollNo === MEERA_ROLL)!.userId;
  const sec = plan.sections.find((s) => s.code === "DATA202_SIASUG 2024-28_T7_A")!;
  expect(sec.studentIds).toContain(meera);

  // Meets on Wed 26 Aug, so "today's session" exists.
  const todays = d.sessions.filter((s) => s.sectionId === sec.id && s.date.getTime() === DEMO_TODAY.getTime());
  expect(todays).toHaveLength(1);

  // Someone has a biometric Absent for it (no punch, no manual entry): the professor's fix in step 1.
  const stats = termStats(plan.currentTermId);
  const absentToday = sec.studentIds.filter((id) => {
    const i = d.sessions.filter((s) => s.sectionId === sec.id).findIndex((s) => s.id === todays[0].id);
    return stats.get(`${id}:${sec.id}`)!.statuses[i] === "ABSENT" && !d.attendanceEntries.some((e) => e.sessionId === todays[0].id && e.studentId === id);
  });
  expect(absentToday.length).toBeGreaterThanOrEqual(1);
  expect(absentToday).not.toContain(meera);

  // Meera: exactly one absence, no leave request yet (she applies live in step 2), still eligible.
  const m = stats.get(`${meera}:${sec.id}`)!;
  expect(m.stats.absent).toBe(1);
  expect(m.stats.eligible).toBe(true);
  expect(d.leaves.some((l) => l.studentId === meera && l.toDate >= plan.terms.find((t) => t.id === plan.currentTermId)!.startDate)).toBe(false);

  // Assignments 1 and 2 exist and are due already; Assignment 3 is created live. No final grades yet.
  const mine = d.assignments.filter((a) => a.sectionId === sec.id).sort((a, b) => a.dueAt!.getTime() - b.dueAt!.getTime());
  expect(mine.map((a) => a.title)).toEqual(["Assignment 1", "Assignment 2"]);
  expect(mine.every((a) => a.published && a.dueAt! <= DEMO_TODAY)).toBe(true);
  expect(mine.every((a) => d.submissions.some((s) => s.assignmentId === a.id && s.userId === meera))).toBe(true);
  const enr = plan.enrollments.map((e, i) => ({ ...e, id: i + 1 })).filter((e) => e.sectionId === sec.id).map((e) => e.id);
  expect(d.finalGrades.some((g) => enr.includes(g.enrollmentId))).toBe(false);
});
