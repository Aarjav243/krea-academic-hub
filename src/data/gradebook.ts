import { attendanceMarks } from "@/lib/attendance";
import { loadAttendance } from "@/lib/attendance-data";
import { datesFor, demoNow, studentStatus } from "@/lib/assignment";
import { authorize, sectionTarget } from "@/lib/authorize";
import { parseSettings } from "@/lib/course-settings";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { cellTag, classSummary, toCsv } from "@/lib/gradebook";
import { ruleOf } from "@/lib/marks-rule";
import { can } from "@/lib/permissions";

// Course Settings: the attendance-marks rule. Anyone who can edit the course sees it; only a teacher (or admin) can change it.
export async function loadMarksRule(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("content.edit", target);
  return { rule: ruleOf(await db.attendanceMarksRule.findUnique({ where: { sectionId } })), canEdit: can(actor, "attendance.rule.set", target) };
}

// Student Grades rows more than this many days past their due date are shown greyed (Canvas does the same for old work).
const OLD_DAYS = 21;

// The Grades tab. Staff get the whole gradebook (every student, every published assignment). A student gets only their own rows,
// plus class-wide min / quartiles / median / max for graded work (never another student's score).
export async function loadCourseGrades(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const staff = can(actor, "records.read", { ...target, studentId: -1 }); // staff (and the HOD) read everyone; a student only themselves
  const today = await getToday();
  const now = demoNow(today);

  const [section, groups, assignments, groupRows] = await Promise.all([
    db.section.findUniqueOrThrow({ where: { id: sectionId }, select: { settingsJson: true } }),
    db.assignmentGroup.findMany({ where: { sectionId }, orderBy: { position: "asc" } }),
    db.assignment.findMany({ where: { sectionId, published: true }, include: { overrides: true }, orderBy: [{ dueAt: "asc" }, { id: "asc" }] }),
    db.group.findMany({ where: { sectionId }, select: { id: true, memberIds: true } }),
  ]);
  const weighted = parseSettings(section.settingsJson).weightGroups;
  const groupData = groups.map((g) => ({ id: g.id, name: g.name, weight: g.weight, dropLowest: g.dropLowest }));
  const groupsOf = (userId: number) => groupRows.filter((g) => g.memberIds.split(",").includes(String(userId))).map((g) => g.id);

  const enrolled = await db.enrollment.findMany({ where: { sectionId, role: "STUDENT", status: "ACTIVE", ...(staff ? {} : { userId: actor.id }) }, include: { user: { select: { id: true, name: true, profile: { select: { rollNo: true } } } } } });
  const subs = await db.submission.findMany({
    where: { assignment: { sectionId, published: true }, ...(staff ? {} : { userId: actor.id }) },
    include: { gradeEntries: { orderBy: { id: "desc" }, take: 1, select: { score: true } }, _count: { select: { comments: true, gradeEntries: true } } },
  });
  const subOf = new Map(subs.map((s) => [`${s.userId}:${s.assignmentId}`, s]));

  // One cell: the score (or null), the tag the gradebook colours by, and the facts behind it.
  const cell = (userId: number, a: (typeof assignments)[number]) => {
    const sub = subOf.get(`${userId}:${a.id}`);
    const dates = datesFor(a, a.overrides, userId, groupsOf(userId));
    const score = sub?.status === "graded" ? sub.gradeEntries[0]?.score ?? null : null;
    const st = studentStatus({ dates, now, submittedAt: sub?.submittedAt ?? null, graded: sub?.status === "graded", excused: sub?.excused ?? false });
    const tag = cellTag({ state: st.state, late: st.late, hadGrade: (sub?._count.gradeEntries ?? 0) > 0 });
    return { score, excused: st.state === "excused", tag, state: st.state, late: st.late, dueAt: dates.dueAt, submittedAt: sub?.submittedAt ?? null, comments: sub?._count.comments ?? 0 };
  };
  const items = assignments.map((a) => ({ id: a.id, title: a.title, points: a.points, groupId: a.groupId }));

  if (staff) {
    const rule = ruleOf(await db.attendanceMarksRule.findUnique({ where: { sectionId } }));
    const { sections } = await loadAttendance([sectionId], today, enrolled.map((e) => e.userId));
    const rows = enrolled
      .map((e) => {
        const stats = sections.get(sectionId)?.byStudent.get(e.userId)?.stats;
        return {
          studentId: e.userId, name: e.user.name, rollNo: e.user.profile?.rollNo ?? "",
          cells: assignments.map((a) => { const c = cell(e.userId, a); return { score: c.score, excused: c.excused, tag: c.tag }; }),
          attendanceMarks: stats ? attendanceMarks(rule, stats) : 0, attendancePct: stats?.pct ?? null, eligible: stats?.eligible ?? true,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      staff: true as const, sectionId, canFinal: can(actor, "finalgrade.set", target), canGrade: can(actor, "grade.write", target), canSettings: can(actor, "content.edit", target),
      weighted, groups: groupData, assignments: items, rows, rule,
    };
  }

  // A student: their own rows, the module each assignment sits in, and class numbers for the graded ones.
  const ids = assignments.map((a) => a.id);
  const [moduleItems, comments, classScores, picks] = await Promise.all([
    db.moduleItem.findMany({ where: { type: "assignment", refId: { in: ids }, module: { sectionId } }, select: { refId: true, module: { select: { name: true } } } }),
    db.submissionComment.findMany({ where: { submission: { userId: actor.id, assignmentId: { in: ids } } }, orderBy: { id: "asc" } }),
    db.submission.findMany({ where: { assignmentId: { in: ids }, status: "graded", excused: false }, select: { assignmentId: true, gradeEntries: { orderBy: { id: "desc" }, take: 1, select: { score: true } } } }),
    db.enrollment.findMany({ where: { userId: actor.id, role: "STUDENT", status: "ACTIVE", section: { published: true, term: { startDate: { lte: today }, endDate: { gte: today } } } }, include: { section: { include: { course: true } } } }),
  ]);
  const authors = await db.user.findMany({ where: { id: { in: [...new Set(comments.map((c) => c.authorId))] } }, select: { id: true, name: true } });
  const moduleOf = new Map(moduleItems.map((m) => [m.refId, m.module.name]));
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const scoresOf = (assignmentId: number) => classScores.filter((c) => c.assignmentId === assignmentId).flatMap((c) => (c.gradeEntries[0]?.score == null ? [] : [c.gradeEntries[0].score]));
  const rows = assignments.map((a) => {
    const c = cell(actor.id, a);
    const mine = subOf.get(`${actor.id}:${a.id}`);
    return {
      id: a.id, title: a.title, points: a.points, groupId: a.groupId, group: a.groupId ? groupName.get(a.groupId) ?? "" : "", module: moduleOf.get(a.id) ?? "", rubric: a.rubricId != null,
      dueAt: c.dueAt, submittedAt: c.submittedAt, state: c.state, late: c.late, score: c.score, excused: c.excused, commentCount: c.comments,
      old: c.dueAt != null && now.getTime() - c.dueAt.getTime() > OLD_DAYS * 86_400_000,
      feedback: comments.filter((m) => mine?.id === m.submissionId).map((m) => ({ id: m.id, author: authors.find((u) => u.id === m.authorId)?.name ?? "Teacher", body: m.body, at: m.createdAt })),
      summary: c.score == null ? null : classSummary(scoresOf(a.id)),
    };
  });
  return {
    staff: false as const, sectionId, weighted, groups: groupData, rows,
    courses: picks.map((e) => ({ sectionId: e.sectionId, label: `${e.section.course.code}(${e.section.letter}) - ${e.section.course.title}` })).sort((a, b) => a.label.localeCompare(b.label)),
  };
}

// Gradebook History: every grade change in the course, newest first (the ChangeLog is append-only). Staff who can grade only.
export async function loadGradeHistory(sectionId: number) {
  await authorize("grade.write", await sectionTarget(sectionId));
  const log = await db.changeLog.findMany({ where: { sectionId, recordType: "grade" }, orderBy: { id: "desc" }, take: 500 }); // ponytail: last 500 changes, add paging if a course goes past that
  const ids = [...new Set(log.flatMap((l) => (l.targetUserId ? [l.actorId, l.targetUserId] : [l.actorId])))];
  const people = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const name = (id: number | null) => people.find((p) => p.id === id)?.name ?? "";
  return log.map((l) => ({ id: l.id, at: l.createdAt, grader: name(l.actorId), student: name(l.targetUserId), from: l.oldValue ?? "", to: l.newValue, reason: l.reason ?? "" }));
}

// The file a teacher downloads: one row per student, one column per published assignment ("Title [id]"), the current score or blank.
export async function exportGradesCsv(sectionId: number) {
  await authorize("grade.write", await sectionTarget(sectionId));
  const d = await loadCourseGrades(sectionId);
  if (!d.staff) return { text: "", name: "grades.csv" };
  const code = (await db.section.findUniqueOrThrow({ where: { id: sectionId }, select: { code: true } })).code;
  return {
    text: toCsv([["Student", "Roll no", ...d.assignments.map((a) => `${a.title} [${a.id}]`)], ...d.rows.map((r) => [r.name, r.rollNo, ...r.cells.map((c) => c.score ?? "")])]),
    name: `grades-${code}.csv`,
  };
}
