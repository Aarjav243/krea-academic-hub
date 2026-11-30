import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "krea-final-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let fg: typeof import("./final-grade-data");
let sectionId = 0, otherSectionId = 0, teacherId = 0;
const student: number[] = [];

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  fg = await import("./final-grade-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  teacherId = await mk("teacher");
  for (const n of ["ann", "bob"]) student.push(await mk(n));
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 6, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  sectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  otherSectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  await db.enrollment.create({ data: { userId: teacherId, sectionId, role: "TEACHER" } });
  for (const s of student) await db.enrollment.create({ data: { userId: s, sectionId, role: "STUDENT" } });
  await db.enrollment.create({ data: { userId: student[0], sectionId: otherSectionId, role: "STUDENT" } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const save = (rows: { studentId: number; letter: string; trajectory: string }[], reason = "") => fg.submitFinalGrades({ sectionId, actorId: teacherId, rows: rows as never, reason });
const latest = async (studentId: number) =>
  (await db.finalGradeEntry.findFirst({ where: { enrollment: { userId: studentId, sectionId } }, orderBy: { id: "desc" } }));

test("a bad letter, a bad trajectory or a stranger saves nothing", async () => {
  await expect(save([{ studentId: student[0], letter: "Z", trajectory: "EXCELLENT" }, { studentId: student[1], letter: "A", trajectory: "EXCELLENT" }])).rejects.toThrow("Unknown grade");
  await expect(save([{ studentId: student[0], letter: "A", trajectory: "GREAT" }])).rejects.toThrow("trajectory");
  await expect(save([{ studentId: teacherId, letter: "A", trajectory: "EXCELLENT" }])).rejects.toThrow("not a student");
  expect(await db.finalGradeEntry.count()).toBe(0); // the good row in the first call was not saved either
});

test("submitting adds a grade and a change-log row for each student", async () => {
  const r = await save([{ studentId: student[0], letter: "A", trajectory: "EXCELLENT" }, { studentId: student[1], letter: "B+", trajectory: "PROFICIENT" }]);
  expect(r.saved).toBe(2);
  expect((await latest(student[0]))?.letter).toBe("A");
  const log = await db.changeLog.findMany({ where: { recordType: "final_grade", sectionId }, orderBy: { id: "asc" } });
  expect(log.map((l) => l.newValue)).toEqual(["A / EXCELLENT", "B+ / PROFICIENT"]);
  expect(log[0].oldValue).toBeNull();
  expect(log[0].actorId).toBe(teacherId);
});

test("saving the same grades again changes nothing", async () => {
  const r = await save([{ studentId: student[0], letter: "A", trajectory: "EXCELLENT" }]);
  expect(r.saved).toBe(0);
  expect(await db.finalGradeEntry.count()).toBe(2);
});

test("changing a grade needs a reason, keeps the old row, and never touches another section", async () => {
  await expect(save([{ studentId: student[0], letter: "A-", trajectory: "EXCELLENT" }])).rejects.toThrow("reason");
  expect((await save([{ studentId: student[0], letter: "A-", trajectory: "EXCELLENT" }], "Re-marked paper")).saved).toBe(1);
  expect((await latest(student[0]))?.letter).toBe("A-");
  expect(await db.finalGradeEntry.count({ where: { enrollment: { userId: student[0], sectionId } } })).toBe(2); // the old A stays
  const log = await db.changeLog.findFirst({ where: { recordType: "final_grade", targetUserId: student[0] }, orderBy: { id: "desc" } });
  expect(log).toMatchObject({ oldValue: "A / EXCELLENT", newValue: "A- / EXCELLENT", reason: "Re-marked paper" });
  expect(await db.finalGradeEntry.count({ where: { enrollment: { sectionId: otherSectionId } } })).toBe(0);
});

test("a student who dropped the course cannot be given a final grade", async () => {
  const dropped = (await db.user.create({ data: { email: "dropped@t.test", name: "dropped", passwordHash: "x" } })).id;
  await db.enrollment.create({ data: { userId: dropped, sectionId, role: "STUDENT", status: "DROPPED" } });
  const before = await db.finalGradeEntry.count();
  await expect(save([{ studentId: dropped, letter: "A", trajectory: "EXCELLENT" }])).rejects.toThrow("not a student");
  expect(await db.finalGradeEntry.count()).toBe(before);
});
