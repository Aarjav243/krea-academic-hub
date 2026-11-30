import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "krea-assign-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let a: typeof import("./assignment-data");
const T = (day: number, h = 0) => new Date(Date.UTC(2026, 7, day, h));
let sectionId = 0, teacherId = 0;
const student: number[] = [];

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  a = await import("./assignment-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  teacherId = await mk("teacher");
  for (const n of ["ann", "bob"]) student.push(await mk(n));
  const term = await db.term.create({ data: { name: "T", startDate: T(1), endDate: T(30) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  sectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  await db.enrollment.create({ data: { userId: teacherId, sectionId, role: "TEACHER" } });
  for (const s of student) await db.enrollment.create({ data: { userId: s, sectionId, role: "STUDENT" } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const fields = { title: "Assignment 3", bodyHtml: "<p>Do it</p>", points: 10, submissionTypes: ["file", "text"], allowedAttempts: 2, dueAt: T(20), availableFrom: null, availableUntil: null };
const notes = (userId: number) => db.notification.count({ where: { userId, kind: "new_assignment" } });

test("publishing tells every student; a draft and a plain re-save tell nobody; Notify tells them again", async () => {
  const draft = await a.saveAssignment({ sectionId, actorId: teacherId, fields, overrides: [], publish: false, notify: false });
  expect(await notes(student[0])).toBe(0);
  await a.saveAssignment({ sectionId, id: draft.id, actorId: teacherId, fields, overrides: [], publish: true, notify: false });
  expect(await notes(student[0])).toBe(1);
  expect(await notes(student[1])).toBe(1);
  expect(await notes(teacherId)).toBe(0);
  await a.saveAssignment({ sectionId, id: draft.id, actorId: teacherId, fields: { ...fields, points: 12 }, overrides: [], publish: true, notify: false });
  expect(await notes(student[0])).toBe(1);
  await a.saveAssignment({ sectionId, id: draft.id, actorId: teacherId, fields, overrides: [], publish: true, notify: true });
  expect(await notes(student[0])).toBe(2);
});

test("saving replaces the overrides; a teacher cannot save into a section that does not own the assignment", async () => {
  const x = await a.saveAssignment({ sectionId, actorId: teacherId, fields, overrides: [{ userId: student[0], groupId: null, dueAt: T(25), availableFrom: null, availableUntil: null }], publish: true, notify: false });
  expect(await db.assignmentOverride.count({ where: { assignmentId: x.id } })).toBe(1);
  await a.saveAssignment({ sectionId, id: x.id, actorId: teacherId, fields, overrides: [], publish: true, notify: false });
  expect(await db.assignmentOverride.count({ where: { assignmentId: x.id } })).toBe(0);
  await expect(a.saveAssignment({ sectionId: sectionId + 99, id: x.id, actorId: teacherId, fields, overrides: [], publish: true, notify: false })).rejects.toThrow("not found");
  await expect(a.saveAssignment({ sectionId, actorId: teacherId, fields: { ...fields, title: " " }, overrides: [], publish: true, notify: false })).rejects.toThrow("title");
  await expect(a.saveAssignment({ sectionId, actorId: teacherId, fields: { ...fields, points: -1 }, overrides: [], publish: true, notify: false })).rejects.toThrow("Points");
});

test("submitting: attempts count up, the limit holds, and the override date is used for lateness", async () => {
  const x = await a.saveAssignment({ sectionId, actorId: teacherId, fields: { ...fields, allowedAttempts: 2 }, overrides: [{ userId: student[0], groupId: null, dueAt: T(25), availableFrom: null, availableUntil: null }], publish: true, notify: false });
  const go = (userId: number, now: Date, more: object = {}) => a.submitWork({ assignmentId: x.id, userId, now, bodyText: "<p>my answer</p>", ...more });

  await expect(go(student[1], T(10), { bodyText: "<p> </p>" })).rejects.toThrow("Add your work");
  await expect(go(student[1], T(10), { bodyText: null, url: "https://x.test" })).rejects.toThrow("not allowed"); // url is not an allowed type here
  expect((await go(student[1], T(10))).attempt).toBe(1);
  expect((await go(student[1], T(11))).attempt).toBe(2);
  await expect(go(student[1], T(12))).rejects.toThrow("attempts");

  // ann's own deadline is 25 Aug, so 22 Aug is on time for her and late for bob
  await go(student[0], T(22));
  const sub = (u: number) => db.submission.findFirstOrThrow({ where: { assignmentId: x.id, userId: u } });
  expect((await sub(student[0])).status).toBe("submitted");
  expect((await sub(student[0])).submittedAt).toEqual(T(22));
  await expect(a.submitWork({ assignmentId: x.id, userId: teacherId, now: T(10), bodyText: "x" })).rejects.toThrow("not a student");
});

test("a new attempt after grading puts the submission back to 'submitted' and keeps the old score", async () => {
  const x = await a.saveAssignment({ sectionId, actorId: teacherId, fields: { ...fields, allowedAttempts: null }, overrides: [], publish: true, notify: false });
  await a.submitWork({ assignmentId: x.id, userId: student[0], now: T(10), bodyText: "v1" });
  const s = await db.submission.findFirstOrThrow({ where: { assignmentId: x.id, userId: student[0] } });
  await db.gradeEntry.create({ data: { submissionId: s.id, score: 7, graderId: teacherId } });
  await db.submission.update({ where: { id: s.id }, data: { status: "graded" } });
  await a.submitWork({ assignmentId: x.id, userId: student[0], now: T(11), bodyText: "v2" });
  expect((await db.submission.findUniqueOrThrow({ where: { id: s.id } })).status).toBe("submitted");
  expect(await db.gradeEntry.count({ where: { submissionId: s.id } })).toBe(1);
});
