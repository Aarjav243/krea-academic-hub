import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Section 1: teacher, students ann + bob. Section 2: student cy only. Notebook, chat and collaborations must stay inside these walls.
const dir = mkdtempSync(join(tmpdir(), "krea-tools-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let t: typeof import("./tools-data");
let s1 = 0, s2 = 0, teacher = 0, ann = 0, bob = 0, cy = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  t = await import("./tools-data");
  const user = async (n: string) => (await db.user.create({ data: { email: `${n}@t.test`, name: n, passwordHash: "x" } })).id;
  [teacher, ann, bob, cy] = [await user("teacher"), await user("ann"), await user("bob"), await user("cy")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  const enrol = (userId: number, sectionId: number, role: "STUDENT" | "TEACHER") => db.enrollment.create({ data: { userId, sectionId, role, status: "ACTIVE" } });
  await enrol(teacher, s1, "TEACHER"); await enrol(ann, s1, "STUDENT"); await enrol(bob, s1, "STUDENT"); await enrol(cy, s2, "STUDENT");
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a collaboration is seen and edited only by its members, and the maker is always one", async () => {
  const id = await t.createCollab({ sectionId: s1, actorId: ann, title: " Study notes ", memberIds: [bob] });
  expect((await t.listCollabs(s1, ann)).map((c) => c.title)).toEqual(["Study notes"]);
  expect(await t.listCollabs(s1, bob)).toHaveLength(1);
  expect(await t.listCollabs(s1, teacher)).toEqual([]); // the teacher was not added
  expect(await t.openCollab(s1, id, teacher)).toBeNull();
  expect(await t.openCollab(s2, id, ann)).toBeNull(); // wrong course
  await expect(t.saveCollab({ sectionId: s1, id, actorId: teacher, body: "<p>hi</p>" })).rejects.toThrow("You are not a member of this collaboration.");

  await t.saveCollab({ sectionId: s1, id, actorId: bob, body: "<p>Chapter 1</p>" });
  expect(await t.openCollab(s1, id, ann)).toEqual(expect.objectContaining({ body: "<p>Chapter 1</p>", lastEditor: "bob" }));
});

test("only people in the course can be added to a collaboration", async () => {
  await expect(t.createCollab({ sectionId: s1, actorId: ann, title: "X", memberIds: [cy] })).rejects.toThrow("Only people in this course can be added.");
  await expect(t.createCollab({ sectionId: s1, actorId: ann, title: " ", memberIds: [] })).rejects.toThrow("Give the collaboration a title.");
});

test("a notebook belongs to one person in one course", async () => {
  expect(await t.getNote(s1, ann)).toBe("");
  await t.saveNote({ sectionId: s1, userId: ann, body: "<p>my notes</p>" });
  await t.saveNote({ sectionId: s1, userId: ann, body: "<p>my notes v2</p>" }); // saving again replaces, one row
  expect(await t.getNote(s1, ann)).toBe("<p>my notes v2</p>");
  expect(await t.getNote(s1, bob)).toBe("");
  expect(await t.getNote(s1, teacher)).toBe("");
  expect(await t.getNote(s2, ann)).toBe("");
  expect(await db.note.count({ where: { sectionId: s1, userId: ann } })).toBe(1);
});

test("chat is per course; only people enrolled in it can post; oldest first", async () => {
  await expect(t.postChat({ sectionId: s1, authorId: cy, body: "hi" })).rejects.toThrow("You are not in this course.");
  await expect(t.postChat({ sectionId: s1, authorId: ann, body: "  " })).rejects.toThrow("Type a message first.");
  await t.postChat({ sectionId: s1, authorId: ann, body: " first " });
  await t.postChat({ sectionId: s1, authorId: teacher, body: "second" });
  await t.postChat({ sectionId: s2, authorId: cy, body: "other room" });
  const rows = await t.listChat(s1);
  expect(rows.map((m) => [m.author, m.body])).toEqual([["ann", "first"], ["teacher", "second"]]);
  expect((await t.listChat(s1, rows[0].id)).map((m) => m.body)).toEqual(["second"]); // only what came after
});
