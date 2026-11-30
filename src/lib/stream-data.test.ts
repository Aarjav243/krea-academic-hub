import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "krea-stream-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let s: typeof import("./stream-data");
let s1 = 0, s12 = 0, teacher = 0;
const now = new Date(Date.UTC(2026, 7, 26, 12));
const h = (n: number) => new Date(now.getTime() + n * 3_600_000);

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  s = await import("./stream-data");
  teacher = (await db.user.create({ data: { email: "t@t.test", name: "teacher", passwordHash: "x" } })).id;
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { id: 1, courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s12 = (await db.section.create({ data: { id: 12, courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  const base = { sectionId: s1, authorId: teacher };
  await db.announcement.create({ data: { ...base, title: "Live note", bodyHtml: "x", postAt: h(-5) } });
  await db.announcement.create({ data: { ...base, title: "Later note", bodyHtml: "x", postAt: h(5) } });
  await db.assignment.create({ data: { sectionId: s1, title: "Published task", published: true, createdAt: h(-4) } });
  await db.assignment.create({ data: { sectionId: s1, title: "Draft task", published: false, createdAt: h(-3) } });
  await db.discussion.create({ data: { ...base, title: "Open talk", published: true, createdAt: h(-2) } });
  await db.discussion.create({ data: { ...base, title: "Delayed talk", published: true, delayedPostAt: h(9), createdAt: h(-1) } });
  await db.quiz.create({ data: { sectionId: s1, title: "Hidden quiz", published: false } });
  await db.quiz.create({ data: { sectionId: s1, title: "Open quiz", published: true } });
  await db.assignment.create({ data: { sectionId: s12, title: "Other course task", published: true } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("the stream shows only live, published items of this course, newest first; staff also see the hidden ones", async () => {
  const student = (await s.courseStream({ sectionId: s1, now, isStaff: false })).map((i) => i.title);
  expect(student).toEqual(expect.arrayContaining(["Live note", "Published task", "Open talk", "Open quiz"]));
  expect(student).toHaveLength(4);
  expect(student.indexOf("Open talk")).toBeLessThan(student.indexOf("Published task")); // -2h before -4h
  const staff = (await s.courseStream({ sectionId: s1, now, isStaff: true })).map((i) => i.title);
  expect(staff).toEqual(expect.arrayContaining(["Later note", "Draft task", "Delayed talk", "Hidden quiz"]));
  expect(staff).not.toContain("Other course task");
});

test("course notices keep only this course: course 12 does not match course 1", async () => {
  const mk = (title: string, link: string | null) => db.notification.create({ data: { userId: teacher, kind: "x", title, link } });
  await mk("In one", "/courses/1/assignments/4");
  await mk("In twelve", "/courses/12/assignments/4");
  await mk("Plain", null);
  await mk("Account", "/account/shared");
  expect((await s.courseNotices(teacher, 1)).map((n) => n.title)).toEqual(["In one"]);
  expect((await s.courseNotices(teacher, 12)).map((n) => n.title)).toEqual(["In twelve"]);
});
