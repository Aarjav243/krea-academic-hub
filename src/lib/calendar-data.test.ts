import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Section 1 (teacher t1, students ann and bob) and section 2 (teacher t2, student cat).
const dir = mkdtempSync(join(tmpdir(), "krea-calendar-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let c: typeof import("./calendar-data");
let s1 = 0, s2 = 0, t1 = 0, t2 = 0, ann = 0, bob = 0, cat = 0;
const d = (m: number, day: number, h = 9) => new Date(Date.UTC(2026, m - 1, day, h));
const now = d(8, 26, 12);
const range = { start: d(8, 23, 0), end: d(8, 30, 0) };
const fields = (o: Partial<import("./calendar-data").EventFields> = {}) => ({ title: "Review session", details: "", startsAt: d(8, 27), endsAt: null, location: null, ...o });
const view = (userId: number, student: number[], staff: number[]) => c.calendarItems({ userId, studentSectionIds: student, staffSectionIds: staff, ...range, now });

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  c = await import("./calendar-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [t1, t2, ann, bob, cat] = [await mk("t1"), await mk("t2"), await mk("ann"), await mk("bob"), await mk("cat")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 6, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  for (const [u, s, role] of [[t1, s1, "TEACHER"], [t2, s2, "TEACHER"], [ann, s1, "STUDENT"], [bob, s1, "STUDENT"], [cat, s2, "STUDENT"]] as const) await db.enrollment.create({ data: { userId: u, sectionId: s, role } });
  for (const s of [s1, s2]) {
    const slot = await db.timetableSlot.create({ data: { sectionId: s, dayOfWeek: 3, startTime: "09:00", endTime: "10:30", room: `Room ${s}` } });
    await db.classSession.create({ data: { sectionId: s, slotId: slot.id, date: d(8, 26, 0), startsAt: d(8, 26, 9), endsAt: d(8, 26, 10), room: `Room ${s}` } });
    await db.classSession.create({ data: { sectionId: s, slotId: slot.id, date: d(9, 2, 0), startsAt: d(9, 2, 9), endsAt: d(9, 2, 10), room: `Room ${s}` } }); // outside the week
  }
  await db.assignment.create({ data: { sectionId: s1, title: "Due soon", published: true, dueAt: d(8, 28, 17) } });
  await db.assignment.create({ data: { sectionId: s1, title: "Secret draft", published: false, dueAt: d(8, 28, 18) } });
  await db.assignment.create({ data: { sectionId: s1, title: "Whenever", published: true } });
  await db.assignment.create({ data: { sectionId: s2, title: "Other course", published: true, dueAt: d(8, 28, 19) } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a student sees their own class sessions in the range, and only published assignments of their own courses", async () => {
  const { items, undated } = await view(ann, [s1], []);
  expect(items.filter((i) => i.kind === "class").map((i) => i.location)).toEqual([`Room ${s1}`]); // not the 2 Sep session, not section 2
  expect(items.filter((i) => i.kind === "assignment").map((i) => i.title)).toEqual(["Due soon"]);
  expect(undated.map((i) => i.title)).toEqual(["Whenever"]);
});

test("a teacher sees published assignments of the courses they teach", async () => {
  const { items } = await view(t1, [], [s1]);
  expect(items.filter((i) => i.kind === "assignment").map((i) => i.title)).toEqual(["Due soon"]);
});

test("a personal event is seen only by its owner", async () => {
  await c.createEvent({ userId: ann, staffSectionIds: [], sectionId: null, fields: fields({ title: "Dentist" }) });
  expect((await view(ann, [s1], [])).items.some((i) => i.title === "Dentist")).toBe(true);
  expect((await view(bob, [s1], [])).items.some((i) => i.title === "Dentist")).toBe(false);
});

test("a course event is seen by everyone in the course and by nobody else; only staff of that course can make one", async () => {
  await expect(c.createEvent({ userId: ann, staffSectionIds: [], sectionId: s1, fields: fields() })).rejects.toThrow(/staff|allowed/i);
  await expect(c.createEvent({ userId: t1, staffSectionIds: [s1], sectionId: s2, fields: fields() })).rejects.toThrow(/staff|allowed/i);
  await c.createEvent({ userId: t1, staffSectionIds: [s1], sectionId: s1, fields: fields({ title: "Guest lecture" }) });
  expect((await view(bob, [s1], [])).items.some((i) => i.title === "Guest lecture")).toBe(true);
  expect((await view(cat, [s2], [])).items.some((i) => i.title === "Guest lecture")).toBe(false);
});

test("an event needs a title and a sensible end", async () => {
  await expect(c.createEvent({ userId: ann, staffSectionIds: [], sectionId: null, fields: fields({ title: " " }) })).rejects.toThrow(/title/i);
  await expect(c.createEvent({ userId: ann, staffSectionIds: [], sectionId: null, fields: fields({ endsAt: d(8, 27, 8) }) })).rejects.toThrow(/after/i);
});

test("only the owner, or staff of the course, can change or delete an event", async () => {
  const mine = await c.createEvent({ userId: ann, staffSectionIds: [], sectionId: null, fields: fields({ title: "Mine" }) });
  const course = await c.createEvent({ userId: t1, staffSectionIds: [s1], sectionId: s1, fields: fields({ title: "Class party" }) });
  await expect(c.editEvent({ id: mine, userId: bob, staffSectionIds: [], fields: fields({ title: "Hacked" }) })).rejects.toThrow(/allowed/i);
  await expect(c.deleteEvent({ id: course, userId: ann, staffSectionIds: [] })).rejects.toThrow(/allowed/i); // a student cannot remove a course event
  await expect(c.deleteEvent({ id: course, userId: t2, staffSectionIds: [s2] })).rejects.toThrow(/allowed/i); // staff of another course cannot either
  await c.editEvent({ id: mine, userId: ann, staffSectionIds: [], fields: fields({ title: "Renamed" }) });
  expect((await db.calendarEvent.findUniqueOrThrow({ where: { id: mine } })).title).toBe("Renamed");
  await c.deleteEvent({ id: course, userId: t1, staffSectionIds: [s1] });
  expect(await db.calendarEvent.findUnique({ where: { id: course } })).toBeNull();
});

test("a task can be ticked done and un-ticked, by its owner only", async () => {
  const mine = await c.createEvent({ userId: ann, staffSectionIds: [], sectionId: null, fields: fields({ title: "Read ch. 4" }) });
  await expect(c.setEventDone({ id: mine, userId: bob, done: true, now })).rejects.toThrow(/allowed/i);
  await c.setEventDone({ id: mine, userId: ann, done: true, now });
  expect((await db.calendarEvent.findUniqueOrThrow({ where: { id: mine } })).doneAt).toEqual(now);
  await c.setEventDone({ id: mine, userId: ann, done: false, now });
  expect((await db.calendarEvent.findUniqueOrThrow({ where: { id: mine } })).doneAt).toBeNull();
  const course = await c.createEvent({ userId: t1, staffSectionIds: [s1], sectionId: s1, fields: fields({ title: "Class party" }) });
  await expect(c.setEventDone({ id: course, userId: t1, done: true, now })).rejects.toThrow(/task/i); // only personal tasks have a tick
});
