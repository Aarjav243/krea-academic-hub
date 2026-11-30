// Medical leave: apply, decide, and tell the student. No permission checks here: the actions call authorize() first.
import { leaveStatus } from "./attendance";
import { loadAttendance } from "./attendance-data";
import { db } from "./db";
import { notify } from "./notify";

const DAY = 86_400_000;
const MAX_DAYS = 30;

export async function applyLeave(i: { studentId: number; fromDate: Date; toDate: Date; reason: string; fileId?: number | null }) {
  if (Number.isNaN(i.fromDate.getTime()) || Number.isNaN(i.toDate.getTime())) throw new Error("Pick both dates.");
  if (i.toDate < i.fromDate) throw new Error("The last day cannot be before the first day.");
  if ((i.toDate.getTime() - i.fromDate.getTime()) / DAY >= MAX_DAYS) throw new Error(`Leave can cover at most ${MAX_DAYS} days.`);
  if (!i.reason.trim()) throw new Error("Give a reason.");
  return db.leaveRequest.create({ data: { studentId: i.studentId, fromDate: i.fromDate, toDate: i.toDate, reason: i.reason.trim(), fileId: i.fileId ?? null } });
}

// The admin decides with sectionId null; a professor decides for one course. Once every needed decision is in (or one is a rejection), the student gets a notice.
export async function decideLeave(i: { leaveId: number; decision: "APPROVED" | "REJECTED"; sectionId: number | null; approverId: number; today: Date }) {
  const leave = await db.leaveRequest.findUniqueOrThrow({ where: { id: i.leaveId } });
  const now = await stateOf(leave.studentId, i.leaveId, i.today);
  if (now.status === "REJECTED") throw new Error("That leave was already rejected.");
  if (i.sectionId !== null && !now.affectedSectionIds.includes(i.sectionId)) throw new Error("That course is not affected by this leave.");
  const kind = i.sectionId === null ? "ADMIN" : "PROFESSOR";
  if (now.approvals.some((a) => a.kind === kind && a.sectionId === i.sectionId)) throw new Error("You already decided this.");
  // The table's unique rule does not hold when sectionId is NULL (admin), so check again inside the write.
  await db.$transaction(async (tx) => {
    if (await tx.leaveApproval.findFirst({ where: { leaveId: i.leaveId, kind, sectionId: i.sectionId } })) throw new Error("You already decided this.");
    await tx.leaveApproval.create({ data: { leaveId: i.leaveId, kind, sectionId: i.sectionId, approverId: i.approverId, decision: i.decision } });
  });
  const after = await stateOf(leave.studentId, i.leaveId, i.today);
  if (after.status !== "PENDING") {
    await notify([{ userId: leave.studentId, kind: "leave_decision", title: `Your leave request was ${after.status === "APPROVED" ? "approved" : "rejected"}`, link: "/leave" }]);
  }
  return { status: after.status };
}

// The student's leave requests with their current status, judged from all the courses they take this term.
export async function currentState(studentIds: number | number[], today: Date) {
  const ids = Array.isArray(studentIds) ? studentIds : [studentIds];
  const sections = await db.enrollment.findMany({
    where: { userId: { in: ids }, role: "STUDENT", status: "ACTIVE", section: { term: { startDate: { lte: today }, endDate: { gte: today } } } },
    select: { sectionId: true },
  });
  return loadAttendance([...new Set(sections.map((s) => s.sectionId))], today, ids);
}

// One leave's state. A leave that touches no held class is not in the attendance load, so it is rebuilt from its approvals (only the admin can decide it).
export async function stateOf(studentId: number, leaveId: number, today: Date) {
  const found = (await currentState(studentId, today)).leaves.find((l) => l.id === leaveId);
  if (found) return found;
  const approvals = await db.leaveApproval.findMany({ where: { leaveId } });
  return { status: leaveStatus(approvals, []), affectedSectionIds: [] as number[], approvals };
}

// The admin's "approve for all": fills every course that has no decision yet, then the admin's own. A rejection is one row, since it settles the leave.
export async function decideLeaveAsAdmin(i: { leaveId: number; decision: "APPROVED" | "REJECTED"; approverId: number; today: Date }) {
  const leave = await db.leaveRequest.findUniqueOrThrow({ where: { id: i.leaveId } });
  if (i.decision === "APPROVED") {
    const now = await stateOf(leave.studentId, i.leaveId, i.today);
    for (const sectionId of now.affectedSectionIds) {
      if (!now.approvals.some((a) => a.kind === "PROFESSOR" && a.sectionId === sectionId)) await decideLeave({ ...i, sectionId });
    }
  }
  return decideLeave({ ...i, sectionId: null });
}

// All of one student's leave requests, newest first, each with its current state (empty affected list when it touches no held class).
export async function leavesOf(studentIds: number | number[], today: Date) {
  const ids = Array.isArray(studentIds) ? studentIds : [studentIds];
  const rows = await db.leaveRequest.findMany({ where: { studentId: { in: ids } }, include: { approvals: true }, orderBy: { id: "desc" } });
  const known = new Map((await currentState(ids, today)).leaves.map((l) => [l.id, l]));
  return rows.map((r) => known.get(r.id) ?? { id: r.id, studentId: r.studentId, fromDate: r.fromDate, toDate: r.toDate, reason: r.reason, createdAt: r.createdAt, status: leaveStatus(r.approvals, []), affectedSectionIds: [] as number[], approvals: r.approvals });
}
