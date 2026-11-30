import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Two sections; one teacher.
const dir = mkdtempSync(join(tmpdir(), "krea-outcomes-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let o: typeof import("./outcomes-data");
let r: typeof import("./rubrics-data");
let s1 = 0, s2 = 0, teacher = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  o = await import("./outcomes-data");
  r = await import("./rubrics-data");
  teacher = (await db.user.create({ data: { email: "t@t.test", name: "teacher", passwordHash: "x" } })).id;
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const crit = (outcomeId: number | null) => ({ id: null, description: "Clarity", points: 4, ratings: [{ points: 4, description: "Clear" }, { points: 0, description: "Unclear" }], outcomeId });

test("an outcome is made in one course, listed with its use, and the change is logged", async () => {
  await expect(o.createOutcome({ sectionId: s1, actorId: teacher, title: " ", description: "", masteryPoints: 3 })).rejects.toThrow("Give the outcome a title.");
  const id = await o.createOutcome({ sectionId: s1, actorId: teacher, title: "  Read data  ", description: "Loads a CSV.", masteryPoints: 3 });
  expect(await o.listOutcomes(s2)).toEqual([]);
  expect(await o.listOutcomes(s1)).toEqual([expect.objectContaining({ id, title: "Read data", description: "Loads a CSV.", masteryPoints: 3, used: 0 })]);
  expect(await db.changeLog.count({ where: { recordType: "outcome", sectionId: s1, newValue: "Read data" } })).toBe(1);
});

test("a rubric criterion can point at an outcome of its own course only; deleting the outcome unlinks it", async () => {
  const mine = (await o.listOutcomes(s1))[0].id;
  const other = await o.createOutcome({ sectionId: s2, actorId: teacher, title: "Elsewhere", description: "", masteryPoints: 2 });
  await expect(r.saveRubric({ sectionId: s1, actorId: teacher, title: "R", criteria: [crit(other)] })).rejects.toThrow("That outcome was not found in this course.");

  const rubricId = await r.saveRubric({ sectionId: s1, actorId: teacher, title: "R", criteria: [crit(mine)] });
  expect((await o.listOutcomes(s1))[0].used).toBe(1);
  expect((await db.rubricCriterion.findFirstOrThrow({ where: { rubricId } })).outcomeId).toBe(mine);

  await expect(o.deleteOutcome({ sectionId: s2, id: mine, actorId: teacher })).rejects.toThrow("That outcome was not found in this course.");
  await o.deleteOutcome({ sectionId: s1, id: mine, actorId: teacher });
  expect(await o.listOutcomes(s1)).toEqual([]);
  expect((await db.rubricCriterion.findFirstOrThrow({ where: { rubricId } })).outcomeId).toBeNull();
});
