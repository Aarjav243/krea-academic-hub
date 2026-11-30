import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// A tiny school in its own database file: one course, one session per day, three students.
const dir = mkdtempSync(join(tmpdir(), "krea-att-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let data: typeof import("./attendance-data");
const T = (day: number, hh = 0, mm = 0) => new Date(Date.UTC(2026, 7, day, hh, mm)); // August 2026
const TODAY = T(14);
let sectionId = 0, teacherId = 0, adminId = 0;
const student: number[] = [];
const session: number[] = []; // 10, 11, 12, 13, 14 Aug
let leaveId = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  data = await import("./attendance-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  teacherId = await mk("teacher");
  adminId = await mk("admin");
  for (const n of ["ann", "bob", "cy"]) student.push(await mk(n));
  const term = await db.term.create({ data: { name: "T", startDate: T(1), endDate: T(30) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  const section = await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } });
  sectionId = section.id;
  const slot = await db.timetableSlot.create({ data: { sectionId, dayOfWeek: 1, startTime: "09:00", endTime: "10:00", room: "R1" } });
  await db.enrollment.create({ data: { userId: teacherId, sectionId, role: "TEACHER" } });
  for (const s of student) await db.enrollment.create({ data: { userId: s, sectionId, role: "STUDENT" } });
  for (const d of [10, 11, 12, 13, 14, 17]) {
    session.push((await db.classSession.create({ data: { sectionId, slotId: slot.id, date: T(d), startsAt: T(d, 9), endsAt: T(d, 10), room: "R1" } })).id);
  }
  // Ann punches in every day; Bob only on 10th and 11th; Cy never.
  for (const d of [10, 11, 12, 13, 14]) await db.biometricPunch.create({ data: { studentId: student[0], punchedAt: T(d, 8, 58), device: "G1" } });
  for (const d of [10, 11]) await db.biometricPunch.create({ data: { studentId: student[1], punchedAt: T(d, 9, 5), device: "G1" } });
  // Cy has leave for 12 and 13 Aug.
  leaveId = (await db.leaveRequest.create({ data: { studentId: student[2], fromDate: T(12), toDate: T(13), reason: "Fever" } })).id;
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const cellsOf = async (studentId: number) => (await data.loadAttendance([sectionId], TODAY)).sections.get(sectionId)!.byStudent.get(studentId)!;

test("no manual entry: a punch means Present, no punch means Absent, and only sessions up to today count", async () => {
  const ann = await cellsOf(student[0]);
  expect(ann.cells).toHaveLength(5); // the 17th is after today
  expect(ann.stats).toMatchObject({ present: 5, absent: 0, pct: 100 });
  const bob = await cellsOf(student[1]);
  expect(bob.cells.map((c) => c.status)).toEqual(["PRESENT", "PRESENT", "ABSENT", "ABSENT", "ABSENT"]);
  expect(bob.cells[0]).toMatchObject({ source: "BIOMETRIC", device: "G1" });
  expect(bob.stats.pct).toBe(40);
  expect(bob.stats.eligible).toBe(false);
});

test("leave stays Pending until the admin and the professor of every affected course approve", async () => {
  expect((await cellsOf(student[2])).stats).toMatchObject({ leave: 0, absent: 5, pct: 0 });
  let res = await data.loadAttendance([sectionId], TODAY);
  expect(res.leaves).toHaveLength(1);
  expect(res.leaves[0]).toMatchObject({ status: "PENDING", affectedSectionIds: [sectionId] });
  await db.leaveApproval.create({ data: { leaveId, kind: "PROFESSOR", sectionId, approverId: teacherId, decision: "APPROVED" } });
  expect((await data.loadAttendance([sectionId], TODAY)).leaves[0].status).toBe("PENDING"); // admin still to decide
  await db.leaveApproval.create({ data: { leaveId, kind: "ADMIN", sectionId: null, approverId: adminId, decision: "APPROVED" } });
  res = await data.loadAttendance([sectionId], TODAY);
  expect(res.leaves[0].status).toBe("APPROVED");
  const cy = res.sections.get(sectionId)!.byStudent.get(student[2])!;
  expect(cy.cells.map((c) => c.status)).toEqual(["ABSENT", "ABSENT", "LEAVE", "LEAVE", "ABSENT"]);
  expect(cy.stats).toMatchObject({ leave: 2, absent: 3, pct: 40 });
});

test("a manual change beats the punch, is logged with old and new value, and the older entry stays", async () => {
  const bobDay12 = session[2];
  await data.recordAttendance({ sessionId: bobDay12, studentId: student[1], status: "PRESENT", reason: "Biometric failed", actorId: teacherId, today: TODAY });
  const bob = await cellsOf(student[1]);
  expect(bob.cells[2]).toMatchObject({ status: "PRESENT", source: "MANUAL", manual: { byId: teacherId, reason: "Biometric failed" } });
  expect(bob.stats.pct).toBe(60);
  // and back again: the newest manual entry wins
  await data.recordAttendance({ sessionId: bobDay12, studentId: student[1], status: "ABSENT", reason: "", actorId: teacherId, today: TODAY });
  expect((await cellsOf(student[1])).cells[2].status).toBe("ABSENT");
  expect(await db.attendanceEntry.count({ where: { sessionId: bobDay12, studentId: student[1] } })).toBe(2);
  const log = await db.changeLog.findMany({ where: { recordType: "attendance", targetUserId: student[1] }, orderBy: { id: "asc" } });
  expect(log.map((l) => [l.oldValue, l.newValue, l.reason, l.actorId, l.sectionId])).toEqual([
    ["Absent", "Present", "Biometric failed", teacherId, sectionId],
    ["Present", "Absent", null, teacherId, sectionId],
  ]);
});

test("recordAttendance refuses a no-op, a future session and someone who is not in the course", async () => {
  await expect(data.recordAttendance({ sessionId: session[0], studentId: student[0], status: "PRESENT", reason: "", actorId: teacherId, today: TODAY })).rejects.toThrow(/already/i);
  await expect(data.recordAttendance({ sessionId: session[5], studentId: student[0], status: "ABSENT", reason: "", actorId: teacherId, today: TODAY })).rejects.toThrow(/not held/i);
  await expect(data.recordAttendance({ sessionId: session[0], studentId: adminId, status: "PRESENT", reason: "", actorId: teacherId, today: TODAY })).rejects.toThrow(/not in this course/i);
});
