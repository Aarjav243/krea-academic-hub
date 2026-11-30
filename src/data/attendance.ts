import { attendanceMarks } from "@/lib/attendance";
import { authorize, sectionTarget } from "@/lib/authorize";
import { loadAttendance } from "@/lib/attendance-data";
import { courseName, tagsOf } from "@/lib/course-name";
import { reportRows, sourceLabel } from "@/lib/attendance-view";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtTime } from "@/lib/format";
import { ruleOf } from "@/lib/marks-rule";
import { can } from "@/lib/permissions";

const names = async (ids: number[]) => new Map((await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));

// The Attendance tab of one course. A student in the course sees their own record; staff see the class list for one session.
export async function loadCourseAttendance(sectionId: number, sessionId?: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { sections } = await loadAttendance([sectionId], await getToday());
  const sec = sections.get(sectionId)!;

  const mine = sec.byStudent.get(actor.id);
  if (mine && actor.enrollments.some((e) => e.sectionId === sectionId && e.role === "STUDENT")) {
    const who = await names([...new Set(mine.cells.flatMap((c) => (c.manual ? [c.manual.byId] : [])))]);
    return { kind: "student" as const, stats: mine.stats, rows: reportRows(mine.cells, undefined, who) };
  }

  const held = [...sec.sessions].reverse(); // newest first
  const chosen = held.find((s) => s.id === sessionId) ?? held[0];
  const users = await db.user.findMany({
    where: { id: { in: [...sec.byStudent.keys()] } },
    select: { id: true, name: true, profile: { select: { rollNo: true } } },
    orderBy: { name: "asc" },
  });
  const students = users.map((u) => {
    const a = sec.byStudent.get(u.id)!;
    const cell = a.cells.find((c) => c.sessionId === chosen?.id);
    return {
      studentId: u.id, name: u.name, rollNo: u.profile?.rollNo ?? "",
      status: cell?.status ?? null, source: cell ? sourceLabel(cell) : "", punchedAt: cell?.punchedAt ? fmtTime(cell.punchedAt) : "", device: cell?.device ?? "",
      note: cell?.manual?.reason ?? "", overall: a.stats.pct, eligible: a.stats.eligible, present: a.stats.present + a.stats.leave, held: a.stats.held,
    };
  });
  return {
    kind: "staff" as const,
    canMark: can(actor, "attendance.mark", target),
    sessions: held.map((s) => ({ id: s.id, label: `${fmtDate(s.date)}, ${fmtTime(s.startsAt)}–${fmtTime(s.endsAt)}` })),
    sessionId: chosen?.id ?? null,
    students,
  };
}

const DAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const sectionInclude = { course: { include: { tags: { include: { program: true } } } }, term: true } as const;

// The student's Attendance section: one card per course this term.
export async function loadMyAttendance() {
  const actor = await authorize("leave.apply");
  const today = await getToday();
  const enrols = await db.enrollment.findMany({
    where: { userId: actor.id, role: "STUDENT", status: "ACTIVE", section: { term: { startDate: { lte: today }, endDate: { gte: today } } } },
    include: { section: { include: sectionInclude } },
  });
  const { sections } = await loadAttendance(enrols.map((e) => e.sectionId), today, [actor.id]);
  return enrols
    .map((e) => ({ sectionId: e.sectionId, code: e.section.course.code, name: courseName(e.section.course, e.section.letter, tagsOf(e.section.course)), stats: sections.get(e.sectionId)!.byStudent.get(actor.id)!.stats }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

// One course as the student sees it: Schedule, Attendance Report, Result, Feedback.
export async function loadAttendanceCourse(sectionId: number) {
  const actor = await authorize("leave.apply");
  await authorize("submission.submit", { ...(await sectionTarget(sectionId)), studentId: actor.id }); // must be a student of this course
  const today = await getToday();
  const s = await db.section.findUniqueOrThrow({ where: { id: sectionId }, include: sectionInclude });
  const { sections } = await loadAttendance([sectionId], today, [actor.id]);
  const mine = sections.get(sectionId)!.byStudent.get(actor.id)!;
  const who = await names([...new Set(mine.cells.flatMap((c) => (c.manual ? [c.manual.byId] : [])))]);
  const slots = await db.timetableSlot.findMany({ where: { sectionId }, orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] });
  const rule = ruleOf(await db.attendanceMarksRule.findUnique({ where: { sectionId } }));
  const form = await db.feedbackForm.findUnique({ where: { sectionId } });
  const sent = !!form && !!(await db.feedbackSubmitted.findUnique({ where: { userId_formId: { userId: actor.id, formId: form.id } } }));
  const open = !!form && !sent && !(form.opensAt && form.opensAt > today);
  return {
    name: courseName(s.course, s.letter, tagsOf(s.course)), term: s.term.name,
    schedule: slots.map((x) => ({ id: x.id, day: DAY_NAMES[x.dayOfWeek], time: `${x.startTime}–${x.endTime}`, room: x.room })),
    stats: mine.stats, rows: reportRows(mine.cells, undefined, who),
    rule, marks: attendanceMarks(rule, mine.stats), maxMarks: rule.kind === "ALL_OR_NOTHING" ? rule.marks : rule.kind === "PER_CLASS" ? rule.cap : 0,
    feedback: !form ? "There is no feedback form for this course." : sent ? "Thank you. Your feedback was sent." : form.opensAt && form.opensAt > today ? `The feedback form opens on ${fmtDateTime(form.opensAt)}.` : "The feedback form is open. It is optional.",
    feedbackOpen: open, label: `${s.course.code}(${s.letter})`,
  };
}
