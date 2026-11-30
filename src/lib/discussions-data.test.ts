import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Section 1: teacher, students ann and bob. Section 2 (same teacher) has rubrics from "another course section".
const dir = mkdtempSync(join(tmpdir(), "krea-discuss-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

type Fields = import("./discussions-data").DiscussionFields;
let db: typeof import("./db").db;
let d: typeof import("./discussions-data");
let rubrics: typeof import("./rubrics-data");
let s1 = 0, s2 = 0, teacher = 0, ann = 0, bob = 0, outsider = 0;
const now = new Date(Date.UTC(2026, 7, 26, 12));
const h = (n: number) => new Date(now.getTime() + n * 3_600_000);
const fields = (o: Partial<Fields> = {}): Fields => ({ title: "Week 1", bodyHtml: "<p>Talk</p>", anonymous: "off", mustReplyFirst: false, allowLiking: false, published: true, peerReview: false, graded: false, points: 0, dueAt: null, delayedPostAt: null, lockAt: null, ...o });
const make = async (o: Partial<Fields> = {}) => (await d.saveDiscussion({ sectionId: s1, actorId: teacher, fields: fields(o) })).id;
const say = (discussionId: number, userId: number, o: { parentId?: number | null; bodyHtml?: string; anonymous?: boolean } = {}) =>
  d.postEntry({ sectionId: s1, discussionId, userId, parentId: o.parentId ?? null, bodyHtml: o.bodyHtml ?? "<p>Hi</p>", anonymous: o.anonymous ?? false, fileId: null, now });

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  d = await import("./discussions-data");
  rubrics = await import("./rubrics-data");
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

test("a bad discussion is refused and nothing is written; an ungraded one makes no assignment", async () => {
  await expect(d.saveDiscussion({ sectionId: s1, actorId: teacher, fields: fields({ title: " " }) })).rejects.toThrow("title");
  expect(await db.discussion.count()).toBe(0);
  const id = await make();
  expect((await db.discussion.findUniqueOrThrow({ where: { id } })).assignmentId).toBeNull();
  expect(await db.assignment.count()).toBe(0);
});

test("a graded discussion gets an assignment that follows it; a rubric from another section is refused", async () => {
  const id = await make({ graded: true, points: 10, dueAt: h(48), title: "Graded talk" });
  const a = await db.assignment.findFirstOrThrow({ where: { title: "Graded talk" } });
  const disc = await db.discussion.findUniqueOrThrow({ where: { id } });
  expect(disc.assignmentId).toBe(a.id);
  expect([a.submissionTypes, a.points, a.published, a.sectionId]).toEqual(["discussion", 10, true, s1]);
  expect(a.dueAt).toEqual(h(48));

  await d.saveDiscussion({ sectionId: s1, id, actorId: teacher, fields: fields({ graded: true, points: 20, title: "Graded talk 2", published: false }) });
  const again = await db.assignment.findUniqueOrThrow({ where: { id: a.id } });
  expect([again.title, again.points, again.published]).toEqual(["Graded talk 2", 20, false]);
  expect(await db.assignment.count({ where: { submissionTypes: "discussion" } })).toBe(1);

  const other = await rubrics.saveRubric({ sectionId: s2, actorId: teacher, title: "Other", criteria: [{ id: null, description: "X", points: 1, ratings: [{ points: 1, description: "ok" }] }] });
  await expect(d.saveDiscussion({ sectionId: s1, id, actorId: teacher, fields: fields({ graded: true, points: 20, rubricId: other }) })).rejects.toThrow("rubric");
  const mine = await rubrics.saveRubric({ sectionId: s1, actorId: teacher, title: "Mine", criteria: [{ id: null, description: "X", points: 1, ratings: [{ points: 1, description: "ok" }] }] });
  await d.saveDiscussion({ sectionId: s1, id, actorId: teacher, fields: fields({ graded: true, points: 20, rubricId: mine, rubricForGrading: true }) });
  expect((await db.assignment.findUniqueOrThrow({ where: { id: a.id } })).rubricId).toBe(mine);
});

test("turning grading off removes the empty assignment; once grades exist it is refused", async () => {
  const id = await make({ graded: true, points: 5, title: "Ungrade me" });
  await d.saveDiscussion({ sectionId: s1, id, actorId: teacher, fields: fields({ graded: false, title: "Ungrade me" }) });
  expect((await db.discussion.findUniqueOrThrow({ where: { id } })).assignmentId).toBeNull();
  expect(await db.assignment.count({ where: { title: "Ungrade me" } })).toBe(0);

  const g = await make({ graded: true, points: 5, title: "Has grades" });
  const aid = (await db.discussion.findUniqueOrThrow({ where: { id: g } })).assignmentId!;
  await say(g, ann);
  const sub = await db.submission.findFirstOrThrow({ where: { assignmentId: aid, userId: ann } });
  await db.gradeEntry.create({ data: { submissionId: sub.id, score: 4, graderId: teacher } });
  await expect(d.saveDiscussion({ sectionId: s1, id: g, actorId: teacher, fields: fields({ graded: false, title: "Has grades" }) })).rejects.toThrow("grades");
  await expect(d.deleteDiscussion({ sectionId: s1, id: g })).rejects.toThrow("grades");
  expect(await db.discussion.count({ where: { id: g } })).toBe(1);
});

test("students can post only when it is open; staff posts follow the same rule; outsiders are refused", async () => {
  const open = await make();
  await say(open, ann);
  await expect(say(open, outsider)).rejects.toThrow("not in this course");
  await expect(say(open, ann, { bodyHtml: "<p> </p>" })).rejects.toThrow("Write");
  for (const o of [{ published: false }, { delayedPostAt: h(5) }, { lockAt: h(-1) }]) {
    const id = await make(o);
    await expect(say(id, ann)).rejects.toThrow();
    await expect(say(id, teacher)).rejects.toThrow();
  }
  const closed = await make();
  await d.setDiscussionFlags({ sectionId: s1, id: closed, flags: { closed: true } });
  await expect(say(closed, ann)).rejects.toThrow("closed");
  await d.setDiscussionFlags({ sectionId: s1, id: closed, flags: { closed: false, pinned: true } });
  await say(closed, ann);
  expect((await db.discussion.findUniqueOrThrow({ where: { id: closed } })).pinned).toBe(true);
});

test("replies need a live post in the same discussion; must-reply-first stops a student replying before posting", async () => {
  const id = await make({ mustReplyFirst: true });
  const top = await say(id, teacher);
  await expect(say(id, ann, { parentId: top.id })).rejects.toThrow("own post first");
  await say(id, ann);
  const reply = await say(id, ann, { parentId: top.id });
  expect(reply.parentId).toBe(top.id);

  const other = await make();
  await expect(say(other, ann, { parentId: top.id })).rejects.toThrow("not found");
  await d.deleteEntry({ sectionId: s1, entryId: top.id, userId: teacher });
  await expect(say(id, bob, { parentId: top.id })).rejects.toThrow("not found");
});

test("the anonymous flag is kept only for a student in a partly anonymous discussion", async () => {
  const partial = await make({ anonymous: "partial" });
  expect((await say(partial, ann, { anonymous: true })).anonymous).toBe(true);
  expect((await say(partial, teacher, { anonymous: true })).anonymous).toBe(false);
  const off = await make({ anonymous: "off" });
  expect((await say(off, ann, { anonymous: true })).anonymous).toBe(false);
});

test("you can edit and delete your own post; others cannot; staff can delete any, and it is logged", async () => {
  const id = await make();
  const p = await say(id, ann, { bodyHtml: "<p>first</p>" });
  await expect(d.editEntry({ sectionId: s1, entryId: p.id, userId: bob, bodyHtml: "<p>hijack</p>", now })).rejects.toThrow("your own");
  await d.editEntry({ sectionId: s1, entryId: p.id, userId: ann, bodyHtml: "<p>second</p>", now: h(1) });
  const edited = await db.discussionEntry.findUniqueOrThrow({ where: { id: p.id } });
  expect([edited.bodyHtml, edited.editedAt]).toEqual(["<p>second</p>", h(1)]);

  await expect(d.deleteEntry({ sectionId: s1, entryId: p.id, userId: bob })).rejects.toThrow("your own");
  await d.deleteEntry({ sectionId: s1, entryId: p.id, userId: ann });
  const gone = await db.discussionEntry.findUniqueOrThrow({ where: { id: p.id } });
  expect([gone.deleted, gone.bodyHtml]).toEqual([true, ""]);
  await expect(d.editEntry({ sectionId: s1, entryId: p.id, userId: ann, bodyHtml: "<p>back</p>", now })).rejects.toThrow("deleted");

  const q = await say(id, bob);
  await d.deleteEntry({ sectionId: s1, entryId: q.id, userId: teacher });
  expect(await db.changeLog.count({ where: { recordType: "discussion_delete", targetUserId: bob, sectionId: s1 } })).toBe(1);
  expect(await db.changeLog.count({ where: { recordType: "discussion_delete", targetUserId: ann } })).toBe(0); // deleting your own is not logged
});

test("likes toggle on and off, and only when the discussion allows liking", async () => {
  const no = await make({ allowLiking: false });
  const p0 = await say(no, ann);
  await expect(d.toggleLike({ sectionId: s1, entryId: p0.id, userId: bob })).rejects.toThrow("liking");
  const yes = await make({ allowLiking: true });
  const p = await say(yes, ann);
  expect(await d.toggleLike({ sectionId: s1, entryId: p.id, userId: bob })).toEqual({ liked: true });
  expect(await d.toggleLike({ sectionId: s1, entryId: p.id, userId: teacher })).toEqual({ liked: true });
  expect(await db.discussionLike.count({ where: { entryId: p.id } })).toBe(2);
  expect(await d.toggleLike({ sectionId: s1, entryId: p.id, userId: bob })).toEqual({ liked: false });
  expect(await db.discussionLike.count({ where: { entryId: p.id } })).toBe(1);
});

test("a report is logged with its reason and the teachers are told", async () => {
  const id = await make({ title: "Rude thread" });
  const p = await say(id, ann);
  await expect(d.reportEntry({ sectionId: s1, entryId: p.id, userId: bob, reason: " " })).rejects.toThrow("reason");
  await d.reportEntry({ sectionId: s1, entryId: p.id, userId: bob, reason: "Unkind" });
  const log = await db.changeLog.findFirstOrThrow({ where: { recordType: "discussion_report", targetUserId: ann } });
  expect([log.actorId, log.reason, log.sectionId]).toEqual([bob, "Unkind", s1]);
  const bell = await db.notification.findMany({ where: { userId: teacher, kind: "report" } });
  expect(bell).toHaveLength(1);
  expect(bell[0].link).toBe(`/courses/${s1}/discussions/${id}`);
  expect(await db.notification.count({ where: { userId: ann, kind: "report" } })).toBe(0);
});

test("in a graded discussion a student's first post becomes their submission; later posts add none; staff posts add none", async () => {
  const id = await make({ graded: true, points: 10, title: "Counts" });
  const aid = (await db.discussion.findUniqueOrThrow({ where: { id } })).assignmentId!;
  await say(id, teacher);
  expect(await db.submission.count({ where: { assignmentId: aid } })).toBe(0);
  await say(id, ann, { bodyHtml: "<p>my view</p>" });
  await say(id, ann, { bodyHtml: "<p>more</p>" });
  const sub = await db.submission.findFirstOrThrow({ where: { assignmentId: aid, userId: ann }, include: { attempts: true } });
  expect([sub.status, sub.submittedAt, sub.attempts.length]).toEqual(["submitted", now, 1]);
  expect(sub.attempts[0].bodyText).toContain("my view");

  await db.gradeEntry.create({ data: { submissionId: sub.id, score: 8, graderId: teacher } });
  await db.submission.update({ where: { id: sub.id }, data: { status: "graded" } });
  await say(id, ann, { bodyHtml: "<p>after grading</p>" });
  expect((await db.submission.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe("graded"); // a late post does not undo the grade status
});

test("deleting a discussion removes its posts and likes; a graded one with no grades takes its assignment along", async () => {
  const id = await make({ graded: true, points: 3, title: "Bye", allowLiking: true });
  const aid = (await db.discussion.findUniqueOrThrow({ where: { id } })).assignmentId!;
  const p = await say(id, ann);
  await d.toggleLike({ sectionId: s1, entryId: p.id, userId: bob });
  await d.setEntriesRead({ sectionId: s1, discussionId: id, userId: bob, entryIds: "all", read: true });
  await d.deleteDiscussion({ sectionId: s1, id });
  expect(await db.discussion.count({ where: { id } })).toBe(0);
  expect(await db.discussionEntry.count({ where: { discussionId: id } })).toBe(0);
  expect(await db.discussionLike.count({ where: { entryId: p.id } })).toBe(0);
  expect(await db.discussionEntryRead.count({ where: { entryId: p.id } })).toBe(0);
  expect(await db.assignment.count({ where: { id: aid } })).toBe(0);
  expect(await db.submission.count({ where: { assignmentId: aid } })).toBe(0);
});

test("a discussion from another section is not found", async () => {
  const id = await make();
  await expect(d.deleteDiscussion({ sectionId: s2, id })).rejects.toThrow("not found");
  await expect(d.setDiscussionFlags({ sectionId: s2, id, flags: { pinned: true } })).rejects.toThrow("not found");
});

test("read marks: others' posts start unread, own posts never, mark all and mark unread work per person", async () => {
  const id = await make();
  const a1 = await say(id, ann), a2 = await say(id, ann), b1 = await say(id, bob);
  const unread = async (userId: number) => (await d.unreadEntryIds({ discussionId: id, userId })).sort();
  expect(await unread(bob)).toEqual([a1.id, a2.id]);
  expect(await unread(ann)).toEqual([b1.id]);

  await d.setEntriesRead({ sectionId: s1, discussionId: id, userId: bob, entryIds: [a1.id], read: true });
  expect(await unread(bob)).toEqual([a2.id]);
  await d.setEntriesRead({ sectionId: s1, discussionId: id, userId: bob, entryIds: "all", read: true });
  expect(await unread(bob)).toEqual([]);
  expect(await unread(ann)).toEqual([b1.id]); // ann's marks are her own
  await d.setEntriesRead({ sectionId: s1, discussionId: id, userId: bob, entryIds: [a2.id], read: false });
  expect(await unread(bob)).toEqual([a2.id]);
  await expect(d.setEntriesRead({ sectionId: s1, discussionId: id, userId: outsider, entryIds: "all", read: true })).rejects.toThrow("not in this course");
});

test("an attachment must be the poster's own upload in this course; course members open it, outsiders do not", async () => {
  const id = await make();
  const file = (ownerId: number, sectionId: number | null) => db.file.create({ data: { ownerId, sectionId, name: "n.pdf", mime: "application/pdf", size: 1, path: "x" } });
  const mine = await file(ann, s1), bobs = await file(bob, s1), otherCourse = await file(ann, s2);
  const post = (userId: number, fileId: number) => d.postEntry({ sectionId: s1, discussionId: id, userId, parentId: null, bodyHtml: "<p>see</p>", anonymous: false, fileId, now });
  await expect(post(ann, bobs.id)).rejects.toThrow("attachment");
  await expect(post(ann, otherCourse.id)).rejects.toThrow("attachment");
  const e = await post(ann, mine.id);
  expect(e.fileId).toBe(mine.id);
  expect(await d.canOpenDiscussionFile(mine.id, bob)).toBe(true);
  expect(await d.canOpenDiscussionFile(mine.id, outsider)).toBe(false);
  expect(await d.canOpenDiscussionFile(bobs.id, ann)).toBe(false); // not attached to any post
  await d.deleteEntry({ sectionId: s1, entryId: e.id, userId: ann });
  expect(await d.canOpenDiscussionFile(mine.id, bob)).toBe(false); // a deleted post gives its file up
});
