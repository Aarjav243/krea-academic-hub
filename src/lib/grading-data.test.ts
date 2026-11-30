import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "krea-grading-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let g: typeof import("./grading-data");
const T = (day: number) => new Date(Date.UTC(2026, 7, day));
let sectionId = 0, otherSectionId = 0, teacherId = 0, assignmentId = 0, otherAssignmentId = 0, outsiderId = 0;
const student: number[] = [];

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  g = await import("./grading-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  teacherId = await mk("teacher");
  outsiderId = await mk("outsider");
  for (const n of ["ann", "bob", "cy", "di"]) student.push(await mk(n));
  const term = await db.term.create({ data: { name: "T", startDate: T(1), endDate: T(30) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  sectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  otherSectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  await db.enrollment.create({ data: { userId: teacherId, sectionId, role: "TEACHER" } });
  for (const s of student) await db.enrollment.create({ data: { userId: s, sectionId, role: "STUDENT" } });
  assignmentId = (await db.assignment.create({ data: { sectionId, title: "Assignment 3", points: 10, published: true } })).id;
  otherAssignmentId = (await db.assignment.create({ data: { sectionId: otherSectionId, title: "Elsewhere", points: 10, published: true } })).id;
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const grade = (studentId: number, score: number, reason = "", more: object = {}) => g.saveGrade({ sectionId, assignmentId, studentId, graderId: teacherId, score, reason, ...more });
const entries = (studentId: number) => db.gradeEntry.findMany({ where: { submission: { assignmentId, userId: studentId } }, orderBy: { id: "asc" } });
const logs = (studentId: number) => db.changeLog.findMany({ where: { recordType: "grade", targetUserId: studentId, sectionId }, orderBy: { id: "asc" } });

test("the first grade adds a score, a log row and a notification, and marks the work graded (even with no hand-in)", async () => {
  const r = await grade(student[0], 8);
  expect(r.saved).toBe(true);
  expect((await entries(student[0])).map((e) => e.score)).toEqual([8]);
  const log = await logs(student[0]);
  expect(log).toHaveLength(1);
  expect(log[0]).toMatchObject({ actorId: teacherId, oldValue: null, newValue: "Assignment 3: 8", reason: null });
  expect((await db.submission.findFirstOrThrow({ where: { assignmentId, userId: student[0] } })).status).toBe("graded");
  const notes = await db.notification.findMany({ where: { userId: student[0], kind: "graded" } });
  expect(notes).toHaveLength(1);
  expect(notes[0].link).toBe(`/courses/${sectionId}/assignments/${assignmentId}`);
  expect(await db.notification.count({ where: { userId: student[1] } })).toBe(0);
});

test("changing a score needs a reason, adds a new row, and never touches the old one", async () => {
  await expect(grade(student[0], 9)).rejects.toThrow("reason");
  expect(await entries(student[0])).toHaveLength(1);

  await grade(student[0], 9, "Second question was right");
  const e = await entries(student[0]);
  expect(e.map((x) => x.score)).toEqual([8, 9]); // the first row is still there
  const log = await logs(student[0]);
  expect(log.map((l) => [l.oldValue, l.newValue, l.reason])).toEqual([[null, "Assignment 3: 8", null], ["Assignment 3: 8", "Assignment 3: 9", "Second question was right"]]);
  expect(await db.notification.count({ where: { userId: student[0], kind: "graded" } })).toBe(2);
});

test("saving the same score again changes nothing", async () => {
  const r = await grade(student[0], 9);
  expect(r.saved).toBe(false);
  expect(await entries(student[0])).toHaveLength(2);
  expect(await logs(student[0])).toHaveLength(2);
});

test("bad scores and wrong people are refused, and nothing is saved", async () => {
  await expect(grade(student[1], -1)).rejects.toThrow("score");
  await expect(grade(student[1], Number.NaN)).rejects.toThrow("score");
  await expect(grade(teacherId, 5)).rejects.toThrow("not a student");
  await expect(grade(outsiderId, 5)).rejects.toThrow("not a student");
  await expect(grade(student[1], 5, "", { assignmentId: otherAssignmentId })).rejects.toThrow("not found");
  expect(await entries(student[1])).toHaveLength(0);
  expect(await logs(student[1])).toHaveLength(0);
});

test("a score above the assignment's points is refused, the maximum is fine", async () => {
  await expect(grade(student[2], 10.5)).rejects.toThrow("more than");
  expect(await entries(student[2])).toHaveLength(0);
  expect((await grade(student[2], 10)).saved).toBe(true);
});

test("two first grades at the same moment: only one is saved, the other needs a reason", async () => {
  const r = await Promise.allSettled([grade(student[3], 6), grade(student[3], 7)]);
  expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect(await entries(student[3])).toHaveLength(1);
  expect(await logs(student[3])).toHaveLength(1);
});

test("a comment is kept, blank ones are refused, and only a student of the course can be commented on", async () => {
  const c = await g.addComment({ sectionId, assignmentId, studentId: student[1], authorId: teacherId, body: "  Good start  ", fileId: null });
  expect(c.body).toBe("Good start");
  await expect(g.addComment({ sectionId, assignmentId, studentId: student[1], authorId: teacherId, body: "  ", fileId: null })).rejects.toThrow("Write a comment");
  await expect(g.addComment({ sectionId, assignmentId, studentId: outsiderId, authorId: teacherId, body: "hi", fileId: null })).rejects.toThrow("not a student");
  expect(await db.submissionComment.count({ where: { submission: { assignmentId, userId: student[1] } } })).toBe(1);
  expect((await db.submission.findFirstOrThrow({ where: { assignmentId, userId: student[1] } })).status).toBe("unsubmitted"); // commenting does not grade
});

test("a stored score with extra decimals counts as the same as its 2-decimal form (the seed has some)", async () => {
  await grade(student[1], 1);
  const sub = await db.submission.findFirstOrThrow({ where: { assignmentId, userId: student[1] } });
  await db.gradeEntry.create({ data: { submissionId: sub.id, score: 9.170216345810331, graderId: teacherId } });
  expect((await grade(student[1], 9.17)).saved).toBe(false);
  expect(await entries(student[1])).toHaveLength(2);
});
