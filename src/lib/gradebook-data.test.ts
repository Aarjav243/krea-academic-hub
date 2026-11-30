import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// One section, a teacher, two students with roll numbers, two groups, two published assignments and one draft.
const dir = mkdtempSync(join(tmpdir(), "krea-gradebook-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let g: typeof import("./gradebook-data");
let saveGrade: typeof import("./grading-data").saveGrade;
let myWork: typeof import("./work-data").myWork;
let s1 = 0, teacher = 0, ann = 0, bob = 0, quiz = 0, essay = 0, draft = 0, g1 = 0, g2 = 0, otherGroup = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  g = await import("./gradebook-data");
  saveGrade = (await import("./grading-data")).saveGrade;
  myWork = (await import("./work-data")).myWork;
  const mk = async (name: string, roll?: string) => {
    const u = await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } });
    if (roll) await db.studentProfile.create({ data: { userId: u.id, rollNo: roll, batchYear: 2024, degreeYears: 4 } });
    return u.id;
  };
  [teacher, ann, bob] = [await mk("teacher"), await mk("ann", "R1"), await mk("bob", "R2")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  const s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  await db.enrollment.createMany({ data: [{ userId: teacher, sectionId: s1, role: "TEACHER" }, { userId: ann, sectionId: s1, role: "STUDENT" }, { userId: bob, sectionId: s1, role: "STUDENT" }] });
  g1 = (await db.assignmentGroup.create({ data: { sectionId: s1, name: "Quizzes", position: 0 } })).id;
  g2 = (await db.assignmentGroup.create({ data: { sectionId: s1, name: "Essays", position: 1 } })).id;
  otherGroup = (await db.assignmentGroup.create({ data: { sectionId: s2, name: "Elsewhere", position: 0 } })).id;
  const mkA = async (title: string, groupId: number, published: boolean) => (await db.assignment.create({ data: { sectionId: s1, groupId, title, points: 10, published } })).id;
  quiz = await mkA("Quiz 1", g1, true);
  essay = await mkA("Essay", g2, true);
  draft = await mkA("Draft", g2, false);
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const entries = (userId: number, assignmentId: number) => db.gradeEntry.findMany({ where: { submission: { userId, assignmentId } }, orderBy: { id: "asc" } });
const file = (rows: string[][]) => rows.map((r) => r.join(",")).join("\n");

test("a grade file saves scores with the reason 'CSV import', and each one is logged", async () => {
  const out = await g.importGrades({ sectionId: s1, graderId: teacher, text: file([["Student", "Roll no", `Quiz 1 [${quiz}]`, `Essay [${essay}]`], ["Ann", "R1", "9", ""], ["Bob", "R2", "4", "7.5"]]) });
  expect(out).toEqual({ saved: 3, errors: [] });
  expect((await entries(ann, quiz)).map((e) => e.score)).toEqual([9]);
  expect((await entries(bob, essay)).map((e) => e.score)).toEqual([7.5]);
  const log = await db.changeLog.findMany({ where: { sectionId: s1, recordType: "grade", targetUserId: bob } });
  expect(log.length).toBe(2);
});

test("importing a new score over an old one adds a row and keeps the old one; the same score adds nothing", async () => {
  const out = await g.importGrades({ sectionId: s1, graderId: teacher, text: file([["Student", "Roll no", `Quiz 1 [${quiz}]`], ["Ann", "R1", "6"], ["Bob", "R2", "4"]]) });
  expect(out.saved).toBe(1);
  expect((await entries(ann, quiz)).map((e) => e.score)).toEqual([9, 6]);
  expect((await entries(bob, quiz)).length).toBe(1);
  expect((await db.changeLog.findFirstOrThrow({ where: { targetUserId: ann, newValue: "Quiz 1: 6" } })).reason).toBe("CSV import");
});

test("a grade file with one bad cell, or a draft assignment column, saves nothing", async () => {
  const before = await db.gradeEntry.count();
  const bad = await g.importGrades({ sectionId: s1, graderId: teacher, text: file([["Student", "Roll no", `Quiz 1 [${quiz}]`], ["Ann", "R1", "1"], ["Bob", "R2", "x"]]) });
  expect(bad).toMatchObject({ saved: 0, errors: [expect.stringContaining("x")] });
  const unpublished = await g.importGrades({ sectionId: s1, graderId: teacher, text: file([["Student", "Roll no", `Draft [${draft}]`], ["Ann", "R1", "1"]]) });
  expect(unpublished.saved).toBe(0);
  expect(unpublished.errors[0]).toContain(String(draft));
  expect(await db.gradeEntry.count()).toBe(before);
});

test("group weights and the weighting switch are saved and logged; a bad weight or a foreign group changes nothing", async () => {
  await g.saveGradebookSettings({ sectionId: s1, actorId: teacher, weighted: true, weights: { [g1]: 30, [g2]: 70 } });
  expect((await db.assignmentGroup.findMany({ where: { sectionId: s1 }, orderBy: { position: "asc" } })).map((x) => x.weight)).toEqual([30, 70]);
  expect(JSON.parse((await db.section.findUniqueOrThrow({ where: { id: s1 } })).settingsJson).weightGroups).toBe(true);
  expect(await db.changeLog.count({ where: { sectionId: s1, recordType: "settings" } })).toBe(1);
  await expect(g.saveGradebookSettings({ sectionId: s1, actorId: teacher, weighted: true, weights: { [g1]: 150, [g2]: 0 } })).rejects.toThrow("0 and 100");
  await expect(g.saveGradebookSettings({ sectionId: s1, actorId: teacher, weighted: true, weights: { [otherGroup]: 10 } })).rejects.toThrow("group");
  expect((await db.assignmentGroup.findFirstOrThrow({ where: { id: g1 } })).weight).toBe(30);
});

test("a group can ignore its lowest scores: saved and logged; a bad number or a foreign group changes nothing", async () => {
  await g.saveGradebookSettings({ sectionId: s1, actorId: teacher, weighted: false, weights: {}, drops: { [g1]: 1 } });
  expect((await db.assignmentGroup.findFirstOrThrow({ where: { id: g1 } })).dropLowest).toBe(1);
  expect((await db.assignmentGroup.findFirstOrThrow({ where: { id: g2 } })).dropLowest).toBe(0); // others stay off
  expect(await db.changeLog.findFirst({ where: { sectionId: s1, recordType: "settings", newValue: { contains: "drop 1" } } })).not.toBeNull();
  await expect(g.saveGradebookSettings({ sectionId: s1, actorId: teacher, weighted: false, weights: {}, drops: { [g1]: -1 } })).rejects.toThrow("whole number");
  await expect(g.saveGradebookSettings({ sectionId: s1, actorId: teacher, weighted: false, weights: {}, drops: { [g1]: 1.5 } })).rejects.toThrow("whole number");
  await expect(g.saveGradebookSettings({ sectionId: s1, actorId: teacher, weighted: false, weights: {}, drops: { [otherGroup]: 1 } })).rejects.toThrow("group");
  expect((await db.assignmentGroup.findFirstOrThrow({ where: { id: g1 } })).dropLowest).toBe(1);
});

test("a Participation column is one published no-hand-in assignment, graded through saveGrade (history and log kept)", async () => {
  const p = await g.addParticipation({ sectionId: s1, actorId: teacher, points: 10 });
  const row = await db.assignment.findUniqueOrThrow({ where: { id: p.id } });
  expect(row).toMatchObject({ title: "Participation", points: 10, published: true, submissionTypes: "none", dueAt: null });
  expect(await db.assignmentGroup.findFirstOrThrow({ where: { id: row.groupId! } })).toMatchObject({ name: "Participation", weight: 0, sectionId: s1 });
  await expect(g.addParticipation({ sectionId: s1, actorId: teacher, points: 5 })).rejects.toThrow("already");
  await expect(g.addParticipation({ sectionId: s1, actorId: teacher, points: 0 })).rejects.toThrow("points");

  // a student has nothing to hand in, so it is not "work to do" until a mark exists; after that it counts like any grade
  const now = new Date(Date.UTC(2026, 7, 26));
  expect((await myWork(ann, [s1], now)).some((i) => i.id === p.id)).toBe(false);
  await saveGrade({ sectionId: s1, assignmentId: p.id, studentId: ann, graderId: teacher, score: 8, reason: "" });
  await expect(saveGrade({ sectionId: s1, assignmentId: p.id, studentId: ann, graderId: teacher, score: 9, reason: "" })).rejects.toThrow("reason");
  await saveGrade({ sectionId: s1, assignmentId: p.id, studentId: ann, graderId: teacher, score: 9, reason: "Spoke well" });
  expect((await entries(ann, p.id)).map((e) => e.score)).toEqual([8, 9]);
  expect(await db.changeLog.count({ where: { sectionId: s1, recordType: "grade", targetUserId: ann, newValue: { startsWith: "Participation" } } })).toBe(2);
  expect((await myWork(ann, [s1], now)).find((i) => i.id === p.id)).toMatchObject({ state: "graded", score: 9 });
  expect((await myWork(bob, [s1], now)).some((i) => i.id === p.id)).toBe(false);
});
