// Attendance, leave, assignments, grades and final grades for every term (tasks.md 2.8). Built in memory from the plan, no database.
// Every student gets their own pattern (attendance rate, bad weeks, ability, how careful they are); every course has its own difficulty.
// Same fixed random seed every time, so a reset always gives the same data.
import { generateSessions } from "@/lib/attendance";
import { GRADE_POINTS } from "@/lib/grades";
import { DEMO_TODAY, MEERA_ROLL, int, mulberry32, pick, type Plan } from "./plan";

const DAY = 86_400_000, HOUR = 3_600_000, MIN = 60_000;
const DATA202_A = "DATA202_SIASUG 2024-28_T7_A";
const LOW_SHARE = 0.01; // share of students pushed below 75% in one course, on top of those who get there by bad luck
const TRAJECTORIES = ["NEEDS_IMPROVEMENT", "DEVELOPING", "PROFICIENT", "EXCELLENT", "OUTSTANDING"] as const;
// Lowest grade points for each letter, best first; below D is an E.
const CUTOFFS: [string, number][] = [["A+", 10], ["A", 9.5], ["A-", 9], ["B+", 8.6], ["B", 8.2], ["B-", 7.8], ["C+", 7.4], ["C", 7], ["C-", 6.6], ["D", 6.2]];
const LEAVE_REASONS = ["Fever, doctor advised rest", "Hospitalised for a minor procedure", "Dengue, bed rest advised", "Viral infection", "Injury in a sports accident", "Family medical emergency"];
const MANUAL_PRESENT = ["Biometric failed", "Forgot ID card, verified in class", "Punch did not register", "Late punch, was in class"];
const MANUAL_ABSENT = ["Left before the class ended", "Punched in but did not attend", "Asked to leave the class"];
const COMMENTS = ["Good work, clear reasoning.", "Please show your working next time.", "Nice improvement over the last one.", "Check the last section, some steps are missing.", "Well structured. Cite your sources.", "Solid answer; the conclusion could be sharper."];

export type Detail = {
  sessions: { id: number; sectionId: number; slotId: number; date: Date; startsAt: Date; endsAt: Date; room: string }[];
  punches: { studentId: number; punchedAt: Date; device: string }[];
  attendanceEntries: { sessionId: number; studentId: number; status: "PRESENT" | "ABSENT"; markedById: number; reason: string; createdAt: Date }[];
  leaves: { id: number; studentId: number; fromDate: Date; toDate: Date; reason: string; createdAt: Date }[];
  leaveApprovals: { leaveId: number; kind: "ADMIN" | "PROFESSOR"; sectionId: number | null; approverId: number; decision: "APPROVED" | "REJECTED"; createdAt: Date }[];
  assignmentGroups: { id: number; sectionId: number; name: string; weight: number; position: number }[];
  assignments: { id: number; sectionId: number; groupId: number; title: string; bodyHtml: string; points: number; submissionTypes: string; published: boolean; dueAt: Date; availableFrom: Date; createdAt: Date }[];
  submissions: { id: number; assignmentId: number; userId: number; status: "submitted" | "graded"; submittedAt: Date; createdAt: Date }[];
  attempts: { submissionId: number; attempt: number; bodyText: string | null; url: string | null; similarityPct: number | null; createdAt: Date }[];
  comments: { submissionId: number; authorId: number; body: string; createdAt: Date }[];
  gradeEntries: { submissionId: number; score: number; graderId: number; createdAt: Date }[];
  finalGrades: { enrollmentId: number; letter: string; trajectory: (typeof TRAJECTORIES)[number]; setById: number; createdAt: Date }[];
  changeLog: { actorId: number; recordType: "attendance" | "final_grade"; targetUserId: number; sectionId: number; oldValue: string | null; newValue: string; reason: string | null; createdAt: Date }[];
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function buildDetail(plan: Plan): Detail {
  const r = mulberry32(20260930);
  const bell = () => r() + r() + r() - 1.5; // about -1.5 to 1.5, most values near 0
  const shuffled = <T,>(xs: T[]) => xs.map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  const lazy = <K, V>(m: Map<K, V>, k: K, make: () => V) => { if (!m.has(k)) m.set(k, make()); return m.get(k)!; };

  const out: Detail = { sessions: [], punches: [], attendanceEntries: [], leaves: [], leaveApprovals: [], assignmentGroups: [], assignments: [], submissions: [], attempts: [], comments: [], gradeEntries: [], finalGrades: [], changeLog: [] };
  const term = new Map(plan.terms.map((t) => [t.id, t]));
  const adminId = plan.siteRoles.find((s) => s.kind === "ADMIN")!.userId;
  const meeraId = plan.profiles.find((p) => p.rollNo === MEERA_ROLL)!.userId;
  const enrId = new Map(plan.enrollments.map((e) => [`${e.userId}:${e.sectionId}`, e.id]));
  const running = plan.sections.filter((s) => s.termId !== plan.nextTermId); // the next term has no classes yet
  const staffOf = (s: { teacherId: number; taId: number | null }) => (s.taId ? [s.teacherId, s.taId] : [s.teacherId]);

  // ── each student's own traits, each course's difficulty ──
  const attBase = new Map<number, number>(), ability = new Map<number, number>(), diligence = new Map<number, number>();
  const dips = new Map<string, Set<number>>(), difficulty = new Map<number, number>(), termEffect = new Map<number, number>(), secEffect = new Map<number, number>();
  const trait = (uid: number) => {
    lazy(attBase, uid, () => r() < 0.025 ? 0.55 + 0.2 * r() : 0.98 - 0.14 * r());
    lazy(ability, uid, () => bell() * 2);
    lazy(diligence, uid, () => clamp(0.5 * ((attBase.get(uid)! - 0.7) / 0.3) + 0.5 * r(), 0, 1));
  };
  const dipWeeks = (uid: number, termId: number) => lazy(dips, `${uid}:${termId}`, () => new Set([...Array(11).keys()].filter(() => r() < 0.015)));
  // How well a student does in one section; assignments and the final grade both follow it.
  const zMap = new Map<string, number>();
  const zFor = (uid: number, sec: Plan["sections"][number]) =>
    lazy(zMap, `${uid}:${sec.id}`, () => {
      trait(uid);
      return ability.get(uid)! * 0.9 - lazy(difficulty, sec.courseId, () => (r() - 0.5) * 1.6) + lazy(termEffect, sec.termId, () => (r() - 0.5) * 0.5) + lazy(secEffect, sec.id, () => (r() - 0.5) * 0.6) + bell() * 0.8;
    });

  // ── sessions ──
  const sessionsOf = new Map<number, Detail["sessions"]>();
  const slotsOf = new Map<number, Plan["slots"]>();
  for (const s of plan.slots) lazy(slotsOf, s.sectionId, () => []).push(s);
  for (const sec of running) {
    const t = term.get(sec.termId)!;
    const list: Detail["sessions"] = [];
    for (const x of generateSessions(slotsOf.get(sec.id) ?? [], { start: t.startDate, end: t.endDate }, DEMO_TODAY)) {
      list.push({ id: out.sessions.length + list.length + 1, sectionId: sec.id, ...x });
    }
    out.sessions.push(...list);
    sessionsOf.set(sec.id, list);
  }

  // ── leave requests (made first: a student who applies for leave was absent on those days) ──
  const sectionsByStudent = new Map<string, Plan["sections"]>(); // `${termId}:${userId}`
  for (const sec of running) for (const uid of sec.studentIds) lazy(sectionsByStudent, `${sec.termId}:${uid}`, () => []).push(sec);
  const leaveDays = new Map<number, { from: number; to: number }[]>();
  for (const t of plan.terms) {
    if (t.id === plan.nextTermId) continue;
    const isCurrent = t.id === plan.currentTermId;
    const students = [...new Set(running.filter((s) => s.termId === t.id).flatMap((s) => s.studentIds))].filter((u) => !(isCurrent && u === meeraId));
    const lastDay = Math.min(t.endDate.getTime(), DEMO_TODAY.getTime() - (isCurrent ? DAY : 0));
    for (const uid of shuffled(students).slice(0, Math.round(students.length * (isCurrent ? 0.03 : 0.02)))) {
      const mine = sectionsByStudent.get(`${t.id}:${uid}`)!;
      const start = pick(r, mine.flatMap((s) => sessionsOf.get(s.id)!).filter((x) => x.date.getTime() <= lastDay));
      if (!start) continue;
      const from = start.date.getTime(), to = Math.min(from + int(r, 3) * DAY, lastDay);
      const affected = mine.filter((s) => sessionsOf.get(s.id)!.some((x) => x.date.getTime() >= from && x.date.getTime() <= to));
      const id = out.leaves.length + 1;
      const madeAt = to + DAY + (8 + r() * 12) * HOUR;
      out.leaves.push({ id, studentId: uid, fromDate: new Date(from), toDate: new Date(to), reason: pick(r, LEAVE_REASONS), createdAt: new Date(madeAt) });
      (leaveDays.get(uid) ?? leaveDays.set(uid, []).get(uid)!).push({ from, to });
      // Who decides, in order: admin, then each affected course's professor.
      const deciders = [{ kind: "ADMIN" as const, sectionId: null, approverId: adminId }, ...affected.map((s) => ({ kind: "PROFESSOR" as const, sectionId: s.id, approverId: s.teacherId }))];
      const fate = isCurrent ? (r() < 0.4 ? "PENDING" : r() < 0.6 ? "APPROVED" : "REJECTED") : r() < 0.8 ? "APPROVED" : "REJECTED";
      const rejecter = fate === "REJECTED" ? int(r, deciders.length) : -1;
      const skip = fate === "PENDING" ? shuffled(deciders.map((_, i) => i)).slice(0, 1 + int(r, deciders.length)) : []; // pending: at least one still waiting
      deciders.forEach((dc, i) => {
        if (skip.includes(i) || (fate === "PENDING" && skip.length === 0)) return;
        if (fate === "REJECTED" && i !== rejecter && r() < 0.5) return;
        out.leaveApprovals.push({ leaveId: id, ...dc, decision: i === rejecter ? "REJECTED" : "APPROVED", createdAt: new Date(madeAt + (1 + r() * 30) * HOUR) });
      });
    }
  }

  // ── attendance: who is low this term, then every session ──
  const low = new Set<string>();
  for (const t of plan.terms) {
    if (t.id === plan.nextTermId) continue;
    const students = [...new Set(running.filter((s) => s.termId === t.id).flatMap((s) => s.studentIds))].filter((u) => u !== meeraId);
    for (const uid of shuffled(students).slice(0, Math.round(students.length * LOW_SHARE))) {
      const sec = pick(r, sectionsByStudent.get(`${t.id}:${uid}`)!.filter((s) => sessionsOf.get(s.id)!.length >= 6));
      if (sec) low.add(`${uid}:${sec.id}`);
    }
  }

  for (const sec of running) {
    const t = term.get(sec.termId)!;
    const ss = sessionsOf.get(sec.id)!;
    const n = ss.length;
    if (n === 0) continue;
    const staff = staffOf(sec);
    const story = sec.code === DATA202_A;
    const todayIdx = ss.findIndex((x) => x.date.getTime() === DEMO_TODAY.getTime());
    // Story: someone whose biometric says Absent today, for the professor to fix. Not Meera, and not on leave.
    const absentToday = story && todayIdx >= 0 ? sec.studentIds.find((u) => u !== meeraId && !leaveDays.has(u)) : undefined;

    for (const uid of sec.studentIds) {
      trait(uid);
      // How many classes they miss follows their rate closely (a coin flip per class would push normal students under 75 by luck alone).
      const rate = clamp(attBase.get(uid)! + bell() * 0.02, 0.4, 1);
      const dip = dipWeeks(uid, sec.termId);
      const weekOf = (x: (typeof ss)[number]) => Math.floor((x.date.getTime() - t.startDate.getTime()) / (7 * DAY));
      const missed = clamp(Math.round(n * (1 - rate) + bell() * 0.8), 0, n);
      const order = ss.map((x, i) => [(dip.has(weekOf(x)) ? 0 : 1) + r(), i] as const).sort((a, b) => a[0] - b[0]);
      let here = ss.map(() => true);
      for (const [, i] of order.slice(0, missed)) here[i] = false;
      if (low.has(`${uid}:${sec.id}`)) {
        const keep = new Set(shuffled([...Array(n).keys()]).slice(0, Math.floor(n * (0.5 + 0.2 * r()))));
        here = here.map((_, i) => keep.has(i));
      }
      const fixed = new Set<number>(); // sessions the story or a leave request decides: no random manual fix on top
      ss.forEach((x, i) => {
        if ((leaveDays.get(uid) ?? []).some((l) => x.date.getTime() >= l.from && x.date.getTime() <= l.to)) { here[i] = false; fixed.add(i); }
      });
      if (story && uid === meeraId) { here = here.map(() => true); here[Math.min(4, n - 2)] = false; fixed.clear(); ss.forEach((_, i) => fixed.add(i)); }
      if (uid === absentToday) { here[todayIdx] = false; fixed.add(todayIdx); }

      ss.forEach((x, i) => {
        if (here[i]) {
          out.punches.push({ studentId: uid, punchedAt: new Date(x.startsAt.getTime() + (-13 + r() * 20) * MIN), device: `${x.room} Gate ${1 + int(r, 2)}` });
        }
        if (fixed.has(i) || r() >= (here[i] ? 0.006 : 0.03)) return;
        // A manual fix by staff: the professor's record beats the biometric one. Now and then a wrong mark is corrected.
        const status = here[i] ? "ABSENT" : "PRESENT";
        const marks: { status: "PRESENT" | "ABSENT"; reason: string }[] = [];
        if (r() < 0.07) marks.push({ status: here[i] ? "PRESENT" : "ABSENT", reason: "Marked by mistake, corrected below" });
        marks.push({ status, reason: pick(r, status === "PRESENT" ? MANUAL_PRESENT : MANUAL_ABSENT) });
        let before = here[i] ? "Present" : "Absent";
        marks.forEach((m, k) => {
          const markedById = pick(r, staff);
          const createdAt = new Date(x.startsAt.getTime() + (1 + r() * 18 + k) * HOUR);
          out.attendanceEntries.push({ sessionId: x.id, studentId: uid, status: m.status, markedById, reason: m.reason, createdAt });
          const after = m.status === "PRESENT" ? "Present" : "Absent";
          out.changeLog.push({ actorId: markedById, recordType: "attendance", targetUserId: uid, sectionId: sec.id, oldValue: before, newValue: after, reason: m.reason, createdAt });
          before = after;
        });
      });
    }
  }

  // ── assignments, submissions, grades ──
  for (const sec of running) {
    const t = term.get(sec.termId)!;
    const story = sec.code === DATA202_A;
    const groupId = out.assignmentGroups.length + 1;
    out.assignmentGroups.push({ id: groupId, sectionId: sec.id, name: "Assignments", weight: 0, position: 0 });
    const count = story ? 2 : 3 + int(r, 3);
    const len = Math.floor((t.endDate.getTime() - t.startDate.getTime()) / DAY);
    const graders = staffOf(sec);
    for (let k = 0; k < count; k++) {
      const dueDay = story ? 21 * (k + 1) : Math.round(((k + 1) / (count + 1)) * len);
      const dueAt = new Date(t.startDate.getTime() + dueDay * DAY + 23 * HOUR + 59 * MIN);
      const points = story ? 10 : pick(r, [10, 10, 15, 20, 25, 50]);
      const finalProject = !story && k === count - 1 && r() < 0.3;
      const types = pick(r, ["file", "file", "text", "file,url", "text,url"]);
      const a = {
        id: out.assignments.length + 1, sectionId: sec.id, groupId,
        title: finalProject ? "Final Project" : `Assignment ${k + 1}`,
        bodyHtml: `<p>Complete the exercises for this unit and submit by the due date. Worth ${points} points.</p>`,
        points, submissionTypes: types, published: true, dueAt,
        availableFrom: new Date(dueAt.getTime() - 14 * DAY), createdAt: new Date(dueAt.getTime() - 15 * DAY),
      };
      out.assignments.push(a);
      const future = dueAt > DEMO_TODAY;

      for (const uid of sec.studentIds) {
        trait(uid);
        const dil = diligence.get(uid)!;
        const forced = story && uid === meeraId;
        if (!forced && r() >= (future ? 0.08 : 0.6 + 0.38 * dil)) continue;
        const late = !forced && !future && r() < 0.28 * (1 - dil);
        const raw = late ? dueAt.getTime() + (1 + r() * 59) * HOUR : dueAt.getTime() - (Math.floor(r() * r() * 140) + 1) * HOUR;
        const submittedAt = new Date(clamp(raw, a.availableFrom.getTime() + HOUR, DEMO_TODAY.getTime()));
        const gradedAt = new Date(submittedAt.getTime() + (1 + r() * 5) * DAY);
        const graded = gradedAt <= DEMO_TODAY;
        const subId = out.submissions.length + 1;
        out.submissions.push({ id: subId, assignmentId: a.id, userId: uid, status: graded ? "graded" : "submitted", submittedAt, createdAt: submittedAt });
        const attempts = r() < 0.06 ? 2 : 1;
        for (let n = 1; n <= attempts; n++) {
          out.attempts.push({
            submissionId: subId, attempt: n, createdAt: new Date(submittedAt.getTime() - (attempts - n) * HOUR),
            bodyText: types.includes("text") ? `My answers for ${a.title}.` : null,
            url: types.includes("url") ? `https://docs.example.test/work/${uid}-${a.id}` : null,
            similarityPct: r() < 0.5 ? null : int(r, 26),
          });
        }
        if (!graded) continue;
        const grader = pick(r, graders);
        const frac = clamp(0.66 + 0.08 * zFor(uid, sec) + bell() * 0.14 - (late ? 0.06 : 0), 0.15, 1);
        const score = Math.min(points, Math.round(points * frac * 2) / 2);
        out.gradeEntries.push({ submissionId: subId, score, graderId: grader, createdAt: gradedAt });
        if (r() < 0.04) { // a regrade: the old score stays in the history
          const again = new Date(gradedAt.getTime() + (1 + r() * 2) * DAY);
          if (again <= DEMO_TODAY) out.gradeEntries.push({ submissionId: subId, score: clamp(score + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 1.5), 0, points), graderId: grader, createdAt: again });
        }
        if (r() < 0.07) out.comments.push({ submissionId: subId, authorId: grader, body: pick(r, COMMENTS), createdAt: gradedAt });
      }
    }
  }

  // ── final grades for every finished term ──
  const forcedE = new Set(plan.retakes.map((x) => `${x.userId}:${x.fromTermId}:${x.courseId}`));
  const retakeOf = new Set(plan.retakes.map((x) => `${x.userId}:${x.toTermId}:${x.courseId}`));
  for (const sec of running) {
    if (sec.termId >= plan.currentTermId) continue;
    const t = term.get(sec.termId)!;
    for (const uid of sec.studentIds) {
      const gp = 8.7 + 1.15 * (zFor(uid, sec) + bell() * 0.4);
      let letter = CUTOFFS.find(([, min]) => gp >= min)?.[0] ?? "E";
      if (forcedE.has(`${uid}:${sec.termId}:${sec.courseId}`)) letter = "E";
      else if (retakeOf.has(`${uid}:${sec.termId}:${sec.courseId}`) && letter === "E") letter = "C";
      const points = GRADE_POINTS[letter];
      const level = points >= 9.6 ? 4 : points >= 8.8 ? 3 : points >= 7.6 ? 2 : points >= 6.4 ? 1 : 0;
      const trajectory = TRAJECTORIES[clamp(level + (r() < 0.25 ? (r() < 0.5 ? -1 : 1) : 0), 0, 4)];
      const setById = r() < 0.8 ? sec.teacherId : sec.taId ?? sec.teacherId;
      const createdAt = new Date(t.endDate.getTime() + (2 + r() * 4) * DAY);
      out.finalGrades.push({ enrollmentId: enrId.get(`${uid}:${sec.id}`)!, letter, trajectory, setById, createdAt });
      out.changeLog.push({ actorId: setById, recordType: "final_grade", targetUserId: uid, sectionId: sec.id, oldValue: null, newValue: `${letter} / ${trajectory}`, reason: null, createdAt });
    }
  }
  return out;
}
