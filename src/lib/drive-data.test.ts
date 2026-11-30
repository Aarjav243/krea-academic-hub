import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Section 1: teacher, students ann + bob. Section 2 is another course of the same teacher. Drive files: ann's own, bob's own, one shared in each section.
const dir = mkdtempSync(join(tmpdir(), "krea-drive-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let d: typeof import("./drive-data");
let a: typeof import("./assignment-data");
const T = (day: number, h = 0) => new Date(Date.UTC(2026, 7, day, h));
let s1 = 0, s2 = 0, teacher = 0, ann = 0, bob = 0, annFile = 0, bobFile = 0, shared1 = 0, shared2 = 0, withFile = 0, textOnly = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  d = await import("./drive-data");
  a = await import("./assignment-data");
  const user = async (n: string) => (await db.user.create({ data: { email: `${n}@t.test`, name: n, passwordHash: "x" } })).id;
  [teacher, ann, bob] = [await user("teacher"), await user("ann"), await user("bob")];
  const term = await db.term.create({ data: { name: "T", startDate: T(1), endDate: T(30) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  for (const s of [s1, s2]) await db.enrollment.create({ data: { userId: teacher, sectionId: s, role: "TEACHER" } });
  for (const u of [ann, bob]) await db.enrollment.create({ data: { userId: u, sectionId: s1, role: "STUDENT" } });
  const file = async (ownerId: number, name: string, sectionId: number | null) => (await db.driveFile.create({ data: { ownerId, sectionId, name, kind: "doc", modifiedAt: T(20) } })).id;
  annFile = await file(ann, "Ann essay", null);
  bobFile = await file(bob, "Bob essay", null);
  shared1 = await file(teacher, "Reading list", s1);
  shared2 = await file(teacher, "Other course list", s2);
  const mk = (title: string, submissionTypes: string) => db.assignment.create({ data: { sectionId: s1, title, points: 10, published: true, submissionTypes, dueAt: T(28) } }).then((x) => x.id);
  withFile = await mk("Essay", "file,text");
  textOnly = await mk("Reflection", "text");
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("the Drive page shows what is shared with the course and the person's own files, never someone else's", async () => {
  const list = await d.listDrive(s1, ann);
  expect(list.shared.map((f) => f.name)).toEqual(["Reading list"]);
  expect(list.mine.map((f) => f.name)).toEqual(["Ann essay"]);
});

test("a hand-in can attach an own or shared Drive file, and nothing else", async () => {
  const now = T(26, 10);
  await expect(a.submitWork({ assignmentId: withFile, userId: ann, now, driveFileId: bobFile })).rejects.toThrow("That Drive file is not available to you.");
  await expect(a.submitWork({ assignmentId: withFile, userId: ann, now, driveFileId: shared2 })).rejects.toThrow("That Drive file is not available to you.");
  await expect(a.submitWork({ assignmentId: withFile, userId: ann, now, driveFileId: 99999 })).rejects.toThrow("That Drive file is not available to you.");
  await a.submitWork({ assignmentId: withFile, userId: ann, now, driveFileId: annFile });
  await a.submitWork({ assignmentId: withFile, userId: bob, now, driveFileId: shared1 });
  const attempt = await db.submissionAttempt.findFirstOrThrow({ where: { submission: { assignmentId: withFile, userId: ann } } });
  expect(attempt.driveFileId).toBe(annFile);
  expect(attempt.fileId).toBeNull();
});

test("a Drive file is a file hand-in, so an assignment that does not take files refuses it", async () => {
  await expect(a.submitWork({ assignmentId: textOnly, userId: ann, now: T(26, 10), driveFileId: annFile })).rejects.toThrow("That kind of submission is not allowed");
});
