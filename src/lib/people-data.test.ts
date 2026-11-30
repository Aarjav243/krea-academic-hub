import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// One course (section 1) with a teacher, two students and a dropped student; a second course (section 2) with its own student.
const dir = mkdtempSync(join(tmpdir(), "krea-people-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let p: typeof import("./people-data");
let s1 = 0, s2 = 0, teacher = 0, ann = 0, bob = 0, dropped = 0, other = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  p = await import("./people-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [teacher, ann, bob, dropped, other] = [await mk("teacher"), await mk("ann"), await mk("bob"), await mk("dropped"), await mk("other")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 7, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  await db.enrollment.createMany({ data: [
    { userId: ann, sectionId: s1, role: "STUDENT" }, { userId: bob, sectionId: s1, role: "STUDENT" },
    { userId: dropped, sectionId: s1, role: "STUDENT", status: "DROPPED" }, { userId: other, sectionId: s2, role: "STUDENT" },
  ] });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a group is saved, renamed, and every change is logged", async () => {
  await p.saveGroup({ sectionId: s1, actorId: teacher, name: "Team A", memberIds: [ann] });
  const g = await db.group.findFirstOrThrow({ where: { sectionId: s1, name: "Team A" } });
  expect(g.memberIds).toBe(String(ann));
  await p.saveGroup({ sectionId: s1, id: g.id, actorId: teacher, name: "Team Alpha", memberIds: [ann, bob, bob] });
  expect((await db.group.findUniqueOrThrow({ where: { id: g.id } })).memberIds).toBe(`${ann},${bob}`);
  const log = await db.changeLog.findMany({ where: { recordType: "group", sectionId: s1 }, orderBy: { id: "asc" } });
  expect(log.map((l) => l.newValue)).toEqual(['Group "Team A" (1 students)', 'Group "Team Alpha" (2 students)']);
  expect(log[1].oldValue).toBe('Group "Team A" (1 students)');
});

test("a dropped student, a student of another course, and a second group for one student are all refused", async () => {
  await expect(p.saveGroup({ sectionId: s1, actorId: teacher, name: "B", memberIds: [dropped] })).rejects.toThrow("students of this course");
  await expect(p.saveGroup({ sectionId: s1, actorId: teacher, name: "B", memberIds: [other] })).rejects.toThrow("students of this course");
  await expect(p.saveGroup({ sectionId: s1, actorId: teacher, name: "B", memberIds: [ann] })).rejects.toThrow("one group");
  expect(await db.group.count({ where: { sectionId: s1 } })).toBe(1);
});

test("a group of another course cannot be changed or deleted from this one", async () => {
  await p.saveGroup({ sectionId: s2, actorId: teacher, name: "Other team", memberIds: [] });
  const g2 = await db.group.findFirstOrThrow({ where: { sectionId: s2 } });
  await expect(p.saveGroup({ sectionId: s1, id: g2.id, actorId: teacher, name: "X", memberIds: [] })).rejects.toThrow("not found");
  await expect(p.deleteGroup({ sectionId: s1, id: g2.id, actorId: teacher })).rejects.toThrow("not found");
  expect(await db.group.count({ where: { sectionId: s2 } })).toBe(1);
});

test("a deleted group is gone and the delete is logged", async () => {
  const g = await db.group.findFirstOrThrow({ where: { sectionId: s1 } });
  await p.deleteGroup({ sectionId: s1, id: g.id, actorId: teacher });
  expect(await db.group.count({ where: { sectionId: s1 } })).toBe(0);
  expect((await db.changeLog.findFirstOrThrow({ where: { sectionId: s1, newValue: "Group deleted" } })).oldValue).toBe('Group "Team Alpha"');
});
