import { adminWho } from "@/lib/admin";
import type { LeaveState } from "@/lib/attendance-data";
import { authorize } from "@/lib/authorize";
import { courseName, tagsOf } from "@/lib/course-name";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { fmtShortDate, isoDay } from "@/lib/format";
import { currentState, leavesOf } from "@/lib/leave-data";
import type { Actor } from "@/lib/permissions";

export type LeaveView = {
  id: number; student: string; rollNo: string; from: string; to: string; reason: string; applied: string; file: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  courses: { sectionId: number; name: string; decision: "APPROVED" | "REJECTED" | null; by: string }[];
  admin: { decision: "APPROVED" | "REJECTED"; by: string } | null;
  canDecide: boolean;
};

const isAdmin = (a: Actor) => a.siteRoles.some((r) => r.kind === "ADMIN");

// Plain rows for the tables: the per-course professor decisions, the admin decision, and whether this person can still decide.
async function views(states: LeaveState[], actor: Actor): Promise<LeaveView[]> {
  const sectionIds = [...new Set(states.flatMap((l) => l.affectedSectionIds))];
  const secs = await db.section.findMany({ where: { id: { in: sectionIds } }, include: { course: { include: { tags: { include: { program: true } } } } } });
  const sectionName = new Map(secs.map((s) => [s.id, courseName(s.course, s.letter, tagsOf(s.course))]));
  const userIds = [...new Set(states.flatMap((l) => [l.studentId, ...l.approvals.map((a) => a.approverId)]))];
  const users = new Map((await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, profile: { select: { rollNo: true } } } })).map((u) => [u.id, u]));
  const rows = await db.leaveRequest.findMany({ where: { id: { in: states.map((l) => l.id) } }, select: { id: true, fileId: true } });
  const fileIds = rows.flatMap((r) => (r.fileId ? [r.fileId] : []));
  const files = new Map((await db.file.findMany({ where: { id: { in: fileIds } }, select: { id: true, name: true } })).map((f) => [f.id, f.name]));
  const fileOf = new Map(rows.map((r) => [r.id, r.fileId ? files.get(r.fileId) ?? "" : ""]));
  const teaches = new Set(actor.enrollments.filter((e) => e.role === "TEACHER").map((e) => e.sectionId));

  return states.map((l) => {
    const admin = l.approvals.find((a) => a.kind === "ADMIN");
    const courses = l.affectedSectionIds.map((sectionId) => {
      const d = l.approvals.find((a) => a.kind === "PROFESSOR" && a.sectionId === sectionId);
      return { sectionId, name: sectionName.get(sectionId) ?? "", decision: d?.decision ?? null, by: d ? users.get(d.approverId)?.name ?? "" : "" };
    });
    const open = l.status === "PENDING";
    return {
      id: l.id, student: users.get(l.studentId)?.name ?? "", rollNo: users.get(l.studentId)?.profile?.rollNo ?? "",
      from: fmtShortDate(l.fromDate), to: fmtShortDate(l.toDate), reason: l.reason, applied: fmtShortDate(l.createdAt), file: fileOf.get(l.id) ?? "", status: l.status,
      courses, admin: admin ? { decision: admin.decision, by: users.get(admin.approverId)?.name ?? "" } : null,
      canDecide: open && (isAdmin(actor) ? !admin : courses.some((c) => teaches.has(c.sectionId) && c.decision === null)),
    };
  });
}

// My Absence: the student's own leave requests, and the classes they missed that are not covered by leave.
export async function loadMyLeave() {
  const actor = await authorize("leave.apply");
  const today = await getToday();
  const states = await leavesOf(actor.id, today);
  const { sections } = await currentState(actor.id, today);
  const secIds = [...sections.keys()];
  const secs = await db.section.findMany({ where: { id: { in: secIds } }, include: { course: { include: { tags: { include: { program: true } } } } } });
  const absences = secs.flatMap((s) =>
    (sections.get(s.id)?.byStudent.get(actor.id)?.cells ?? [])
      .filter((c) => c.status === "ABSENT")
      .map((c) => ({ key: `${s.id}:${c.sessionId}`, iso: isoDay(c.date), date: fmtShortDate(c.date), course: courseName(s.course, s.letter, tagsOf(s.course)) })),
  ).sort((a, b) => (a.iso < b.iso ? 1 : -1));
  return { leaves: await views(states, actor), absences };
}

// The approval queue. The admin sees every request this term; a professor sees requests that touch a course they teach.
export async function loadLeaveQueue() {
  const actor = await authorize("report.view");
  const teaches = actor.enrollments.filter((e) => e.role === "TEACHER").map((e) => e.sectionId);
  if (!isAdmin(actor) && !teaches.length) await authorize("leave.decide"); // refuses: HOD, TA and others have no queue
  const today = await getToday();
  const term = await db.term.findFirst({ where: { startDate: { lte: today }, endDate: { gte: today } } });
  const requests = await db.leaveRequest.findMany({ where: term ? { toDate: { gte: term.startDate } } : {}, select: { studentId: true } });
  const studentIds = [...new Set(requests.map((r) => r.studentId))];
  const states = (await leavesOf(studentIds, today)).filter((l) => !term || l.toDate >= term.startDate);
  const mine = states.filter((l) => isAdmin(actor) || l.affectedSectionIds.some((s) => teaches.includes(s)));
  mine.sort((a, b) => b.id - a.id);
  return { leaves: await views(mine, actor), isAdmin: isAdmin(actor), who: adminWho(actor) };
}
