import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// One section with a teacher and a student; a second section for "a rubric from another course".
const dir = mkdtempSync(join(tmpdir(), "krea-rubric-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let r: typeof import("./rubrics-data");
let assign: typeof import("./assignment-data");
let s1 = 0, s2 = 0, teacher = 0, ann = 0, outsider = 0;
const crit = (description: string, points: number, id?: number) => ({ id: id ?? null, description, points, ratings: [{ points, description: "Full" }, { points: 0, description: "None" }] });
const essay = () => r.saveRubric({ sectionId: s1, actorId: teacher, title: "Essay", criteria: [crit("Thesis", 4), crit("Evidence", 6)] });
const newAssignment = (o: { rubricId?: number | null; rubricForGrading?: boolean; points?: number } = {}) =>
  assign.saveAssignment({ sectionId: s1, actorId: teacher, publish: true, notify: false, overrides: [], fields: { title: `A${Math.random()}`, bodyHtml: "", points: o.points ?? 10, submissionTypes: ["file"], allowedAttempts: null, dueAt: null, availableFrom: null, availableUntil: null, rubricId: o.rubricId, rubricForGrading: o.rubricForGrading } });
const assess = (assignmentId: number, scores: Record<number, number>, reason = "", studentId = ann) => r.saveRubricAssessment({ sectionId: s1, assignmentId, studentId, graderId: teacher, scores, comments: {}, reason });
const crits = async (rubricId: number) => (await db.rubricCriterion.findMany({ where: { rubricId }, orderBy: { position: "asc" } }));

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  r = await import("./rubrics-data");
  assign = await import("./assignment-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [teacher, ann, outsider] = [await mk("teacher"), await mk("ann"), await mk("outsider")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  await db.enrollment.create({ data: { userId: teacher, sectionId: s1, role: "TEACHER" } });
  await db.enrollment.create({ data: { userId: ann, sectionId: s1, role: "STUDENT" } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a rubric is saved with its criteria in order; a bad one is refused and nothing is written", async () => {
  await expect(r.saveRubric({ sectionId: s1, actorId: teacher, title: " ", criteria: [crit("Thesis", 4)] })).rejects.toThrow("title");
  expect(await db.rubric.count()).toBe(0);
  const id = await essay();
  expect((await crits(id)).map((c) => [c.description, c.points])).toEqual([["Thesis", 4], ["Evidence", 6]]);
  expect(await db.changeLog.count({ where: { recordType: "rubric", sectionId: s1 } })).toBe(1);
});

test("editing keeps the criteria that stay (same id), adds new ones and drops removed ones", async () => {
  const id = await essay();
  const [thesis, evidence] = await crits(id);
  await r.saveRubric({ sectionId: s1, id, actorId: teacher, title: "Essay v2", criteria: [crit("Evidence (renamed)", 8, evidence.id), crit("Style", 2)] });
  const after = await crits(id);
  expect(after.map((c) => c.description)).toEqual(["Evidence (renamed)", "Style"]);
  expect(after[0].id).toBe(evidence.id);
  expect(after.some((c) => c.id === thesis.id)).toBe(false);
  expect((await db.rubric.findUniqueOrThrow({ where: { id } })).title).toBe("Essay v2");
});

test("a rubric can be attached only from the same course section", async () => {
  const other = await r.saveRubric({ sectionId: s2, actorId: teacher, title: "Other", criteria: [crit("X", 1)] });
  await expect(newAssignment({ rubricId: other })).rejects.toThrow("rubric");
});

test("grading with a rubric that sets the score: grade = scaled total, one assessment row, newest wins, a change needs a reason", async () => {
  const rub = await essay();
  const [thesis, evidence] = await crits(rub);
  const a = await newAssignment({ rubricId: rub, rubricForGrading: true, points: 20 }); // rubric is 10 points, assignment 20
  await assess(a.id, { [thesis.id]: 4, [evidence.id]: 3 });
  const sub = await db.submission.findFirstOrThrow({ where: { assignmentId: a.id, userId: ann } });
  expect((await db.gradeEntry.findMany({ where: { submissionId: sub.id } })).map((g) => g.score)).toEqual([14]);
  await expect(assess(a.id, { [thesis.id]: 4, [evidence.id]: 6 })).rejects.toThrow("reason");
  expect(await db.rubricAssessment.count({ where: { submissionId: sub.id } })).toBe(1); // refused: nothing was written
  await assess(a.id, { [thesis.id]: 4, [evidence.id]: 6 }, "Re-read the essay");
  const latest = await r.latestAssessment(sub.id);
  expect(latest?.scores).toEqual({ [thesis.id]: 4, [evidence.id]: 6 });
  expect((await db.gradeEntry.findFirstOrThrow({ where: { submissionId: sub.id }, orderBy: { id: "desc" } })).score).toBe(20);
});

test("a rubric that is only a guide leaves the score alone", async () => {
  const rub = await essay();
  const [thesis] = await crits(rub);
  const a = await newAssignment({ rubricId: rub, rubricForGrading: false });
  await assess(a.id, { [thesis.id]: 2 });
  const sub = await db.submission.findFirstOrThrow({ where: { assignmentId: a.id, userId: ann } });
  expect(await db.gradeEntry.count({ where: { submissionId: sub.id } })).toBe(0);
  expect(await db.rubricAssessment.count({ where: { submissionId: sub.id } })).toBe(1);
});

test("assessing needs a rubric on the assignment, a student of the course, and valid points", async () => {
  const plain = await newAssignment();
  await expect(assess(plain.id, { 1: 1 })).rejects.toThrow("no rubric");
  const rub = await essay();
  const [thesis] = await crits(rub);
  const a = await newAssignment({ rubricId: rub });
  await expect(assess(a.id, { [thesis.id]: 4 }, "", outsider)).rejects.toThrow("student");
  await expect(assess(a.id, { [thesis.id]: 99 })).rejects.toThrow("0 to 4");
});

test("a rubric that was used to assess work cannot be deleted; an unused one can, and it leaves its assignments", async () => {
  const used = await essay();
  const [t] = await crits(used);
  const a = await newAssignment({ rubricId: used });
  await assess(a.id, { [t.id]: 1 });
  await expect(r.deleteRubric({ sectionId: s1, id: used, actorId: teacher })).rejects.toThrow("used");

  const unused = await essay();
  const b = await newAssignment({ rubricId: unused, rubricForGrading: true });
  await r.deleteRubric({ sectionId: s1, id: unused, actorId: teacher });
  expect(await db.rubric.findUnique({ where: { id: unused } })).toBeNull();
  expect(await db.rubricCriterion.count({ where: { rubricId: unused } })).toBe(0);
  const after = await db.assignment.findUniqueOrThrow({ where: { id: b.id } });
  expect([after.rubricId, after.rubricForGrading]).toEqual([null, false]);
});
