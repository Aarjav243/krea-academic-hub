import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

// A student in an unpublished course must not reach its files, its module items or its dates, even by a direct link.
const dir = mkdtempSync(join(tmpdir(), "krea-unpublished-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let actor: unknown = null;
vi.mock("@/lib/auth", () => ({ getActor: async () => actor }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); }, notFound: () => { throw new Error("NOT_FOUND"); } }));

let db: typeof import("@/lib/db").db;
let sectionId = 0, itemId = 0, fileId = 0;
const student = (id: number) => ({ id, name: "ann", email: "a@t.test", isStudent: true, siteRoles: [], enrollments: [{ sectionId, role: "STUDENT" }] });

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("@/lib/db")).db;
  const ann = (await db.user.create({ data: { email: "ann@t.test", name: "ann", passwordHash: "x" } })).id;
  const teacher = (await db.user.create({ data: { email: "teacher@t.test", name: "teacher", passwordHash: "x" } })).id;
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  sectionId = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A", published: false } })).id;
  await db.enrollment.create({ data: { userId: ann, sectionId, role: "STUDENT" } });
  fileId = (await db.file.create({ data: { name: "slides.pdf", mime: "application/pdf", size: 1, path: "nope/slides.pdf", ownerId: teacher, sectionId, listed: true } })).id;
  const mod = await db.module.create({ data: { sectionId, name: "Week 1", position: 0, published: true } });
  itemId = (await db.moduleItem.create({ data: { moduleId: mod.id, type: "file", title: "Slides", position: 0, refId: fileId, published: true } })).id;
  await db.assignment.create({ data: { sectionId, title: "Hidden course essay", points: 5, published: true, dueAt: new Date(Date.UTC(2026, 8, 2)) } });
  actor = student(ann);
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("module item link: refused while the course is unpublished, works once it is published", async () => {
  const { openModuleItem } = await import("./modules");
  expect(await openModuleItem(sectionId, itemId)).toBeNull();
  await db.section.update({ where: { id: sectionId }, data: { published: true } });
  expect(await openModuleItem(sectionId, itemId)).toEqual({ to: `/files/${fileId}` });
  await db.section.update({ where: { id: sectionId }, data: { published: false } });
});

test("file link: a student gets 403 for a file of an unpublished course", async () => {
  const { loadFile } = await import("./files");
  expect(await loadFile(fileId)).toEqual({ status: 403 });
});

test("calendar feed: dates of an unpublished course are left out, and appear once it is published", async () => {
  const { loadCalendarFeed } = await import("./calendar");
  expect(await loadCalendarFeed()).not.toContain("Hidden course essay");
  await db.section.update({ where: { id: sectionId }, data: { published: true } });
  expect(await loadCalendarFeed()).toContain("Hidden course essay");
});
