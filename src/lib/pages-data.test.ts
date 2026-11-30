import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// One course (section 1) with a teacher and a student, and a second course (section 2).
const dir = mkdtempSync(join(tmpdir(), "krea-pages-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let p: typeof import("./pages-data");
let s1 = 0, s2 = 0, teacher = 0, ann = 0, outsider = 0;
const fields = (o: Partial<import("./pages-data").PageFields> = {}) => ({ title: "Syllabus notes", bodyHtml: "<p>Hi</p>", published: true, editableBy: "teachers", publishAt: null, frontPage: false, ...o });
const add = (o: Partial<import("./pages-data").PageFields> = {}, sectionId = s1) => p.savePage({ sectionId, actorId: teacher, isStaff: true, fields: fields(o) });
const bySlug = (slug: string, sectionId = s1) => db.page.findFirstOrThrow({ where: { sectionId, slug } });

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  p = await import("./pages-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [teacher, ann, outsider] = [await mk("teacher"), await mk("ann"), await mk("outsider")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  await db.enrollment.create({ data: { userId: ann, sectionId: s1, role: "STUDENT" } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a page needs a title and gets its own slug; two pages with one title do not clash", async () => {
  await expect(add({ title: "  " })).rejects.toThrow("title");
  expect(await add({ title: "Week 1" })).toBe("week-1");
  expect(await add({ title: "Week 1" })).toBe("week-1-2");
  expect(await add({ title: "Week 1" }, s2)).toBe("week-1"); // another course may reuse it
  await expect(add({ editableBy: "bosses" })).rejects.toThrow("who can edit");
});

test("only one front page per course, it must be published, and it cannot be unpublished", async () => {
  const a = await add({ title: "Front A", frontPage: true });
  const b = await add({ title: "Front B" });
  expect((await bySlug(a)).frontPage).toBe(true);
  await expect(add({ title: "Bad", frontPage: true, published: false })).rejects.toThrow("published");
  await expect(add({ title: "Bad", frontPage: true, publishAt: new Date(Date.UTC(2030, 0, 1)) })).rejects.toThrow("publish date");

  const bRow = await bySlug(b);
  await p.patchPage({ sectionId: s1, id: bRow.id, actorId: teacher, change: { frontPage: true } });
  expect((await bySlug(b)).frontPage).toBe(true);
  expect((await bySlug(a)).frontPage).toBe(false); // the old one stepped down
  await expect(p.patchPage({ sectionId: s1, id: bRow.id, actorId: teacher, change: { published: false } })).rejects.toThrow("front page");
  expect(await db.page.count({ where: { sectionId: s1, frontPage: true } })).toBe(1);
});

test("making a draft the front page publishes it", async () => {
  const slug = await add({ title: "Draft front", published: false });
  const row = await bySlug(slug);
  await p.patchPage({ sectionId: s1, id: row.id, actorId: teacher, change: { frontPage: true } });
  const after = await bySlug(slug);
  expect([after.frontPage, after.published]).toEqual([true, true]);
});

test("a student can change a page only when it lets students edit, and then only the title and text", async () => {
  const locked = await bySlug(await add({ title: "Teachers only" }));
  const open = await bySlug(await add({ title: "Class notes", editableBy: "students" }));
  const edit = (id: number) => p.savePage({ sectionId: s1, id, actorId: ann, isStaff: false, fields: fields({ title: "Class notes v2", bodyHtml: "<p>mine</p>", published: false, editableBy: "teachers", frontPage: true }) });
  await expect(edit(locked.id)).rejects.toThrow("Only teachers");
  await expect(p.savePage({ sectionId: s1, id: open.id, actorId: outsider, isStaff: false, fields: fields() })).rejects.toThrow("members");
  await edit(open.id);
  const after = await db.page.findUniqueOrThrow({ where: { id: open.id } });
  expect([after.title, after.bodyHtml]).toEqual(["Class notes v2", "<p>mine</p>"]);
  expect([after.published, after.editableBy, after.frontPage]).toEqual([true, "students", false]); // the student could not flip these
  await expect(p.savePage({ sectionId: s1, actorId: ann, isStaff: false, fields: fields({ title: "New one" }) })).rejects.toThrow("Only teachers can add");
});

test("a page of another course is not found", async () => {
  const other = await bySlug("week-1", s2);
  await expect(p.savePage({ sectionId: s1, id: other.id, actorId: teacher, isStaff: true, fields: fields() })).rejects.toThrow("not found");
  await expect(p.deletePage({ sectionId: s1, id: other.id, actorId: teacher })).rejects.toThrow("not found");
});

test("deleting a page also removes it from its modules", async () => {
  const row = await bySlug(await add({ title: "Reading for module" }));
  const mod = await db.module.create({ data: { sectionId: s1, name: "M", position: 0 } });
  await db.moduleItem.create({ data: { moduleId: mod.id, position: 0, type: "page", title: row.title, refId: row.id } });
  await db.moduleItem.create({ data: { moduleId: mod.id, position: 1, type: "header", title: "Stay" } });
  await p.deletePage({ sectionId: s1, id: row.id, actorId: teacher });
  expect(await db.page.findUnique({ where: { id: row.id } })).toBeNull();
  const left = await db.moduleItem.findMany({ where: { moduleId: mod.id } });
  expect(left.map((i) => [i.title, i.position])).toEqual([["Stay", 0]]);
});

test("Choose Home Page accepts the known options, and Front Page only when the course has one", async () => {
  await expect(p.setHomePage({ sectionId: s1, value: "sofa", actorId: teacher })).rejects.toThrow("Choose one");
  await expect(p.setHomePage({ sectionId: s2, value: "front", actorId: teacher })).rejects.toThrow("front page first");
  await p.setHomePage({ sectionId: s1, value: "front", actorId: teacher });
  await p.setHomePage({ sectionId: s1, value: "modules", actorId: teacher });
  expect((await db.section.findUniqueOrThrow({ where: { id: s1 } })).homePage).toBe("modules");
  expect((await db.section.findUniqueOrThrow({ where: { id: s2 } })).homePage).toBe("activity"); // the default
});

test("changes students can see leave a ChangeLog row", async () => {
  const rows = await db.changeLog.findMany({ where: { sectionId: s1, recordType: "page" } });
  expect(rows.some((r) => r.newValue.includes("made the front page"))).toBe(true);
  expect(rows.some((r) => r.newValue === "Deleted")).toBe(true);
  expect(rows.some((r) => r.newValue === "Home page: modules")).toBe(true);
});

test("a page with a very long title or body is refused and nothing is saved", async () => {
  const before = await db.page.count({ where: { sectionId: s1 } });
  await expect(add({ title: "t".repeat(201) })).rejects.toThrow("title");
  await expect(add({ title: "Huge", bodyHtml: "x".repeat(2_000_001) })).rejects.toThrow("too long");
  expect(await db.page.count({ where: { sectionId: s1 } })).toBe(before);
});
