import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// One section: teacher, students ann and bob. ann is a student of the course only; outsider is in no course.
const dir = mkdtempSync(join(tmpdir(), "krea-quiz-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

type Fields = import("./quizzes-data").QuizFields;
let db: typeof import("./db").db;
let z: typeof import("./quizzes-data");
let s1 = 0, s2 = 0, teacher = 0, ann = 0, bob = 0, outsider = 0;
const now = new Date(Date.UTC(2026, 8, 10, 12));
const min = (n: number) => new Date(now.getTime() + n * 60_000);
const fields = (o: Partial<Fields> = {}): Fields => ({
  title: "Quiz 1", bodyHtml: "", quizType: "graded", timeLimitMin: null, allowedAttempts: 1, shuffleAnswers: false, scoringPolicy: "highest", showCorrect: "after_attempt",
  oneAtATime: false, accessCode: null, dueAt: null, availableFrom: null, availableUntil: null, published: true, ...o,
});
const quiz = async (o: Partial<Fields> = {}, kind: "classic" | "new" = "classic") => (await z.saveQuiz({ sectionId: s1, actorId: teacher, kind, fields: fields(o) })).id;
const ask = (quizId: number, type: string, data: Record<string, unknown>, points = 2, extra: { bankId?: number } = {}) =>
  z.saveQuestion({ sectionId: s1, ...(extra.bankId ? { bankId: extra.bankId } : { quizId }), actorId: teacher, type, points, data: { prompt: "<p>Q</p>", ...data } });
const tf = (quizId: number, correct = true, points = 2) => ask(quizId, "true_false", { correct }, points);
const start = (quizId: number, userId = ann, at = now, code = "") => z.startAttempt({ sectionId: s1, quizId, userId, code, now: at });
const finish = (attemptId: number, answers: Record<string, unknown>, userId = ann, at = now) => z.finishAttempt({ sectionId: s1, attemptId, userId, answers, now: at });
const grades = async (assignmentId: number, userId = ann) => (await db.gradeEntry.findMany({ where: { submission: { assignmentId, userId } }, orderBy: { id: "asc" } })).map((g) => g.score);
const aid = async (quizId: number) => (await db.quiz.findUniqueOrThrow({ where: { id: quizId } })).assignmentId!;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  z = await import("./quizzes-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [teacher, ann, bob, outsider] = [await mk("teacher"), await mk("ann"), await mk("bob"), await mk("outsider")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  await db.enrollment.create({ data: { userId: teacher, sectionId: s1, role: "TEACHER" } });
  for (const u of [ann, bob]) await db.enrollment.create({ data: { userId: u, sectionId: s1, role: "STUDENT" } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a bad quiz or question is refused and nothing is written; a graded quiz owns an assignment, a practice quiz does not", async () => {
  await expect(z.saveQuiz({ sectionId: s1, actorId: teacher, kind: "classic", fields: fields({ title: " " }) })).rejects.toThrow("title");
  expect(await db.quiz.count()).toBe(0);
  const g = await quiz({ title: "Graded one", dueAt: min(600) });
  const a = await db.assignment.findUniqueOrThrow({ where: { id: await aid(g) } });
  expect([a.submissionTypes, a.published, a.sectionId, a.title]).toEqual(["quiz", true, s1, "Graded one"]);
  expect(a.dueAt).toEqual(min(600));
  const p = await quiz({ quizType: "practice", title: "Practice" });
  expect((await db.quiz.findUniqueOrThrow({ where: { id: p } })).assignmentId).toBeNull();
  await expect(ask(g, "multiple_choice", { choices: ["only"], correct: 0 })).rejects.toThrow("two");
  expect(await db.quizQuestion.count()).toBe(0);
});

test("question points add up into the quiz and its assignment; a question type must fit the quiz kind", async () => {
  const c = await quiz();
  await tf(c, true, 2);
  await ask(c, "essay", {}, 5);
  await ask(c, "text_only", {}, 9);
  expect((await db.quiz.findUniqueOrThrow({ where: { id: c } })).points).toBe(7);
  expect((await db.assignment.findUniqueOrThrow({ where: { id: await aid(c) } })).points).toBe(7);
  await expect(ask(c, "ordering", { items: ["a", "b"] })).rejects.toThrow("not in");
  const n = await quiz({}, "new");
  await ask(n, "ordering", { items: ["a", "b"] });
  await ask(n, "stimulus", { children: [{ type: "true_false", points: 1, data: { prompt: "x", correct: true } }, { type: "true_false", points: 2, data: { prompt: "y", correct: false } }] }, 99);
  expect((await db.quiz.findUniqueOrThrow({ where: { id: n } })).points).toBe(5);
  await expect(ask(n, "text_only", {})).rejects.toThrow("not in");
});

test("taking a quiz: auto-marked at finish, one attempt, the grade lands in the gradebook", async () => {
  const id = await quiz();
  const q1 = (await tf(id, true, 2)).id;
  const q2 = (await ask(id, "multiple_choice", { choices: ["a", "b"], correct: 1 }, 3)).id;
  const at = await start(id);
  expect((await start(id)).id).toBe(at.id); // resuming gives the same attempt
  const done = await finish(at.id, { [q1]: true, [q2]: 0 });
  expect(done.score).toBe(2);
  expect(await grades(await aid(id))).toEqual([2]);
  const sub = await db.submission.findFirstOrThrow({ where: { assignmentId: await aid(id), userId: ann } });
  expect(sub.status).toBe("graded");
  expect(await db.submissionAttempt.count({ where: { submissionId: sub.id } })).toBe(1);
  await expect(start(id)).rejects.toThrow("no attempts");
  await expect(finish(at.id, {})).rejects.toThrow("already");
});

test("only a student of this course who can see the quiz may start it", async () => {
  const id = await quiz({ published: false });
  await tf(id);
  await expect(start(id)).rejects.toThrow("not found");
  await db.quiz.update({ where: { id }, data: { published: true } });
  await expect(start(id, outsider)).rejects.toThrow("not in this course");
  await expect(start(id, teacher)).rejects.toThrow("not in this course"); // staff preview; they do not take it for real
});

test("limits: access code, open window, time limit (late answers are ignored), extra attempts and time from Moderate", async () => {
  const id = await quiz({ accessCode: "kiwi", timeLimitMin: 10, allowedAttempts: 1, availableFrom: min(-60), availableUntil: min(60) });
  const q1 = (await tf(id)).id;
  await expect(start(id)).rejects.toThrow("access code");
  const at = await start(id, ann, now, "KIWI");
  // answers saved in time are kept; a final submit after the time limit does not add new ones
  await z.saveAnswers({ sectionId: s1, attemptId: at.id, userId: ann, answers: { [q1]: true }, now: min(5) });
  const done = await finish(at.id, { [q1]: false }, ann, min(30));
  expect(done.score).toBe(2);
  expect(done.finishedAt).toEqual(min(10));
  await expect(start(id, ann, min(31), "kiwi")).rejects.toThrow("no attempts");
  await z.saveAccommodation({ sectionId: s1, quizId: id, userId: ann, extraAttempts: 1, extraTimeMin: 20, actorId: teacher });
  await z.saveAccommodation({ sectionId: s1, quizId: id, userId: ann, extraAttempts: 1, extraTimeMin: 20, actorId: teacher });
  expect(await db.quizAccommodation.count({ where: { quizId: id } })).toBe(1);
  const again = await start(id, ann, min(31), "kiwi");
  expect(again.attempt).toBe(2);
  const slow = await finish(again.id, { [q1]: true }, ann, min(55)); // 24 minutes in: inside 10 + 20
  expect(slow.score).toBe(2);
  const closed = await quiz({ availableUntil: min(-5) });
  await tf(closed);
  await expect(start(closed)).rejects.toThrow("closed");
});

test("a timed-out attempt is finished by the next visit with the answers it had", async () => {
  const id = await quiz({ timeLimitMin: 5, allowedAttempts: 2 });
  const q1 = (await tf(id)).id;
  const at = await start(id);
  await z.saveAnswers({ sectionId: s1, attemptId: at.id, userId: ann, answers: { [q1]: true }, now: min(1) });
  const next = await start(id, ann, min(20));
  expect(next.attempt).toBe(2);
  const old = await db.quizAttempt.findUniqueOrThrow({ where: { id: at.id } });
  expect([old.score, old.finishedAt]).toEqual([2, min(5)]);
});

test("score to keep: highest, latest or average across attempts", async () => {
  for (const [policy, want] of [["highest", 4], ["latest", 0], ["average", 2]] as const) {
    const id = await quiz({ scoringPolicy: policy, allowedAttempts: 2, title: `Policy ${policy}` });
    const q1 = (await tf(id, true, 4)).id;
    await finish((await start(id, bob)).id, { [q1]: true }, bob);
    await finish((await start(id, bob)).id, { [q1]: false }, bob);
    const last = (await grades(await aid(id), bob)).at(-1);
    expect(last).toBe(want);
  }
});

test("an essay waits for the teacher: no grade until it is marked; then marks and fudge points make the grade", async () => {
  const id = await quiz();
  const q1 = (await tf(id, true, 2)).id;
  const q2 = (await ask(id, "essay", {}, 6)).id;
  const at = await start(id);
  const done = await finish(at.id, { [q1]: true, [q2]: "my essay" });
  expect(done.score).toBeNull();
  expect(await grades(await aid(id))).toEqual([]);
  await expect(z.gradeAttempt({ sectionId: s1, attemptId: at.id, graderId: teacher, marks: { [q2]: 7 }, fudge: 0, now })).rejects.toThrow("points");
  await z.gradeAttempt({ sectionId: s1, attemptId: at.id, graderId: teacher, marks: { [q2]: 4 }, fudge: 0, now });
  expect(await grades(await aid(id))).toEqual([6]);
  await z.gradeAttempt({ sectionId: s1, attemptId: at.id, graderId: teacher, marks: {}, fudge: 1.5, now });
  expect(await grades(await aid(id))).toEqual([6, 7.5]); // old rows are never changed, a new one is added
  expect(await db.changeLog.count({ where: { recordType: "grade", targetUserId: ann, newValue: "Quiz 1: 7.5" } })).toBeGreaterThan(0);
  await expect(z.gradeAttempt({ sectionId: s1, attemptId: at.id, graderId: teacher, marks: { 999: 1 }, fudge: 0, now })).rejects.toThrow("question");
});

test("regrade: full credit for everyone, or back to the answer key; every finished attempt is re-marked", async () => {
  const id = await quiz({ allowedAttempts: 1 });
  const q1 = (await ask(id, "multiple_choice", { choices: ["a", "b"], correct: 0 }, 5)).id;
  for (const u of [ann, bob]) await finish((await start(id, u)).id, { [q1]: 1 }, u);
  const a = await aid(id);
  expect([await grades(a, ann), await grades(a, bob)]).toEqual([[0], [0]]);
  await z.regrade({ sectionId: s1, quizId: id, questionId: q1, mode: "full_credit", graderId: teacher, now });
  expect([await grades(a, ann), await grades(a, bob)]).toEqual([[0, 5], [0, 5]]);
  await z.regrade({ sectionId: s1, quizId: id, questionId: q1, mode: "rescore", graderId: teacher, now });
  expect(await grades(a, ann)).toEqual([0, 5, 0]);
  await expect(z.regrade({ sectionId: s1, quizId: id, questionId: 99999, mode: "rescore", graderId: teacher, now })).rejects.toThrow("question");
});

test("rescoreFinishedAttempts: an old attempt saved with extra points is corrected, the grade gets a new row, a clean attempt is left alone", async () => {
  const id = await quiz({ allowedAttempts: 1 });
  const q1 = (await ask(id, "multiple_answers", { choices: ["a", "b"], correct: [0] }, 1)).id;
  const [at, clean] = [(await start(id, ann)).id, (await start(id, bob)).id];
  await finish(at, { [q1]: [0, 0, 0, 0] }, ann);
  await finish(clean, { [q1]: [0] }, bob);
  const a = await aid(id);
  // what the old marking code would have saved for ann: 4 points, and a grade of 4
  await db.quizAttempt.update({ where: { id: at }, data: { score: 4 } });
  await db.gradeEntry.create({ data: { submissionId: (await db.submission.findFirstOrThrow({ where: { assignmentId: a, userId: ann } })).id, score: 4, graderId: ann } });
  const bobBefore = await grades(a, bob);

  expect(await z.rescoreFinishedAttempts({ actorId: teacher, now })).toEqual({ changed: 1 });
  expect((await db.quizAttempt.findUniqueOrThrow({ where: { id: at } })).score).toBe(1);
  expect((await grades(a, ann)).at(-1)).toBe(1);
  expect(await db.changeLog.count({ where: { recordType: "grade", targetUserId: ann, oldValue: "Quiz 1: 4", newValue: "Quiz 1: 1" } })).toBe(1);
  expect(await grades(a, bob)).toEqual(bobBefore);
  expect(await z.rescoreFinishedAttempts({ actorId: teacher, now })).toEqual({ changed: 0 });
});

test("an item bank feeds a group: the same questions come back for the same attempt, different attempts may differ; a used bank cannot be deleted", async () => {
  const bank = (await z.saveBank({ sectionId: s1, actorId: teacher, title: "Week 1 bank" })).id;
  for (let i = 0; i < 4; i++) await ask(0, "true_false", { correct: true }, 1, { bankId: bank });
  await expect(ask(0, "stimulus", { children: [] }, 1, { bankId: bank })).rejects.toThrow("bank");
  const id = await quiz({ allowedAttempts: 2 });
  await ask(id, "group", { bankId: bank, count: 2, pointsEach: 3 }, 0);
  expect((await db.quiz.findUniqueOrThrow({ where: { id } })).points).toBe(6);
  const at = await start(id);
  const drawn = (await db.quizAttempt.findUniqueOrThrow({ where: { id: at.id } })).drawn as Record<string, number[]>;
  expect(Object.values(drawn)[0]).toHaveLength(2);
  const first = (await start(id)).id;
  expect(first).toBe(at.id);
  const ids = Object.values(drawn)[0];
  const done = await finish(at.id, { [ids[0]]: true, [ids[1]]: false });
  expect(done.score).toBe(3);
  await expect(z.deleteBank({ sectionId: s1, id: bank, actorId: teacher })).rejects.toThrow("used");
  const empty = (await z.saveBank({ sectionId: s1, actorId: teacher, title: "Unused" })).id;
  await z.deleteBank({ sectionId: s1, id: empty, actorId: teacher });
  expect(await db.questionBank.findUnique({ where: { id: empty } })).toBeNull();
});

test("a question cannot be deleted once students have taken the quiz; a quiz with grades cannot be deleted; an untaken one can", async () => {
  const id = await quiz();
  const q = (await tf(id)).id;
  await finish((await start(id)).id, { [q]: true });
  await expect(z.deleteQuestion({ sectionId: s1, id: q })).rejects.toThrow("taken");
  await expect(z.deleteQuiz({ sectionId: s1, id })).rejects.toThrow("grades");
  const fresh = await quiz({ title: "Fresh" });
  const fq = (await tf(fresh)).id;
  const fa = await aid(fresh);
  await z.deleteQuestion({ sectionId: s1, id: fq });
  await z.deleteQuiz({ sectionId: s1, id: fresh });
  expect(await db.quiz.findUnique({ where: { id: fresh } })).toBeNull();
  expect(await db.assignment.findUnique({ where: { id: fa } })).toBeNull();
});

test("things from another course section are not found; question order can be changed", async () => {
  const id = await quiz();
  const a = (await tf(id)).id, b = (await tf(id)).id;
  await z.moveQuestion({ sectionId: s1, id: b, dir: -1 });
  expect((await db.quizQuestion.findMany({ where: { quizId: id }, orderBy: { position: "asc" } })).map((x) => x.id)).toEqual([b, a]);
  await expect(z.saveQuiz({ sectionId: s2, id, actorId: teacher, kind: "classic", fields: fields() })).rejects.toThrow("not found");
  await expect(z.deleteQuestion({ sectionId: s2, id: a })).rejects.toThrow("not found");
});

test("a survey is not scored; a graded survey gives full points for finishing", async () => {
  const sv = await quiz({ quizType: "survey", title: "Feedback" });
  await ask(sv, "essay", {}, 0);
  const d = await finish((await start(sv)).id, {});
  expect(d.score).toBeNull();
  const gs = await quiz({ quizType: "graded_survey", title: "Graded feedback" });
  await ask(gs, "short_answer", { answers: ["x"] }, 4);
  const e = await finish((await start(gs)).id, {});
  expect(e.score).toBe(4);
  expect(await grades(await aid(gs))).toEqual([4]);
});
