import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Two courses, a teacher who owns course files and a student with a few personal files.
const dir = mkdtempSync(join(tmpdir(), "krea-files-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let f: typeof import("./files-data");
let s1 = 0, s2 = 0, teacher = 0, ann = 0;
const course = (sectionId = s1) => ({ sectionId });
const mkFile = (name: string, o: Record<string, unknown> = {}) =>
  db.file.create({ data: { sectionId: s1, ownerId: teacher, name, mime: "text/plain", size: 100, path: "x", listed: true, ...o } });

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  f = await import("./files-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [teacher, ann] = [await mk("teacher"), await mk("ann")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const c = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: c.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: c.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a folder is added, renamed, and two folders in one place cannot share a name", async () => {
  await f.createFolder({ scope: course(), parentId: null, name: "Lectures", actorId: teacher });
  await expect(f.createFolder({ scope: course(), parentId: null, name: "lectures", actorId: teacher })).rejects.toThrow("already");
  await f.createFolder({ scope: course(s2), parentId: null, name: "Lectures", actorId: teacher }); // another course may reuse it
  const lec = await db.folder.findFirstOrThrow({ where: { sectionId: s1, name: "Lectures" } });
  await f.createFolder({ scope: course(), parentId: lec.id, name: "Week 1", actorId: teacher });
  await f.renameItem({ scope: course(), kind: "folder", id: lec.id, name: "Slides", actorId: teacher });
  expect((await db.folder.findUniqueOrThrow({ where: { id: lec.id } })).name).toBe("Slides");
  const log = await db.changeLog.findMany({ where: { recordType: "file", sectionId: s1 }, orderBy: { id: "asc" } });
  expect(log.map((l) => l.newValue)).toEqual(['Folder "Lectures" added', 'Folder "Week 1" added', 'Folder "Slides"']);
});

test("a folder of another course or person cannot be used", async () => {
  const other = await db.folder.findFirstOrThrow({ where: { sectionId: s2 } });
  await expect(f.createFolder({ scope: course(), parentId: other.id, name: "X", actorId: teacher })).rejects.toThrow("not found");
  await expect(f.renameItem({ scope: course(), kind: "folder", id: other.id, name: "Y", actorId: teacher })).rejects.toThrow("not found");
  await expect(f.createFolder({ scope: { ownerId: ann }, parentId: other.id, name: "Z", actorId: ann })).rejects.toThrow("not found");
});

test("a file moves into a folder and back; a folder cannot go inside itself", async () => {
  const slides = await db.folder.findFirstOrThrow({ where: { sectionId: s1, name: "Slides" } });
  const week = await db.folder.findFirstOrThrow({ where: { sectionId: s1, name: "Week 1" } });
  const file = await mkFile("notes.txt");
  await f.moveItem({ scope: course(), kind: "file", id: file.id, into: week.id, actorId: teacher });
  expect((await db.file.findUniqueOrThrow({ where: { id: file.id } })).folderId).toBe(week.id);
  await f.moveItem({ scope: course(), kind: "file", id: file.id, into: null, actorId: teacher });
  expect((await db.file.findUniqueOrThrow({ where: { id: file.id } })).folderId).toBeNull();
  await expect(f.moveItem({ scope: course(), kind: "folder", id: slides.id, into: week.id, actorId: teacher })).rejects.toThrow("inside itself");
  await expect(f.moveItem({ scope: course(), kind: "folder", id: slides.id, into: slides.id, actorId: teacher })).rejects.toThrow("inside itself");
});

test("a hand-in (not listed) never shows up as a course file and cannot be reached through these calls", async () => {
  const handIn = await mkFile("answers.txt", { listed: false });
  await expect(f.deleteItem({ scope: course(), kind: "file", id: handIn.id, actorId: teacher })).rejects.toThrow("not found");
  await expect(f.renameItem({ scope: course(), kind: "file", id: handIn.id, name: "x", actorId: teacher })).rejects.toThrow("not found");
  await expect(f.setHidden({ sectionId: s1, id: handIn.id, hidden: true, actorId: teacher })).rejects.toThrow("not found");
});

test("a file used by a module, a comment or a leave request cannot be deleted; a free one can", async () => {
  const used = await mkFile("used.pdf");
  const mod = await db.module.create({ data: { sectionId: s1, name: "M1", position: 1 } });
  await db.moduleItem.create({ data: { moduleId: mod.id, type: "file", title: "used.pdf", refId: used.id, position: 1 } });
  await expect(f.deleteItem({ scope: course(), kind: "file", id: used.id, actorId: teacher })).rejects.toThrow("used in the course");
  const free = await mkFile("free.txt");
  await f.deleteItem({ scope: course(), kind: "file", id: free.id, actorId: teacher });
  expect(await db.file.count({ where: { id: free.id } })).toBe(0);
  expect((await db.changeLog.findFirstOrThrow({ where: { newValue: "File deleted" } })).oldValue).toBe('File "free.txt"');
});

test("only an empty folder can be deleted", async () => {
  const slides = await db.folder.findFirstOrThrow({ where: { sectionId: s1, name: "Slides" } });
  await expect(f.deleteItem({ scope: course(), kind: "folder", id: slides.id, actorId: teacher })).rejects.toThrow("Empty");
  const week = await db.folder.findFirstOrThrow({ where: { sectionId: s1, name: "Week 1" } });
  await f.deleteItem({ scope: course(), kind: "folder", id: week.id, actorId: teacher });
  await f.deleteItem({ scope: course(), kind: "folder", id: slides.id, actorId: teacher });
  expect(await db.folder.count({ where: { sectionId: s1 } })).toBe(0);
});

test("hiding a file is logged and can be undone", async () => {
  const file = await mkFile("secret.txt");
  await f.setHidden({ sectionId: s1, id: file.id, hidden: true, actorId: teacher });
  expect((await db.file.findUniqueOrThrow({ where: { id: file.id } })).hidden).toBe(true);
  await f.setHidden({ sectionId: s1, id: file.id, hidden: false, actorId: teacher });
  expect((await db.file.findUniqueOrThrow({ where: { id: file.id } })).hidden).toBe(false);
  const log = await db.changeLog.findMany({ where: { oldValue: 'File "secret.txt"' }, orderBy: { id: "asc" } });
  expect(log.map((l) => l.newValue)).toEqual(["Hidden from students", "Shown to students"]);
});

test("personal files count towards the quota, hand-ins do not, and nothing is logged for them", async () => {
  await db.file.create({ data: { ownerId: ann, name: "a.txt", mime: "text/plain", size: 1000, path: "x", listed: true } });
  await db.file.create({ data: { ownerId: ann, sectionId: s1, name: "hand-in.txt", mime: "text/plain", size: 9999, path: "x", listed: false } });
  expect(await f.usedBytes(ann)).toBe(1000);
  await expect(f.checkQuota(ann, 500 * 1024 * 1024)).rejects.toThrow("full");
  await f.checkQuota(ann, 1024);
  const before = await db.changeLog.count();
  await f.createFolder({ scope: { ownerId: ann }, parentId: null, name: "Mine", actorId: ann });
  expect(await db.changeLog.count()).toBe(before);
  expect(await db.folder.count({ where: { ownerId: ann, sectionId: null } })).toBe(1);
});
