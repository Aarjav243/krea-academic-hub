import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Two courses. Section 1 has a teacher, a TA and two students, an assignment and a page; section 2 is another course of the same teacher.
const dir = mkdtempSync(join(tmpdir(), "krea-modules-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let m: typeof import("./modules-data");
let s1 = 0, s2 = 0, teacher = 0, ta = 0, ann = 0, bob = 0, assignmentId = 0, pageId = 0, otherAssignmentId = 0;
const fields = (o: Partial<import("./modules-data").ModuleFields> = {}) => ({ name: "Week 1", unlockAt: null, requireSequential: false, prereqIds: [], published: true, ...o });
const item = (o: Partial<import("./modules-data").ItemFields> = {}) => ({ type: "header", title: "Readings", refId: null, url: "", indent: 0, requirement: null, published: true, ...o });
const orderOf = async (moduleId: number) => (await db.moduleItem.findMany({ where: { moduleId }, orderBy: { position: "asc" } })).map((i) => i.title);

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  m = await import("./modules-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [teacher, ta, ann, bob] = [await mk("teacher"), await mk("ta"), await mk("ann"), await mk("bob")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  await db.enrollment.create({ data: { userId: teacher, sectionId: s1, role: "TEACHER" } });
  await db.enrollment.create({ data: { userId: ta, sectionId: s1, role: "TA" } });
  for (const u of [ann, bob]) await db.enrollment.create({ data: { userId: u, sectionId: s1, role: "STUDENT" } });
  assignmentId = (await db.assignment.create({ data: { sectionId: s1, title: "Assignment 1", points: 10, published: true } })).id;
  otherAssignmentId = (await db.assignment.create({ data: { sectionId: s2, title: "Elsewhere" } })).id;
  pageId = (await db.page.create({ data: { sectionId: s1, slug: "notes", title: "Notes" } })).id;
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a module needs a name; prerequisites must be modules of the same course and may not loop", async () => {
  await expect(m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "  " }) })).rejects.toThrow("name");
  const a = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "A" }) });
  const b = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "B", prereqIds: [a.id] }) });
  const other = await m.saveModule({ sectionId: s2, actorId: teacher, fields: fields({ name: "Other course" }) });
  expect(b.position).toBe(a.position + 1);
  await expect(m.saveModule({ sectionId: s1, id: a.id, actorId: teacher, fields: fields({ name: "A", prereqIds: [b.id] }) })).rejects.toThrow("loop");
  await expect(m.saveModule({ sectionId: s1, id: a.id, actorId: teacher, fields: fields({ name: "A", prereqIds: [a.id] }) })).rejects.toThrow("own prerequisite");
  await expect(m.saveModule({ sectionId: s1, id: a.id, actorId: teacher, fields: fields({ name: "A", prereqIds: [other.id] }) })).rejects.toThrow("of this course");
  await expect(m.saveModule({ sectionId: s1, id: other.id, actorId: teacher, fields: fields() })).rejects.toThrow("not found");
});

test("what students can see changing leaves a change log row; a rename alone is quiet", async () => {
  const x = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Logged" }) });
  const logs = () => db.changeLog.findMany({ where: { sectionId: s1, recordType: "module", newValue: { contains: "Logged" } } });
  expect(await logs()).toHaveLength(1); // added
  await m.setPublished({ sectionId: s1, kind: "module", id: x.id, published: false, actorId: ta });
  const after = await db.changeLog.findFirst({ where: { sectionId: s1, recordType: "module", newValue: "Unpublished" }, orderBy: { id: "desc" } });
  expect(after).toMatchObject({ actorId: ta, oldValue: 'Module "Logged"' });
  await m.setPublished({ sectionId: s1, kind: "module", id: x.id, published: false, actorId: ta }); // no change, no row
  expect(await db.changeLog.count({ where: { sectionId: s1, recordType: "module", newValue: "Unpublished" } })).toBe(1);
});

test("items: each kind is checked, the thing must belong to this course, requirements must fit", async () => {
  const mod = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Items" }) });
  const add = (o: Partial<import("./modules-data").ItemFields>) => m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: teacher, fields: item(o) });
  await expect(add({ title: " " })).rejects.toThrow("header");
  await expect(add({ type: "link", title: "Docs", url: "ftp://x" })).rejects.toThrow("http");
  await expect(add({ type: "link", title: "", url: "https://x.test" })).rejects.toThrow("title");
  await expect(add({ type: "assignment", refId: otherAssignmentId })).rejects.toThrow("not found");
  await expect(add({ type: "assignment", refId: null })).rejects.toThrow("Pick");
  await expect(add({ type: "page", refId: pageId, requirement: "must_submit" })).rejects.toThrow("not available");
  await expect(add({ type: "header", title: "H", indent: 9 })).rejects.toThrow("Indent");
  const a = await add({ type: "assignment", refId: assignmentId, title: "ignored", requirement: "min_score:7" });
  expect(a.title).toBe("Assignment 1"); // taken from the assignment
  const l = await add({ type: "link", title: "Docs", url: "https://docs.example.test" });
  expect(l.position).toBe(1);
  // editing keeps the kind and the target, whatever the form says
  const edited = await m.saveItem({ sectionId: s1, moduleId: mod.id, id: a.id, actorId: teacher, fields: item({ type: "link", refId: 999, url: "https://x.test", indent: 2, requirement: "must_view" }) });
  expect(edited).toMatchObject({ type: "assignment", refId: assignmentId, indent: 2, requirement: "must_view", title: "Assignment 1" });
});

test("moving: within a module, between modules, and modules among themselves; positions stay 0..n-1", async () => {
  const one = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Move 1" }) });
  const two = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Move 2" }) });
  const add = (moduleId: number, title: string) => m.saveItem({ sectionId: s1, moduleId, actorId: teacher, fields: item({ title }) });
  const [a, b, c] = [await add(one.id, "a"), await add(one.id, "b"), await add(one.id, "c")];
  const z = await add(two.id, "z");
  await m.moveItem({ sectionId: s1, id: c.id, toModuleId: one.id, index: 0, actorId: teacher });
  expect(await orderOf(one.id)).toEqual(["c", "a", "b"]);
  await m.moveItem({ sectionId: s1, id: a.id, toModuleId: two.id, index: 0, actorId: teacher });
  expect(await orderOf(one.id)).toEqual(["c", "b"]);
  expect(await orderOf(two.id)).toEqual(["a", "z"]);
  expect((await db.moduleItem.findMany({ where: { moduleId: one.id }, orderBy: { position: "asc" } })).map((i) => i.position)).toEqual([0, 1]);
  await expect(m.moveItem({ sectionId: s1, id: b.id, toModuleId: 99999, index: 0, actorId: teacher })).rejects.toThrow("not found");
  await m.moveModule({ sectionId: s1, id: two.id, index: 0, actorId: teacher });
  const order = (await db.module.findMany({ where: { sectionId: s1 }, orderBy: { position: "asc" } })).map((x) => x.name);
  expect(order[0]).toBe("Move 2");
  expect(z.id).toBeGreaterThan(0);
});

test("deleting a module removes its items and views, and other modules stop waiting for it", async () => {
  const gone = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Gone" }) });
  const waits = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Waits", prereqIds: [gone.id] }) });
  const i = await m.saveItem({ sectionId: s1, moduleId: gone.id, actorId: teacher, fields: item({ title: "x" }) });
  await m.markViewed(i.id, ann, new Date());
  await m.deleteModule({ sectionId: s1, id: gone.id, actorId: teacher });
  expect(await db.moduleItem.count({ where: { moduleId: gone.id } })).toBe(0);
  expect(await db.moduleItemCompletion.count({ where: { itemId: i.id } })).toBe(0);
  expect((await db.module.findUniqueOrThrow({ where: { id: waits.id } })).prereqIds).toBe("");
  const positions = (await db.module.findMany({ where: { sectionId: s1 }, orderBy: { position: "asc" } })).map((x) => x.position);
  expect(positions).toEqual(positions.map((_, k) => k));
});

test("duplicate and copy: contents arrive as unpublished drafts; a copy to another course keeps the title", async () => {
  const mod = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Dup" }) });
  const it = await m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: teacher, fields: item({ type: "assignment", refId: assignmentId, requirement: "must_submit" }) });
  const copy = await m.duplicateItem({ sectionId: s1, id: it.id, actorId: teacher });
  const twin = await db.assignment.findUniqueOrThrow({ where: { id: copy.refId! } });
  expect(twin).toMatchObject({ title: "Assignment 1 Copy", published: false, sectionId: s1, groupId: null });
  expect(copy.position).toBe(it.position + 1);

  const target = await m.saveModule({ sectionId: s2, actorId: teacher, fields: fields({ name: "Target" }) });
  const moved = await m.copyItemTo({ sectionId: s1, id: it.id, toSectionId: s2, toModuleId: target.id, actorId: teacher });
  expect(await db.assignment.findUniqueOrThrow({ where: { id: moved.refId! } })).toMatchObject({ title: "Assignment 1", sectionId: s2, published: false });
  const fresh = await m.copyItemTo({ sectionId: s1, id: it.id, toSectionId: s2, toModuleId: 0, actorId: teacher });
  expect((await db.module.findUniqueOrThrow({ where: { id: fresh.moduleId } })).name).toBe("Copied items");
  await expect(m.copyItemTo({ sectionId: s1, id: it.id, toSectionId: s2, toModuleId: mod.id, actorId: teacher })).rejects.toThrow("module was not found");

  const page = await m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: teacher, fields: item({ type: "page", refId: pageId }) });
  const pageCopy = await m.duplicateItem({ sectionId: s1, id: page.id, actorId: teacher });
  expect(await db.page.findUniqueOrThrow({ where: { id: pageCopy.refId! } })).toMatchObject({ slug: "notes-copy", title: "Notes Copy", published: false });

  const whole = await m.duplicateModule({ sectionId: s1, id: mod.id, actorId: teacher });
  expect(whole).toMatchObject({ name: "Dup Copy", published: false });
  expect(await db.moduleItem.count({ where: { moduleId: whole.id } })).toBe(await db.moduleItem.count({ where: { moduleId: mod.id } }));
});

test("a copied quiz gets its own assignment; copied to another course it gets its own item bank", async () => {
  const bank = await db.questionBank.create({ data: { sectionId: s1, title: "Bank" } });
  await db.quizQuestion.create({ data: { bankId: bank.id, type: "true_false", points: 1, data: { prompt: "Q?", answer: true } } });
  const quizAssignment = await db.assignment.create({ data: { sectionId: s1, title: "Quiz 1", points: 1, submissionTypes: "quiz", published: true } });
  const quiz = await db.quiz.create({ data: { sectionId: s1, title: "Quiz 1", points: 1, published: true, assignmentId: quizAssignment.id } });
  await db.quizQuestion.create({ data: { quizId: quiz.id, type: "group", points: 1, data: { bankId: bank.id, count: 1, pointsEach: 1 } } });
  const mod = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Quizzes" }) });
  const it = await m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: teacher, fields: item({ type: "quiz", refId: quiz.id }) });

  const same = await m.duplicateItem({ sectionId: s1, id: it.id, actorId: teacher });
  const twin = await db.quiz.findUniqueOrThrow({ where: { id: same.refId! } });
  expect(twin.assignmentId).not.toBeNull();
  expect(twin.assignmentId).not.toBe(quizAssignment.id);
  expect(await db.assignment.findUniqueOrThrow({ where: { id: twin.assignmentId! } })).toMatchObject({ sectionId: s1, published: false, submissionTypes: "quiz" });
  const sameGroup = await db.quizQuestion.findFirstOrThrow({ where: { quizId: twin.id } });
  expect((sameGroup.data as { bankId: number }).bankId).toBe(bank.id); // same course: the bank is shared

  const target = await m.saveModule({ sectionId: s2, actorId: teacher, fields: fields({ name: "Target quizzes" }) });
  const far = await m.copyItemTo({ sectionId: s1, id: it.id, toSectionId: s2, toModuleId: target.id, actorId: teacher });
  const farQuiz = await db.quiz.findUniqueOrThrow({ where: { id: far.refId! } });
  expect((await db.assignment.findUniqueOrThrow({ where: { id: farQuiz.assignmentId! } })).sectionId).toBe(s2);
  const farGroup = await db.quizQuestion.findFirstOrThrow({ where: { quizId: farQuiz.id } });
  const farBank = await db.questionBank.findUniqueOrThrow({ where: { id: (farGroup.data as { bankId: number }).bankId } });
  expect(farBank).toMatchObject({ sectionId: s2, title: "Bank" });
  expect(await db.quizQuestion.count({ where: { bankId: farBank.id } })).toBe(1);
});

test("send to: only a teacher or TA of the course can receive an item", async () => {
  const mod = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Send" }) });
  const it = await m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: teacher, fields: item({ title: "Slides" }) });
  await m.sendItem({ sectionId: s1, id: it.id, toUserId: ta, actorId: teacher });
  expect(await db.notification.findFirst({ where: { userId: ta, kind: "shared_content" } })).toMatchObject({ title: 'teacher sent you "Slides"' });
  await expect(m.sendItem({ sectionId: s1, id: it.id, toUserId: ann, actorId: teacher })).rejects.toThrow("teacher or TA");
});

test("deleting an item or a module also removes the copies sent to other people", async () => {
  const mod = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Sent then gone" }) });
  const a = await m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: teacher, fields: item({ title: "Sent A" }) });
  const b = await m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: teacher, fields: item({ title: "Sent B" }) });
  await m.sendItem({ sectionId: s1, id: a.id, toUserId: ta, actorId: teacher });
  await m.sendItem({ sectionId: s1, id: b.id, toUserId: ta, actorId: teacher });
  await m.deleteItem({ sectionId: s1, id: a.id, actorId: teacher });
  expect(await db.sharedItem.count({ where: { itemId: a.id } })).toBe(0);
  expect(await db.sharedItem.count({ where: { itemId: b.id } })).toBe(1);
  await m.deleteModule({ sectionId: s1, id: mod.id, actorId: teacher });
  expect(await db.sharedItem.count({ where: { itemId: b.id } })).toBe(0);
});

test("facts: viewing is stored; submitting and the score come from the real submission", async () => {
  const mod = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Facts" }) });
  const read = await m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: teacher, fields: item({ type: "page", refId: pageId, requirement: "must_view" }) });
  const work = await m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: teacher, fields: item({ type: "assignment", refId: assignmentId, requirement: "min_score:7" }) });
  await m.markViewed(read.id, ann, new Date());
  await m.markViewed(read.id, ann, new Date()); // twice is fine
  const sub = await db.submission.create({ data: { assignmentId, userId: ann, status: "graded", submittedAt: new Date() } });
  await db.gradeEntry.create({ data: { submissionId: sub.id, score: 8, graderId: teacher } });
  await db.submission.create({ data: { assignmentId, userId: bob, status: "unsubmitted" } });
  const facts = await m.factsFor([ann, bob], [read, work]);
  expect(facts(ann)(read.id)).toEqual({ viewed: true, submitted: false, score: null });
  expect(facts(ann)(work.id)).toEqual({ viewed: false, submitted: true, score: 8 });
  expect(facts(bob)(read.id).viewed).toBe(false);
  expect(facts(bob)(work.id)).toEqual({ viewed: false, submitted: false, score: null });
});

test("lockedItemIds: an item in a module whose prerequisite is not finished is locked, until the student finishes it", async () => {
  const a = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Prereq A" }) });
  const b = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Locked B", prereqIds: [a.id] }) });
  const mkFile = async (name: string) => (await db.file.create({ data: { sectionId: s1, ownerId: teacher, name, mime: "text/plain", size: 1, path: "x" } })).id;
  const must = await m.saveItem({ sectionId: s1, moduleId: a.id, actorId: teacher, fields: item({ type: "page", title: "Notes", refId: pageId, requirement: "must_view" }) });
  const file = await m.saveItem({ sectionId: s1, moduleId: b.id, actorId: teacher, fields: item({ type: "file", title: "Slides", refId: await mkFile("slides.txt") }) });
  const now = new Date(Date.UTC(2026, 8, 1));
  expect((await m.lockedItemIds(s1, ann, now)).has(file.id)).toBe(true);
  await m.markViewed(must.id, ann, now);
  expect((await m.lockedItemIds(s1, ann, now)).has(file.id)).toBe(false);
  expect((await m.lockedItemIds(s1, bob, now)).has(file.id)).toBe(true); // bob has not done it
  const later = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Opens later", unlockAt: new Date(Date.UTC(2026, 9, 1)) }) });
  const dated = await m.saveItem({ sectionId: s1, moduleId: later.id, actorId: teacher, fields: item({ type: "file", title: "Later", refId: await mkFile("later.txt") }) });
  expect((await m.lockedItemIds(s1, ann, now)).has(dated.id)).toBe(true); // an unlock date in the future locks it too
});

test("contentLocked: a page, assignment, quiz or discussion is locked when every module item holding it is locked", async () => {
  const quiz = await db.quiz.create({ data: { sectionId: s1, title: "Q", published: true } });
  const asg = await db.assignment.create({ data: { sectionId: s1, title: "Locked work", points: 5, published: true } }); // not used in any other module
  const disc = await db.discussion.create({ data: { sectionId: s1, authorId: teacher, title: "D", bodyHtml: "", published: true } });
  const free = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Open now" }) });
  const later = await m.saveModule({ sectionId: s1, actorId: teacher, fields: fields({ name: "Opens in Oct", unlockAt: new Date(Date.UTC(2026, 9, 1)) }) });
  const put = (moduleId: number, type: string, refId: number) => m.saveItem({ sectionId: s1, moduleId, actorId: teacher, fields: item({ type, title: type, refId }) });
  const solo = await db.page.create({ data: { sectionId: s1, slug: "solo", title: "Solo", published: true } });
  const both = await db.page.create({ data: { sectionId: s1, slug: "both", title: "Both", published: true } });
  const loose = await db.page.create({ data: { sectionId: s1, slug: "loose", title: "Loose", published: true } });
  await put(later.id, "page", solo.id); await put(later.id, "assignment", asg.id); await put(later.id, "quiz", quiz.id); await put(later.id, "discussion", disc.id);
  await put(later.id, "page", both.id); await put(free.id, "page", both.id);
  const now = new Date(Date.UTC(2026, 8, 1));
  for (const [type, id] of [["page", solo.id], ["assignment", asg.id], ["quiz", quiz.id], ["discussion", disc.id]] as const) expect(await m.contentLocked(s1, ann, now, type, id), type).toBe(true);
  expect(await m.contentLocked(s1, ann, now, "page", both.id)).toBe(false); // also in an open module
  expect(await m.contentLocked(s1, ann, now, "page", loose.id)).toBe(false); // in no module
  expect(await m.contentLocked(s1, ann, new Date(Date.UTC(2026, 9, 2)), "page", solo.id)).toBe(false); // the date has passed
});
