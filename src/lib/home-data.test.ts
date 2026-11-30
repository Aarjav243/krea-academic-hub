import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "krea-home-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let h: typeof import("./home-data");
let ann = 0, bob = 0, sectionId = 0, otherSectionId = 0;
const T = (day: number) => new Date(Date.UTC(2026, 7, day));

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  h = await import("./home-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  ann = await mk("ann");
  bob = await mk("bob");
  const term = await db.term.create({ data: { name: "T", startDate: T(1), endDate: T(30) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  sectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  otherSectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  await db.enrollment.create({ data: { userId: ann, sectionId, role: "STUDENT" } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const note = (userId: number, title: string) => db.notification.create({ data: { userId, kind: "graded", title } });
const unread = (userId: number) => db.notification.count({ where: { userId, readAt: null } });

test("mark one as read touches only that row, and only if it is yours", async () => {
  const a1 = await note(ann, "a1"), a2 = await note(ann, "a2"), b1 = await note(bob, "b1");
  await h.markRead(ann, b1.id); // someone else's row: nothing happens
  expect(await unread(bob)).toBe(1);
  await h.markRead(ann, a1.id);
  expect(await unread(ann)).toBe(1);
  expect((await db.notification.findUniqueOrThrow({ where: { id: a2.id } })).readAt).toBeNull();
});

test("mark all as read clears mine and leaves other people's alone", async () => {
  await note(ann, "a3");
  await h.markRead(ann);
  expect(await unread(ann)).toBe(0);
  expect(await unread(bob)).toBe(1);
});

test("the list is newest first and counts only unread", async () => {
  await note(ann, "newest");
  const r = await h.listNotifications(ann);
  expect(r.unread).toBe(1);
  expect(r.items[0]).toMatchObject({ title: "newest", read: false });
  expect(r.items.length).toBe(4);
});

test("a star can be put on and taken off a course you are in, and not on one you are not in", async () => {
  expect(await h.toggleFavorite(ann, sectionId)).toBe(true);
  expect(await db.favoriteCourse.count({ where: { userId: ann } })).toBe(1);
  expect(await h.toggleFavorite(ann, sectionId)).toBe(false);
  expect(await db.favoriteCourse.count({ where: { userId: ann } })).toBe(0);
  await expect(h.toggleFavorite(ann, otherSectionId)).rejects.toThrow("not in this course");
  expect(await db.favoriteCourse.count()).toBe(0);
});
