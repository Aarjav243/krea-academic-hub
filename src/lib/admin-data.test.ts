import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// A temp database with an admin, a second admin, a discipline with a major and a minor, one term and one section.
const dir = mkdtempSync(join(tmpdir(), "krea-admin-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let a: typeof import("./admin-data");
let cred: typeof import("./credentials");
const D = (m: number, d: number) => new Date(Date.UTC(2026, m - 1, d));
let adminId = 0, admin2Id = 0, dsId = 0, majorId = 0, minorId = 0, termId = 0, sectionId = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  a = await import("./admin-data");
  cred = await import("./credentials");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  adminId = await mk("admin");
  admin2Id = await mk("admin2");
  await db.siteRole.createMany({ data: [{ userId: adminId, kind: "ADMIN" }, { userId: admin2Id, kind: "ADMIN" }] });
  dsId = (await db.discipline.create({ data: { code: "DATA", name: "Data Science" } })).id;
  majorId = (await db.program.create({ data: { name: "Data Science", kind: "MAJOR", disciplineId: dsId } })).id;
  minorId = (await db.program.create({ data: { name: "Data Science", kind: "MINOR", disciplineId: dsId } })).id;
  termId = (await db.term.create({ data: { name: "T1", startDate: D(7, 6), endDate: D(9, 18) } })).id;
  const c = await db.course.create({ data: { code: "DATA101", title: "Intro", credits: 4, disciplineId: dsId } });
  sectionId = (await db.section.create({ data: { courseId: c.id, termId, code: "DATA101_A", letter: "A" } })).id;
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("adding a student makes the next roll number, an email, a first-program list and a log row; the demo password works", async () => {
  const u = await a.addUser({ name: "Asha Rao", role: "STUDENT", batchYear: 2024, degreeYears: 4, programIds: [majorId, minorId], actorId: adminId });
  expect(u.email).toBe("asha.rao@demo.krea-hub.test");
  const p = await db.studentProfile.findUniqueOrThrow({ where: { userId: u.id }, include: { programs: { orderBy: { position: "asc" } } } });
  expect(p.rollNo).toBe("SIASUG2024-001");
  expect(p.programs.map((x) => x.programId)).toEqual([majorId, minorId]);
  expect(await cred.checkCredentials(u.email, "krea-demo")).toBe(u.id);
  const log = await db.changeLog.findFirstOrThrow({ where: { recordType: "user", targetUserId: u.id } });
  expect(log).toMatchObject({ actorId: adminId, newValue: "Added student SIASUG2024-001" });
  const second = await a.addUser({ name: "Bela Das", role: "STUDENT", batchYear: 2024, degreeYears: 4, programIds: [], actorId: adminId });
  expect((await db.studentProfile.findUniqueOrThrow({ where: { userId: second.id } })).rollNo).toBe("SIASUG2024-002");
});

test("adding a professor makes no student profile; a taken email is refused", async () => {
  const u = await a.addUser({ name: "Dr. Chandra Iyer", role: "TEACHER", actorId: adminId });
  expect(await db.studentProfile.findUnique({ where: { userId: u.id } })).toBeNull();
  await expect(a.addUser({ name: "Someone", email: u.email, role: "TA", actorId: adminId })).rejects.toThrow("already");
  await expect(a.addUser({ name: "", role: "TA", actorId: adminId })).rejects.toThrow("name");
});

test("a student needs a batch year and degree length", async () => {
  await expect(a.addUser({ name: "No Batch", role: "STUDENT", actorId: adminId })).rejects.toThrow("batch");
});

test("removing a person: reason needed, logins stop, enrolments drop with history, nothing is deleted; restore brings the login back", async () => {
  const u = await a.addUser({ name: "Esha Nair", role: "STUDENT", batchYear: 2025, degreeYears: 3, programIds: [], actorId: adminId });
  const e = await db.enrollment.create({ data: { userId: u.id, sectionId, role: "STUDENT" } });
  await expect(a.removeUser({ userId: u.id, actorId: adminId, reason: " " })).rejects.toThrow("reason");
  await a.removeUser({ userId: u.id, actorId: adminId, reason: "Left Krea" });
  expect(await cred.checkCredentials(u.email, "krea-demo")).toBeNull();
  expect((await db.enrollment.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("DROPPED");
  expect(await db.enrollmentChange.count({ where: { enrollmentId: e.id, newStatus: "DROPPED", actorId: adminId } })).toBe(1);
  expect(await db.user.count({ where: { id: u.id } })).toBe(1); // still there
  expect(await db.changeLog.count({ where: { recordType: "user", targetUserId: u.id, newValue: "Removed", reason: "Left Krea" } })).toBe(1);
  await a.restoreUser({ userId: u.id, actorId: adminId, reason: "Came back" });
  expect(await cred.checkCredentials(u.email, "krea-demo")).toBe(u.id);
  expect((await db.enrollment.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("DROPPED"); // not silently re-enrolled
});

test("you cannot remove yourself or the last admin", async () => {
  await expect(a.removeUser({ userId: adminId, actorId: adminId, reason: "x" })).rejects.toThrow("yourself");
  await a.removeUser({ userId: admin2Id, actorId: adminId, reason: "Moved on" });
  const last = await db.user.create({ data: { email: "z@t.test", name: "Z", passwordHash: "x" } });
  await expect(a.removeUser({ userId: adminId, actorId: last.id, reason: "x" })).rejects.toThrow("last admin");
  await a.restoreUser({ userId: admin2Id, actorId: adminId, reason: "Back" });
});

test("adding staff to a section is logged, can be undone, and a student role is not allowed here", async () => {
  const t = await a.addUser({ name: "Kiran Menon", role: "TA", actorId: adminId });
  await a.enrollStaff({ userId: t.id, sectionId, role: "TA", actorId: adminId, reason: "Needs a TA" });
  const e = await db.enrollment.findUniqueOrThrow({ where: { userId_sectionId_role: { userId: t.id, sectionId, role: "TA" } } });
  expect(e.status).toBe("ACTIVE");
  await expect(a.enrollStaff({ userId: t.id, sectionId, role: "TA", actorId: adminId, reason: "again" })).rejects.toThrow("already");
  await expect(a.enrollStaff({ userId: t.id, sectionId, role: "STUDENT" as never, actorId: adminId, reason: "x" })).rejects.toThrow("role");
  await a.removeStaff({ userId: t.id, sectionId, role: "TA", actorId: adminId, reason: "Finished" });
  expect((await db.enrollment.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("DROPPED");
  expect(await db.changeLog.count({ where: { recordType: "enrollment", targetUserId: t.id } })).toBe(2);
  await a.enrollStaff({ userId: t.id, sectionId, role: "TA", actorId: adminId, reason: "Back" }); // same row again
  expect(await db.enrollment.count({ where: { userId: t.id, sectionId } })).toBe(1);
});

test("a person who is removed cannot be added to a section", async () => {
  const t = await a.addUser({ name: "Gone Person", role: "TA", actorId: adminId });
  await a.removeUser({ userId: t.id, actorId: adminId, reason: "Left" });
  await expect(a.enrollStaff({ userId: t.id, sectionId, role: "TA", actorId: adminId, reason: "x" })).rejects.toThrow("removed");
});

test("creating a course makes tags, prerequisites and sections with Krea codes, and logs it", async () => {
  const course = await a.createCourse({
    code: "DATA310", title: "Deep Learning", credits: 4, seatLimit: 35, disciplineId: dsId, crossCode: null,
    tags: [{ programId: majorId, tag: "R" }, { programId: minorId, tag: "E" }], prereqCodes: ["DATA101"],
    sections: { termId, batch: 2024, trimester: 7, count: 2 }, actorId: adminId,
  });
  const c = await db.course.findUniqueOrThrow({ where: { id: course.id }, include: { tags: true, prerequisites: { include: { requires: true } }, sections: { orderBy: { letter: "asc" } } } });
  expect(c.tags.map((t) => `${t.programId}:${t.tag}`).sort()).toEqual([`${majorId}:R`, `${minorId}:E`].sort());
  expect(c.prerequisites.map((p) => p.requires.code)).toEqual(["DATA101"]);
  expect(c.sections.map((s) => [s.code, s.letter, s.seatLimit])).toEqual([["DATA310_SIASUG 2024-28_T7_A", "A", 35], ["DATA310_SIASUG 2024-28_T7_B", "B", 35]]);
  expect(await db.changeLog.count({ where: { recordType: "course", newValue: { contains: "DATA310" } } })).toBe(1);
});

test("a course with a taken code, an unknown prerequisite or a bad value is refused, and nothing half-saved is left", async () => {
  const base = { title: "X", credits: 4, seatLimit: 40, disciplineId: dsId, crossCode: null, tags: [], prereqCodes: [], sections: null, actorId: adminId };
  await expect(a.createCourse({ ...base, code: "DATA101" })).rejects.toThrow("already");
  await expect(a.createCourse({ ...base, code: "DATA400", prereqCodes: ["NOPE999"] })).rejects.toThrow("NOPE999");
  expect(await db.course.count({ where: { code: "DATA400" } })).toBe(0);
  await expect(a.createCourse({ ...base, code: "bad" })).rejects.toThrow("code");
});

test("terms: created, logged, overlap refused; disciplines get a major and a minor", async () => {
  await a.createTerm({ name: "T2", start: D(10, 5), end: D(12, 18), actorId: adminId });
  await expect(a.createTerm({ name: "T3", start: D(12, 1), end: D(12, 30), actorId: adminId })).rejects.toThrow("overlap");
  await expect(a.createTerm({ name: "T2", start: D(1, 5), end: D(2, 18), actorId: adminId })).rejects.toThrow("already");
  expect(await db.changeLog.count({ where: { recordType: "term" } })).toBe(1);
  const d = await a.createDiscipline({ code: "LING", name: "Linguistics", actorId: adminId });
  expect(await db.program.findMany({ where: { disciplineId: d.id }, orderBy: { kind: "asc" } })).toMatchObject([{ kind: "MAJOR", name: "Linguistics" }, { kind: "MINOR", name: "Linguistics" }]);
  await expect(a.createDiscipline({ code: "LING", name: "Other", actorId: adminId })).rejects.toThrow("already");
});

// 6.4: the admin edits a score, an attendance mark and a final grade through the same functions the professor uses, so each edit is logged with the admin's name.
test("admin edits of a score, attendance and final grade add history rows and log rows under the admin", async () => {
  const stu = await a.addUser({ name: "Hari Om", role: "STUDENT", batchYear: 2024, degreeYears: 4, programIds: [], actorId: adminId });
  await db.enrollment.create({ data: { userId: stu.id, sectionId, role: "STUDENT" } });
  const asg = await db.assignment.create({ data: { sectionId, title: "Essay", points: 10, published: true } });
  const grading = await import("./grading-data");
  await grading.saveGrade({ sectionId, assignmentId: asg.id, studentId: stu.id, graderId: adminId, score: 6, reason: "" });
  await expect(grading.saveGrade({ sectionId, assignmentId: asg.id, studentId: stu.id, graderId: adminId, score: 8, reason: "" })).rejects.toThrow("reason");
  await grading.saveGrade({ sectionId, assignmentId: asg.id, studentId: stu.id, graderId: adminId, score: 8, reason: "Re-marked" });
  expect(await db.gradeEntry.count({ where: { graderId: adminId } })).toBe(2); // old score kept
  expect(await db.changeLog.count({ where: { actorId: adminId, recordType: "grade", targetUserId: stu.id } })).toBe(2);

  const slot = await db.timetableSlot.create({ data: { sectionId, dayOfWeek: 1, startTime: "09:00", endTime: "10:30", room: "R1" } });
  const day = D(7, 13);
  const session = await db.classSession.create({ data: { sectionId, slotId: slot.id, date: day, startsAt: new Date(day.getTime() + 9 * 3600e3), endsAt: new Date(day.getTime() + 10.5 * 3600e3), room: "R1" } });
  const attendance = await import("./attendance-data");
  await attendance.recordAttendance({ sessionId: session.id, studentId: stu.id, status: "PRESENT", reason: "Biometric failed", actorId: adminId, today: D(8, 1) });
  expect(await db.attendanceEntry.count({ where: { studentId: stu.id, markedById: adminId } })).toBe(1);
  expect(await db.changeLog.count({ where: { actorId: adminId, recordType: "attendance", targetUserId: stu.id, reason: "Biometric failed" } })).toBe(1);

  const finals = await import("./final-grade-data");
  await finals.submitFinalGrades({ sectionId, actorId: adminId, rows: [{ studentId: stu.id, letter: "B", trajectory: "PROFICIENT" }], reason: "" });
  await expect(finals.submitFinalGrades({ sectionId, actorId: adminId, rows: [{ studentId: stu.id, letter: "A", trajectory: "PROFICIENT" }], reason: "" })).rejects.toThrow("reason");
  await finals.submitFinalGrades({ sectionId, actorId: adminId, rows: [{ studentId: stu.id, letter: "A", trajectory: "PROFICIENT" }], reason: "Appeal upheld" });
  expect(await db.finalGradeEntry.count({ where: { setById: adminId } })).toBe(2);
  expect(await db.changeLog.count({ where: { actorId: adminId, recordType: "final_grade", targetUserId: stu.id } })).toBe(2);
});

test("editing a term: new name and dates are saved and logged; overlap, a taken name and a class outside the new dates are refused", async () => {
  const E = (m: number, d: number) => new Date(Date.UTC(2027, m - 1, d));
  const t = await a.createTerm({ name: "E1", start: E(1, 5), end: E(3, 30), actorId: adminId });
  await a.editTerm({ id: t.id, name: "E1 renamed", start: E(1, 5), end: E(4, 2), actorId: adminId }); // own dates do not count as overlap
  expect(await db.term.findUniqueOrThrow({ where: { id: t.id } })).toMatchObject({ name: "E1 renamed", endDate: E(4, 2) });
  expect(await db.changeLog.count({ where: { recordType: "term", actorId: adminId, newValue: { contains: "E1 renamed" }, oldValue: { contains: "E1" } } })).toBe(1);
  await expect(a.editTerm({ id: t.id, name: "E1 renamed", start: D(9, 1), end: D(10, 1), actorId: adminId })).rejects.toThrow("overlap");
  await expect(a.editTerm({ id: t.id, name: "T1", start: E(1, 5), end: E(4, 2), actorId: adminId })).rejects.toThrow("already");
  expect((await db.term.findUniqueOrThrow({ where: { id: t.id } })).name).toBe("E1 renamed"); // refused edits changed nothing

  const t2 = await a.createTerm({ name: "E2", start: E(5, 3), end: E(6, 30), actorId: adminId });
  const sec = await db.section.create({ data: { courseId: (await db.course.findFirstOrThrow()).id, termId: t2.id, code: "E2_SEC", letter: "Z" } });
  const slot = await db.timetableSlot.create({ data: { sectionId: sec.id, dayOfWeek: 1, startTime: "09:00", endTime: "10:00", room: "R2" } });
  await db.classSession.create({ data: { sectionId: sec.id, slotId: slot.id, date: E(5, 10), startsAt: E(5, 10), endsAt: E(5, 10), room: "R2" } });
  await expect(a.editTerm({ id: t2.id, name: "E2", start: E(5, 3), end: E(5, 1), actorId: adminId })).rejects.toThrow("before"); // end before start
  await expect(a.editTerm({ id: t2.id, name: "E2", start: E(5, 12), end: E(6, 30), actorId: adminId })).rejects.toThrow("class");
  await a.editTerm({ id: t2.id, name: "E2", start: E(5, 3), end: E(7, 30), actorId: adminId }); // longer is fine
});

test("editing a discipline: the name changes with its programs, the code stays, and a taken name is refused", async () => {
  const d = await a.createDiscipline({ code: "HIST", name: "History", actorId: adminId });
  await expect(a.editDiscipline({ id: d.id, name: "Data Science", actorId: adminId })).rejects.toThrow("already");
  await expect(a.editDiscipline({ id: d.id, name: " ", actorId: adminId })).rejects.toThrow("name");
  await a.editDiscipline({ id: d.id, name: "World History", actorId: adminId });
  expect(await db.discipline.findUniqueOrThrow({ where: { id: d.id } })).toMatchObject({ code: "HIST", name: "World History" });
  expect((await db.program.findMany({ where: { disciplineId: d.id } })).map((p) => p.name)).toEqual(["World History", "World History"]);
  expect(await db.changeLog.count({ where: { recordType: "discipline", oldValue: "History", newValue: "World History" } })).toBe(1);
});
