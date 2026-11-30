import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Two sections of one course. Both have the same teacher; section 1 has students ann and bob, section 2 has student cat.
const dir = mkdtempSync(join(tmpdir(), "krea-announce-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let a: typeof import("./announcements-data");
let s1 = 0, s2 = 0, teacher = 0, ann = 0, bob = 0, cat = 0;
const now = new Date(Date.UTC(2026, 7, 26, 12));
const h = (n: number) => new Date(now.getTime() + n * 3_600_000);
const fields = (o: Partial<import("./announcements-data").AnnouncementFields> = {}) => ({ title: "Welcome", bodyHtml: "<p>Hello</p>", postAt: now, availableUntil: null, commentsOn: true, ...o });
const post = (o: Partial<import("./announcements-data").AnnouncementFields> = {}, sectionIds = [s1]) => a.postAnnouncement({ sectionIds, actorId: teacher, now, fields: fields(o) });
const bell = (userId: number) => db.notification.findMany({ where: { userId } });

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  a = await import("./announcements-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [teacher, ann, bob, cat] = [await mk("teacher"), await mk("ann"), await mk("bob"), await mk("cat")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  for (const s of [s1, s2]) await db.enrollment.create({ data: { userId: teacher, sectionId: s, role: "TEACHER" } });
  for (const u of [ann, bob]) await db.enrollment.create({ data: { userId: u, sectionId: s1, role: "STUDENT" } });
  await db.enrollment.create({ data: { userId: cat, sectionId: s2, role: "STUDENT" } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("an announcement needs a title, a sensible available-until date, and at least one section", async () => {
  await expect(post({ title: " " })).rejects.toThrow("title");
  await expect(post({ availableUntil: h(-1) })).rejects.toThrow("after");
  await expect(a.postAnnouncement({ sectionIds: [], actorId: teacher, now, fields: fields() })).rejects.toThrow("section");
});

test("one post can go to several sections; each section's students get a notification", async () => {
  const ids = await post({ title: "Exam week" }, [s1, s2]);
  expect(ids).toHaveLength(2);
  expect((await db.announcement.findMany({ where: { id: { in: ids } }, orderBy: { sectionId: "asc" } })).map((x) => x.sectionId)).toEqual([s1, s2]);
  expect((await bell(ann)).filter((n) => n.title.includes("Exam week")).length).toBe(1);
  expect((await bell(cat)).filter((n) => n.title.includes("Exam week")).length).toBe(1);
  expect((await bell(teacher)).length).toBe(0); // the poster is not told about their own post
});

test("if the notices cannot be written, the announcement is not posted either", async () => {
  await db.$executeRawUnsafe(`CREATE TRIGGER no_notices BEFORE INSERT ON Notification BEGIN SELECT RAISE(ABORT, 'boom'); END`);
  try {
    await expect(post({ title: "Half posted" })).rejects.toThrow();
  } finally {
    await db.$executeRawUnsafe(`DROP TRIGGER no_notices`);
  }
  expect(await db.announcement.count({ where: { title: "Half posted" } })).toBe(0);
  expect(await db.changeLog.count({ where: { newValue: { contains: "Half posted" } } })).toBe(0);
});

test("a delayed announcement does not notify anyone yet", async () => {
  const [id] = await post({ title: "Later", postAt: h(48) });
  expect((await db.announcement.findUniqueOrThrow({ where: { id } })).postAt.getTime()).toBe(h(48).getTime());
  expect((await bell(bob)).some((n) => n.title.includes("Later"))).toBe(false);
});

test("reading marks an announcement read, once; Mark All as Read covers only live ones of this course", async () => {
  const [one] = await post({ title: "One" });
  const [two] = await post({ title: "Two" });
  const [later] = await post({ title: "Not yet", postAt: h(5) });
  const [other] = await post({ title: "Other course" }, [s2]);
  await a.markRead({ userId: bob, sectionId: s1, announcementId: one });
  await a.markRead({ userId: bob, sectionId: s1, announcementId: one }); // again: no error, no duplicate
  expect(await db.announcementRead.count({ where: { userId: bob, announcementId: one } })).toBe(1);
  await expect(a.markRead({ userId: bob, sectionId: s1, announcementId: other })).rejects.toThrow("not found");

  await a.markAllRead({ userId: bob, sectionId: s1, now });
  const read = (await db.announcementRead.findMany({ where: { userId: bob } })).map((r) => r.announcementId);
  expect(read).toContain(one);
  expect(read).toContain(two);
  expect(read).not.toContain(later); // still scheduled
  expect(read).not.toContain(other); // another course
  expect(await db.announcementRead.count({ where: { userId: ann } })).toBe(0); // other people's dots are not touched
});

test("replies: a student can reply while comments are on, not when they are off; staff always can; the author is told", async () => {
  const [open] = await post({ title: "Open thread" });
  const [shut] = await post({ title: "Closed thread", commentsOn: false });
  const reply = (id: number, userId: number, isStaff: boolean, body = "<p>ok</p>") => a.addReply({ sectionId: s1, announcementId: id, userId, isStaff, bodyHtml: body, now });
  await reply(open, ann, false);
  await expect(reply(shut, ann, false)).rejects.toThrow("turned off");
  await expect(reply(open, ann, false, "<p> </p>")).rejects.toThrow("Write");
  await expect(a.addReply({ sectionId: s1, announcementId: open, userId: cat, isStaff: false, bodyHtml: "<p>hi</p>", now })).rejects.toThrow("members"); // cat is in the other section
  await reply(shut, teacher, true);
  expect(await db.announcementReply.count({ where: { announcementId: open } })).toBe(1);
  expect((await bell(teacher)).some((n) => n.title.includes("Open thread"))).toBe(true);
  expect(await db.announcementReply.count({ where: { announcementId: shut } })).toBe(1);
});

test("a student cannot reply to a scheduled or closed announcement", async () => {
  const [later] = await post({ title: "Soon", postAt: h(5) });
  const [done] = await post({ title: "Over", postAt: h(-5), availableUntil: h(-1) });
  const reply = (id: number) => a.addReply({ sectionId: s1, announcementId: id, userId: ann, isStaff: false, bodyHtml: "<p>hi</p>", now });
  await expect(reply(later)).rejects.toThrow("not found");
  await expect(reply(done)).rejects.toThrow("not found");
});

test("only the writer or staff can delete a reply; deleting an announcement removes its replies and reads", async () => {
  const [id] = await post({ title: "To delete" });
  await a.addReply({ sectionId: s1, announcementId: id, userId: ann, isStaff: false, bodyHtml: "<p>mine</p>", now });
  await a.markRead({ userId: bob, sectionId: s1, announcementId: id });
  const r = await db.announcementReply.findFirstOrThrow({ where: { announcementId: id } });
  await expect(a.deleteReply({ sectionId: s1, replyId: r.id, userId: bob, isStaff: false })).rejects.toThrow("your own");
  await a.deleteAnnouncement({ sectionId: s1, id, actorId: teacher });
  expect(await db.announcement.findUnique({ where: { id } })).toBeNull();
  expect(await db.announcementReply.count({ where: { announcementId: id } })).toBe(0);
  expect(await db.announcementRead.count({ where: { announcementId: id } })).toBe(0);
});

test("editing changes the row and is logged; posting is logged too", async () => {
  const [id] = await post({ title: "Draft title" });
  await a.editAnnouncement({ sectionId: s1, id, actorId: teacher, now, fields: fields({ title: "Final title", commentsOn: false }) });
  expect((await db.announcement.findUniqueOrThrow({ where: { id } })).commentsOn).toBe(false);
  await expect(a.editAnnouncement({ sectionId: s2, id, actorId: teacher, now, fields: fields() })).rejects.toThrow("not found");
  const rows = await db.changeLog.findMany({ where: { sectionId: s1, recordType: "announcement" } });
  expect(rows.some((r) => r.newValue.includes("Final title") && r.newValue.includes("comments off"))).toBe(true);
  expect(rows.some((r) => r.newValue.startsWith("Posted"))).toBe(true);
});
