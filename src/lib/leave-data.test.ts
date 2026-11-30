import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// One course, sessions on 10-14 Aug, two students who never punch in (so every session is an absence).
const dir = mkdtempSync(join(tmpdir(), "krea-leave-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let leave: typeof import("./leave-data");
const T = (day: number) => new Date(Date.UTC(2026, 7, day));
const TODAY = T(14);
let sectionId = 0, teacherId = 0, adminId = 0;
const student: number[] = [];

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  leave = await import("./leave-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  teacherId = await mk("teacher");
  adminId = await mk("admin");
  for (const n of ["ann", "bob"]) student.push(await mk(n));
  const term = await db.term.create({ data: { name: "T", startDate: T(1), endDate: T(30) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  sectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  const slot = await db.timetableSlot.create({ data: { sectionId, dayOfWeek: 1, startTime: "09:00", endTime: "10:00", room: "R1" } });
  await db.enrollment.create({ data: { userId: teacherId, sectionId, role: "TEACHER" } });
  for (const s of student) await db.enrollment.create({ data: { userId: s, sectionId, role: "STUDENT" } });
  for (const d of [10, 11, 12, 13, 14]) {
    await db.classSession.create({ data: { sectionId, slotId: slot.id, date: T(d), startsAt: new Date(Date.UTC(2026, 7, d, 9)), endsAt: new Date(Date.UTC(2026, 7, d, 10)), room: "R1" } });
  }
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("applying: bad dates, no reason and very long spans are refused", async () => {
  const ok = { studentId: student[0], fromDate: T(12), toDate: T(13), reason: "Fever" };
  await expect(leave.applyLeave({ ...ok, fromDate: T(14), toDate: T(12) })).rejects.toThrow("cannot be before");
  await expect(leave.applyLeave({ ...ok, reason: "  " })).rejects.toThrow("reason");
  await expect(leave.applyLeave({ ...ok, toDate: T(12 + 30) })).rejects.toThrow("at most 30");
  expect((await leave.applyLeave(ok)).id).toBeGreaterThan(0);
});

test("a leave needs the professor AND the admin; the student is told only at the end", async () => {
  const l = await leave.applyLeave({ studentId: student[0], fromDate: T(12), toDate: T(13), reason: "Fever" });
  const decide = (decision: "APPROVED" | "REJECTED", sectionIdArg: number | null, approverId: number) =>
    leave.decideLeave({ leaveId: l.id, decision, sectionId: sectionIdArg, approverId, today: TODAY });
  const notes = () => db.notification.count({ where: { userId: student[0], kind: "leave_decision" } });

  expect((await decide("APPROVED", sectionId, teacherId)).status).toBe("PENDING");
  expect(await notes()).toBe(0);
  await expect(decide("APPROVED", sectionId, teacherId)).rejects.toThrow("already decided");
  expect((await decide("APPROVED", null, adminId)).status).toBe("APPROVED");
  expect(await notes()).toBe(1);

  // The approved days now count as Leave, not Absent.
  const { sections } = await (await import("./attendance-data")).loadAttendance([sectionId], TODAY, [student[0]]);
  expect(sections.get(sectionId)!.byStudent.get(student[0])!.stats.leave).toBe(2);
});

test("one rejection settles it, and nothing more can be decided", async () => {
  const l = await leave.applyLeave({ studentId: student[1], fromDate: T(10), toDate: T(11), reason: "Trip" });
  const args = { leaveId: l.id, sectionId, approverId: teacherId, today: TODAY };
  expect((await leave.decideLeave({ ...args, decision: "REJECTED" })).status).toBe("REJECTED");
  await expect(leave.decideLeave({ ...args, decision: "APPROVED", sectionId: null, approverId: adminId })).rejects.toThrow("already rejected");
  expect(await db.notification.count({ where: { userId: student[1], kind: "leave_decision" } })).toBe(1);
});

test("two admin decisions at the same moment leave one row (the database allows many NULL sections)", async () => {
  const l = await leave.applyLeave({ studentId: student[1], fromDate: T(30), toDate: T(31), reason: "Twice" });
  const args = { leaveId: l.id, decision: "APPROVED" as const, sectionId: null, approverId: adminId, today: TODAY };
  await Promise.allSettled([leave.decideLeave(args), leave.decideLeave(args)]);
  expect(await db.leaveApproval.count({ where: { leaveId: l.id, kind: "ADMIN" } })).toBe(1);
});

test("a professor cannot decide for a course the leave does not touch", async () => {
  const l = await leave.applyLeave({ studentId: student[1], fromDate: T(20), toDate: T(21), reason: "Later" }); // no sessions then
  await expect(leave.decideLeave({ leaveId: l.id, decision: "APPROVED", sectionId, approverId: teacherId, today: TODAY })).rejects.toThrow("not affected");
});
