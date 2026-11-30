import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// One course with two sections, a teacher, and some content to export.
const dir = mkdtempSync(join(tmpdir(), "krea-settings-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let c: typeof import("./course-settings-data");
let s1 = 0, s2 = 0, other = 0, teacher = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  c = await import("./course-settings-data");
  teacher = (await db.user.create({ data: { email: "t@t.test", name: "teacher", passwordHash: "x" } })).id;
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const term2 = await db.term.create({ data: { name: "T2", startDate: new Date(Date.UTC(2027, 0, 1)), endDate: new Date(Date.UTC(2027, 3, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  const mk = (termId: number, letter: string) => db.section.create({ data: { courseId: course.id, termId, code: `TEST101_${letter}`, letter } });
  s1 = (await mk(term.id, "A")).id;
  s2 = (await mk(term.id, "B")).id;
  other = (await db.section.create({ data: { courseId: course.id, termId: term2.id, code: "TEST101_X", letter: "X" } })).id;
  await db.enrollment.create({ data: { userId: teacher, sectionId: s1, role: "TEACHER" } });
  await db.section.update({ where: { id: s1 }, data: { syllabusHtml: "<p>Syllabus</p>" } });
  const page = await db.page.create({ data: { sectionId: s1, slug: "intro", title: "Intro", bodyHtml: "<p>Hi</p>", frontPage: true } });
  await db.announcement.create({ data: { sectionId: s1, title: "Welcome", bodyHtml: "<p>Hello</p>", authorId: teacher } });
  const m = await db.module.create({ data: { sectionId: s1, name: "Week 1", position: 1 } });
  await db.moduleItem.createMany({ data: [
    { moduleId: m.id, position: 1, type: "header", title: "Start here" },
    { moduleId: m.id, position: 2, type: "page", title: "Intro", refId: page.id },
    { moduleId: m.id, position: 3, type: "link", title: "Site", url: "https://example.test" },
    { moduleId: m.id, position: 4, type: "assignment", title: "Quiz 1", refId: 99 },
  ] });
  // assignments and quizzes (9.15): a plain assignment in a group, a bank with two questions, and a graded quiz that draws from it
  const grp = await db.assignmentGroup.create({ data: { sectionId: s1, name: "Homework", weight: 30, position: 0 } });
  const hw = await db.assignment.create({ data: { sectionId: s1, groupId: grp.id, title: "Homework 1", bodyHtml: "<p>Do it</p>", points: 10, submissionTypes: "file,text", allowedAttempts: 2, published: true, dueAt: new Date(Date.UTC(2026, 7, 20)) } });
  const bank = await db.questionBank.create({ data: { sectionId: s1, title: "Bank A" } });
  await db.quizQuestion.createMany({ data: [
    { bankId: bank.id, position: 0, type: "true_false", points: 1, data: { prompt: "Sky is blue", correct: true } },
    { bankId: bank.id, position: 1, type: "multiple_choice", points: 1, data: { prompt: "Pick b", choices: ["a", "b"], correct: 1 } },
  ] });
  const quiz = await db.quiz.create({ data: { sectionId: s1, title: "Midterm", kind: "classic", quizType: "graded", published: true, dueAt: new Date(Date.UTC(2026, 7, 25)), timeLimitMin: 30, allowedAttempts: 1 } });
  await db.quizQuestion.createMany({ data: [
    { quizId: quiz.id, position: 0, type: "multiple_choice", points: 2, data: { prompt: "Pick a", choices: ["a", "b"], correct: 0 } },
    { quizId: quiz.id, position: 1, type: "group", points: 2, data: { bankId: bank.id, count: 1, pointsEach: 2 } },
  ] });
  const quizAsg = await db.assignment.create({ data: { sectionId: s1, title: "Midterm", points: 4, submissionTypes: "quiz", published: true } });
  await db.quiz.update({ where: { id: quiz.id }, data: { assignmentId: quizAsg.id, points: 4 } });
  await db.moduleItem.createMany({ data: [
    { moduleId: m.id, position: 5, type: "assignment", title: "Homework 1", refId: hw.id },
    { moduleId: m.id, position: 6, type: "quiz", title: "Midterm", refId: quiz.id },
  ] });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const details = { timeZone: "UTC", language: "Hindi", visibility: "institution", description: "About", homePage: "syllabus" };

test("course details are saved, checked, and logged", async () => {
  await c.saveDetails({ sectionId: s1, actorId: teacher, details });
  const s = await db.section.findUniqueOrThrow({ where: { id: s1 } });
  expect(s.homePage).toBe("syllabus");
  expect(JSON.parse(s.settingsJson)).toMatchObject({ timeZone: "UTC", language: "Hindi", visibility: "institution", description: "About" });
  await expect(c.saveDetails({ sectionId: s1, actorId: teacher, details: { ...details, timeZone: "Mars/Base" } })).rejects.toThrow("time zone");
  await expect(c.saveDetails({ sectionId: s1, actorId: teacher, details: { ...details, homePage: "nowhere" } })).rejects.toThrow("home page");
  const log = await db.changeLog.findMany({ where: { recordType: "settings", sectionId: s1 } });
  expect(log.map((l) => l.newValue)).toEqual(["Course details changed: timeZone, language, visibility, description, homePage"]);
});

test("publishing and unpublishing the course is logged once per change", async () => {
  await c.setCoursePublished({ sectionId: s1, actorId: teacher, published: false });
  await c.setCoursePublished({ sectionId: s1, actorId: teacher, published: false });
  expect((await db.section.findUniqueOrThrow({ where: { id: s1 } })).published).toBe(false);
  await c.setCoursePublished({ sectionId: s1, actorId: teacher, published: true });
  expect(await db.changeLog.count({ where: { recordType: "settings", sectionId: s1, oldValue: "Published", newValue: "Unpublished" } })).toBe(1);
});

test("the course menu is saved, and a bad one changes nothing", async () => {
  const keys = (await import("./course-menu")).MENU.map(([k]) => k as string);
  await c.saveNav({ sectionId: s1, actorId: teacher, order: ["people", ...keys.filter((k) => k !== "people")], hidden: ["chat"] });
  const s = await db.section.findUniqueOrThrow({ where: { id: s1 } });
  expect([s.navHidden, s.navOrder.split(",")[0]]).toEqual(["chat", "people"]);
  await expect(c.saveNav({ sectionId: s1, actorId: teacher, order: keys, hidden: ["home"] })).rejects.toThrow("Home");
  expect((await db.section.findUniqueOrThrow({ where: { id: s1 } })).navHidden).toBe("chat");
});

test("feature options keep only the known switches", async () => {
  await c.saveFeatures({ sectionId: s1, actorId: teacher, features: { "peer-review": true, bogus: true } });
  expect(JSON.parse((await db.section.findUniqueOrThrow({ where: { id: s1 } })).settingsJson).features).toMatchObject({ "peer-review": true, "student-planner": false });
  expect(JSON.parse((await db.section.findUniqueOrThrow({ where: { id: s1 } })).settingsJson).features.bogus).toBeUndefined();
});

test("a cross-list needs real sections of the same term", async () => {
  await c.saveCrossList({ sectionId: s1, actorId: teacher, codes: ["TEST101_B"] });
  expect(JSON.parse((await db.section.findUniqueOrThrow({ where: { id: s1 } })).settingsJson).crossList).toEqual(["TEST101_B"]);
  await expect(c.saveCrossList({ sectionId: s1, actorId: teacher, codes: ["TEST101_X"] })).rejects.toThrow("TEST101_X"); // other term
  await expect(c.saveCrossList({ sectionId: s1, actorId: teacher, codes: ["NOPE"] })).rejects.toThrow("NOPE");
  await expect(c.saveCrossList({ sectionId: s1, actorId: teacher, codes: ["TEST101_A"] })).rejects.toThrow("itself");
  await expect(c.saveCrossList({ sectionId: other, actorId: teacher, codes: [] })).resolves.toBeUndefined();
});

test("an export imports into another course: pages, announcements, modules, and only the items it can carry", async () => {
  const out = await c.exportContent(s1);
  expect(out.modules[0].items.map((i) => i.type)).toEqual(["header", "page", "link", "assignment", "quiz"]); // the item pointing at nothing (refId 99) is left out
  const added = await c.importContent({ sectionId: s2, actorId: teacher, text: JSON.stringify(out) });
  expect(added).toMatchObject({ pages: 1, announcements: 1, modules: 1, items: 5 });
  const page = await db.page.findFirstOrThrow({ where: { sectionId: s2 } });
  expect(page).toMatchObject({ slug: "intro", frontPage: true });
  const item = await db.moduleItem.findFirstOrThrow({ where: { module: { sectionId: s2 }, type: "page" } });
  expect(item.refId).toBe(page.id); // points at the new page, not the old one
  expect((await db.section.findUniqueOrThrow({ where: { id: s2 } })).syllabusHtml).toBe("<p>Syllabus</p>");
  expect(await db.changeLog.count({ where: { recordType: "settings", sectionId: s2 } })).toBe(1);
});

test("a file that is not an export is refused, and nothing is added", async () => {
  const before = await db.page.count();
  await expect(c.importContent({ sectionId: s2, actorId: teacher, text: "hello" })).rejects.toThrow("not a course export");
  await expect(c.importContent({ sectionId: s2, actorId: teacher, text: '{"format":"other"}' })).rejects.toThrow("not a course export");
  expect(await db.page.count()).toBe(before);
});

test("an import with a javascript: link is refused whole, and nothing is added", async () => {
  const out = await c.exportContent(s1);
  const bad = { ...out, modules: [{ ...out.modules[0], items: [{ ...out.modules[0].items.find((i) => i.type === "link")!, url: "javascript:alert(1)" }] }] };
  const before = [await db.page.count(), await db.module.count(), await db.announcement.count()];
  await expect(c.importContent({ sectionId: s2, actorId: teacher, text: JSON.stringify(bad) })).rejects.toThrow("http");
  expect([await db.page.count(), await db.module.count(), await db.announcement.count()]).toEqual(before);
});

test("copying a course makes the next section letter, unpublished, with the teacher in it", async () => {
  const copy = await c.copyCourse({ sectionId: s1, actorId: teacher });
  expect(copy.code).toBe("TEST101_C");
  const s = await db.section.findUniqueOrThrow({ where: { id: copy.sectionId } });
  expect([s.published, s.letter, s.termId === (await db.section.findUniqueOrThrow({ where: { id: s1 } })).termId]).toEqual([false, "C", true]);
  expect(await db.enrollment.count({ where: { sectionId: copy.sectionId, userId: teacher, role: "TEACHER" } })).toBe(1);
  expect(await db.page.count({ where: { sectionId: copy.sectionId } })).toBe(1);
  expect(await db.moduleItem.count({ where: { module: { sectionId: copy.sectionId } } })).toBe(5);
});

async function extra(letter: string) {
  const s = await db.section.findUniqueOrThrow({ where: { id: s1 } });
  return (await db.section.create({ data: { courseId: s.courseId, termId: s.termId, code: `TEST101_${letter}`, letter } })).id;
}

test("assignments, quizzes and banks come along: hidden, no dates, and every link points at the new copy", async () => {
  const to = await extra("E");
  const added = await c.importContent({ sectionId: to, actorId: teacher, text: JSON.stringify(await c.exportContent(s1)) });
  expect(added).toMatchObject({ assignments: 1, quizzes: 1, banks: 1 });
  const hw = await db.assignment.findFirstOrThrow({ where: { sectionId: to, title: "Homework 1" }, include: { group: true } });
  expect([hw.published, hw.dueAt, hw.points, hw.submissionTypes, hw.allowedAttempts, hw.group?.name, hw.group?.weight]).toEqual([false, null, 10, "file,text", 2, "Homework", 30]);
  const quiz = await db.quiz.findFirstOrThrow({ where: { sectionId: to }, include: { questions: { orderBy: { position: "asc" } } } });
  expect([quiz.published, quiz.dueAt, quiz.timeLimitMin, quiz.points, quiz.questions.length]).toEqual([false, null, 30, 4, 2]);
  const asg = await db.assignment.findFirstOrThrow({ where: { id: quiz.assignmentId ?? 0 } }); // a graded quiz gets its own assignment row
  expect([asg.sectionId, asg.published, asg.dueAt]).toEqual([to, false, null]);
  const bank = await db.questionBank.findFirstOrThrow({ where: { sectionId: to }, include: { questions: true } });
  expect(bank.questions.length).toBe(2);
  expect((quiz.questions[1].data as { bankId: number }).bankId).toBe(bank.id); // the group draws from the NEW bank
  const items = await db.moduleItem.findMany({ where: { module: { sectionId: to }, type: { in: ["assignment", "quiz"] } }, orderBy: { position: "asc" } });
  expect(items.map((i) => i.refId)).toEqual([hw.id, quiz.id]);
  expect(await db.assignment.count({ where: { sectionId: s1 } })).toBe(2); // the original is untouched
});

test("an old export file with no assignments, quizzes or banks still imports", async () => {
  const old = await c.exportContent(s1);
  const { assignments, quizzes, banks, ...rest } = old as unknown as Record<string, unknown>;
  void assignments; void quizzes; void banks;
  const to = await extra("F");
  await expect(c.importContent({ sectionId: to, actorId: teacher, text: JSON.stringify(rest) })).resolves.toMatchObject({ pages: 1, assignments: 0, quizzes: 0, banks: 0 });
});
