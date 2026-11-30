import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Section 1: teacher, students ann + bob. Section 2: student cy only. Live classes belong to one course.
const dir = mkdtempSync(join(tmpdir(), "krea-live-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let t: typeof import("./live-data");
let s1 = 0, s2 = 0, teacher = 0, ann = 0, bob = 0, cy = 0;
const at = (day: number, h: number) => new Date(Date.UTC(2026, 7, day, h));
const NOW = at(26, 12);

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  t = await import("./live-data");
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

test("a scheduled class shows in its own course only, split into coming up and finished, with recordings", async () => {
  await expect(t.scheduleLive({ sectionId: s1, actorId: teacher, title: " ", startsAt: at(27, 10), minutes: 60 })).rejects.toThrow("Give the class a title.");
  await t.scheduleLive({ sectionId: s1, actorId: teacher, title: " Doubt session ", startsAt: at(27, 10), minutes: 60 });
  await t.scheduleLive({ sectionId: s1, actorId: teacher, title: "Week 7 review", startsAt: at(20, 10), minutes: 90 });
  await t.scheduleLive({ sectionId: s2, actorId: teacher, title: "Other course", startsAt: at(28, 10), minutes: 60 });
  await db.liveRecording.create({ data: { sectionId: s1, title: "Week 7 review", recordedAt: at(20, 10), minutes: 88 } });
  const list = await t.listLive(s1, NOW);
  expect(list.coming.map((c) => c.title)).toEqual(["Doubt session"]);
  expect(list.finished.map((c) => c.title)).toEqual(["Week 7 review"]);
  expect(list.recordings.map((r) => r.title)).toEqual(["Week 7 review"]);
  expect((await t.listLive(s2, NOW)).recordings).toEqual([]);
});

test("a class can be cancelled only from its own course", async () => {
  const id = await t.scheduleLive({ sectionId: s1, actorId: teacher, title: "Cancel me", startsAt: at(29, 10), minutes: 30 });
  await expect(t.cancelLive({ sectionId: s2, id })).rejects.toThrow("That class was not found.");
  await t.cancelLive({ sectionId: s1, id });
  expect((await t.listLive(s1, NOW)).coming.map((c) => c.title)).not.toContain("Cancel me");
});

test("the room lists the teacher as moderator, the visitor first, and nobody from another course", async () => {
  const id = await t.scheduleLive({ sectionId: s1, actorId: teacher, title: "Room", startsAt: at(27, 14), minutes: 60 });
  const room = await t.openRoom(s1, id, bob);
  expect(room!.people.map((p) => [p.name, p.role])).toEqual([["teacher", "Moderator"], ["bob", "You"], ["ann", "Viewer"]]);
  expect(await t.openRoom(s2, id, cy)).toBeNull(); // wrong course
});
