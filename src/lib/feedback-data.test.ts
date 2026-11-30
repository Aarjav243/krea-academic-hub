import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// One section with 4 students, one teacher and a form that opened on 20 Aug.
const dir = mkdtempSync(join(tmpdir(), "krea-fb-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let fb: typeof import("./feedback-data");
const D = (m: number, d: number) => new Date(Date.UTC(2026, m - 1, d));
const TODAY = D(8, 26);
let sectionId = 0, formId = 0, teacherId = 0;
const stu: number[] = [];
const ratings = (n: number) => ({ clarity: n, organisation: n, engagement: n, fairness: n, overall: n });

const mkUser = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  fb = await import("./feedback-data");
  teacherId = await mkUser("teacher");
  const term = await db.term.create({ data: { name: "T", startDate: D(7, 1), endDate: D(10, 1) } });
  const course = await db.course.create({ data: { code: "FB101", title: "Fb", credits: 4 } });
  sectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "FB101_A", letter: "A" } })).id;
  await db.enrollment.create({ data: { userId: teacherId, sectionId, role: "TEACHER" } });
  for (const n of ["s0", "s1", "s2", "s3"]) {
    const userId = await mkUser(n);
    await db.studentProfile.create({ data: { userId, rollNo: `R-${n}`, batchYear: 2024, degreeYears: 4 } });
    await db.enrollment.create({ data: { userId, sectionId, role: "STUDENT" } });
    stu.push(userId);
  }
  formId = (await db.feedbackForm.create({ data: { sectionId, opensAt: D(8, 20) } })).id;
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const send = (i: number, over: object = {}) => fb.submitFeedback({ userId: stu[i], sectionId, today: TODAY, ratings: ratings(4), comment: `from ${i}`, ...over });

test("the answer row has no person on it, and nothing in the schema can join it to the submitted row", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  const block = (name: string) => schema.match(new RegExp(`model ${name} \\{[\\s\\S]*?\\n\\}`))![0];
  expect(block("FeedbackResponse")).not.toMatch(/userId|enrollment|studentId|submitted|createdAt/i);
  expect(block("FeedbackSubmitted")).not.toMatch(/response|clarity|comment|createdAt/i);
});

test("a student sends once; the answer and the 'submitted' mark are saved apart", async () => {
  expect(await fb.openForms(stu[0], TODAY)).toHaveLength(1);
  await send(0, { comment: "  Very clear  " });
  const rows = await db.feedbackResponse.findMany({ where: { formId } });
  expect(rows).toHaveLength(1);
  expect(Object.keys(rows[0]).sort()).toEqual(["clarity", "comment", "engagement", "fairness", "formId", "id", "organisation", "overall"]);
  expect(rows[0].comment).toBe("Very clear");
  expect(await db.feedbackSubmitted.count({ where: { userId: stu[0], formId } })).toBe(1);
  expect(await fb.openForms(stu[0], TODAY)).toHaveLength(0);
  await expect(send(0)).rejects.toThrow("already");
  expect(await db.feedbackResponse.count()).toBe(1); // the second try saved nothing
});

test("refused: ratings outside 1 to 5, a stranger, a closed form", async () => {
  await expect(send(1, { ratings: { ...ratings(4), overall: 6 } })).rejects.toThrow("1 to 5");
  await expect(send(1, { ratings: { ...ratings(4), clarity: 2.5 } })).rejects.toThrow("1 to 5");
  await expect(fb.submitFeedback({ userId: teacherId, sectionId, today: TODAY, ratings: ratings(4), comment: "" })).rejects.toThrow("not in this course");
  await expect(send(1, { today: D(8, 10) })).rejects.toThrow("not open");
  expect(await db.feedbackResponse.count()).toBe(1);
  expect(await db.feedbackSubmitted.count()).toBe(1);
});

test("a dropped student cannot send", async () => {
  await db.enrollment.updateMany({ where: { userId: stu[3], sectionId }, data: { status: "DROPPED" } });
  await expect(send(3)).rejects.toThrow("not in this course");
  await db.enrollment.updateMany({ where: { userId: stu[3], sectionId }, data: { status: "ACTIVE" } });
});

test("results are hidden under 3 responses, then show averages and shuffled comments", async () => {
  expect(await fb.results(sectionId)).toMatchObject({ count: 1, summary: null });
  await send(1, { ratings: ratings(2), comment: "Slow" });
  expect(await fb.results(sectionId)).toMatchObject({ count: 2, summary: null });
  await send(2, { ratings: ratings(3), comment: "" });
  const r = await fb.results(sectionId);
  expect(r.summary?.count).toBe(3);
  expect(r.summary?.averages[0].average).toBe(3);
  expect(r.summary?.comments.sort()).toEqual(["Slow", "Very clear"]);
});

test("final grades count as submitted only when every active student has one", async () => {
  expect(await fb.finalGradesSubmitted(sectionId)).toBe(false);
  const es = await db.enrollment.findMany({ where: { sectionId, role: "STUDENT" } });
  for (const e of es.slice(0, 3)) await db.finalGradeEntry.create({ data: { enrollmentId: e.id, letter: "B", trajectory: "PROFICIENT", setById: teacherId } });
  expect(await fb.finalGradesSubmitted(sectionId)).toBe(false);
  await db.finalGradeEntry.create({ data: { enrollmentId: es[3].id, letter: "A", trajectory: "PROFICIENT", setById: teacherId } });
  expect(await fb.finalGradesSubmitted(sectionId)).toBe(true);
});

test("a reminder is sent once per open form, and stops after the student sends", async () => {
  const bell = (u: number) => db.notification.count({ where: { userId: u, kind: "feedback_reminder" } });
  await fb.remind(stu[3], TODAY);
  await fb.remind(stu[3], TODAY);
  expect(await bell(stu[3])).toBe(1);
  await fb.remind(stu[0], TODAY); // already sent
  expect(await bell(stu[0])).toBe(0);
  await fb.remind(stu[3], D(8, 10)); // form not open yet
  expect(await bell(stu[3])).toBe(1);
});

test("feedback never blocks grades: a student who skips it still has a final grade", async () => {
  expect(await db.feedbackSubmitted.count({ where: { userId: stu[3] } })).toBe(0);
  expect(await db.finalGradeEntry.count()).toBe(4);
});

// Task 9.8: the admin makes a form for a section and sets when it opens.
test("createForm makes one form per section, logs it, and refuses a second or a missing section", async () => {
  const course = await db.course.findFirstOrThrow({ where: { code: "FB101" } });
  const term = await db.term.findFirstOrThrow();
  const other = await db.section.create({ data: { courseId: course.id, termId: term.id, code: "FB101_B", letter: "B" } });
  await fb.createForm({ sectionId: other.id, opensAt: D(9, 1), actorId: teacherId });
  const form = await db.feedbackForm.findUniqueOrThrow({ where: { sectionId: other.id } });
  expect(form.opensAt).toEqual(D(9, 1));
  expect(await db.changeLog.count({ where: { recordType: "feedback", sectionId: other.id, actorId: teacherId } })).toBe(1);
  await expect(fb.createForm({ sectionId: other.id, opensAt: null, actorId: teacherId })).rejects.toThrow(/already has/);
  await expect(fb.createForm({ sectionId: 999_999, opensAt: null, actorId: teacherId })).rejects.toThrow(/No such section/);
});

test("setOpens moves the opening date, logs old and new, and refuses a section with no form", async () => {
  await fb.setOpens({ sectionId, opensAt: D(9, 15), actorId: teacherId });
  expect((await db.feedbackForm.findUniqueOrThrow({ where: { id: formId } })).opensAt).toEqual(D(9, 15));
  const log = await db.changeLog.findFirstOrThrow({ where: { recordType: "feedback", sectionId }, orderBy: { id: "desc" } });
  expect(log.oldValue).toContain("2026-08-20");
  expect(log.newValue).toContain("2026-09-15");
  const none = await db.section.findFirstOrThrow({ where: { code: "FB101_B" } });
  await db.feedbackForm.delete({ where: { sectionId: none.id } });
  await expect(fb.setOpens({ sectionId: none.id, opensAt: D(9, 1), actorId: teacherId })).rejects.toThrow(/no feedback form/);
  // answers and "submitted" marks are untouched by a date change
  expect(await db.feedbackResponse.count({ where: { formId } })).toBeGreaterThan(0);
});
