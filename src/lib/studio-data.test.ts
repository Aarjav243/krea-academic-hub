import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Section 1: teacher, students ann + bob. Section 2: the teacher's other course.
const dir = mkdtempSync(join(tmpdir(), "krea-studio-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let s: typeof import("./studio-data");
const T = (day: number) => new Date(Date.UTC(2026, 7, day));
const clip = (name = "clip.webm") => new File([new Uint8Array([1, 2, 3, 4])], name, { type: "video/webm" });
let s1 = 0, s2 = 0, teacher = 0, ann = 0, bob = 0, annClip = 0, teacherClip = 0, annFile = 0, teacherFile = 0;
const paths: string[] = [];

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  s = await import("./studio-data");
  const user = async (n: string) => (await db.user.create({ data: { email: `${n}@t.test`, name: n, passwordHash: "x" } })).id;
  [teacher, ann, bob] = [await user("teacher"), await user("ann"), await user("bob")];
  const term = await db.term.create({ data: { name: "T", startDate: T(1), endDate: T(30) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  for (const x of [s1, s2]) await db.enrollment.create({ data: { userId: teacher, sectionId: x, role: "TEACHER" } });
  for (const u of [ann, bob]) await db.enrollment.create({ data: { userId: u, sectionId: s1, role: "STUDENT" } });
  annClip = await s.saveStudio({ sectionId: s1, ownerId: ann, title: "Ann demo", file: clip(), shared: false });
  teacherClip = await s.saveStudio({ sectionId: s1, ownerId: teacher, title: "Lecture 1", file: clip("lecture.webm"), shared: true });
  annFile = (await db.studioMedia.findUniqueOrThrow({ where: { id: annClip } })).fileId;
  teacherFile = (await db.studioMedia.findUniqueOrThrow({ where: { id: teacherClip } })).fileId;
  for (const f of await db.file.findMany()) paths.push(f.path);
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
  for (const p of paths) rmSync(join("storage", p), { force: true });
});

test("saving a recording keeps the video as a file and a Studio row", async () => {
  const row = await db.studioMedia.findUniqueOrThrow({ where: { id: annClip } });
  expect(row).toMatchObject({ sectionId: s1, ownerId: ann, title: "Ann demo", shared: false });
  const file = await db.file.findUniqueOrThrow({ where: { id: row.fileId } });
  expect(file).toMatchObject({ ownerId: ann, sectionId: s1, mime: "video/webm", listed: false });
  await expect(s.saveStudio({ sectionId: s1, ownerId: ann, title: "", file: clip(), shared: false })).rejects.toThrow("Give the recording a title.");
});

test("Studio lists only the person's own recordings in that course", async () => {
  expect((await s.listStudio(s1, ann)).map((m) => m.title)).toEqual(["Ann demo"]);
  expect((await s.listStudio(s1, bob))).toEqual([]);
  expect((await s.listStudio(s2, ann))).toEqual([]);
});

test("a recording can be added to a comment only by its owner, in its own course", async () => {
  expect(await s.checkStudio(annClip, ann, s1)).toBe(annFile);
  await expect(s.checkStudio(annClip, bob, s1)).rejects.toThrow("That recording is not available to you.");
  await expect(s.checkStudio(annClip, ann, s2)).rejects.toThrow("That recording is not available to you.");
  await expect(s.checkStudio(99999, ann, s1)).rejects.toThrow("That recording is not available to you.");
});

test("only a recording a teacher made for the course is open to the whole course", async () => {
  expect(await s.isSharedStudio(teacherFile)).toBe(true);
  expect(await s.isSharedStudio(annFile)).toBe(false); // a student's own video stays private to them and staff
  expect(await s.isSharedStudio(424242)).toBe(false);
});
