import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// A past term (PRE101 taken), the next term (starts 5 Oct, window 17 Aug to 4 Sep) with 8 four-credit sections, and a few students.
const dir = mkdtempSync(join(tmpdir(), "krea-reg-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let reg: typeof import("./registration-data");
const D = (m: number, d: number) => new Date(Date.UTC(2026, m - 1, d));
const TODAY = D(8, 26);
let nextTermId = 0, pastTermId = 0, adminId = 0, pre101 = 0;
const sec: Record<string, number> = {}; // "A200" -> section id
const stu: Record<string, { userId: number; profileId: number }> = {};

const mkUser = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
const mkStudent = async (name: string, past?: string) => {
  const userId = await mkUser(name);
  const profile = await db.studentProfile.create({ data: { userId, rollNo: `R-${name}`, batchYear: 2024, degreeYears: 4 } });
  stu[name] = { userId, profileId: profile.id };
  if (past) {
    const e = await db.enrollment.create({ data: { userId, sectionId: sec.PRE101, role: "STUDENT" } });
    await db.finalGradeEntry.create({ data: { enrollmentId: e.id, letter: past, trajectory: "PROFICIENT", setById: adminId } });
  }
};

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  reg = await import("./registration-data");
  adminId = await mkUser("admin");
  await db.siteRole.create({ data: { userId: adminId, kind: "ADMIN" } });
  const past = await db.term.create({ data: { name: "Past", startDate: D(1, 5), endDate: D(3, 30) } });
  pastTermId = past.id;
  const next = await db.term.create({ data: { name: "Next", startDate: D(10, 5), endDate: D(12, 18) } });
  nextTermId = next.id;
  await db.registrationWindow.create({ data: { termId: next.id, opensAt: D(8, 17), closesAt: D(9, 4) } });
  const pre = await db.course.create({ data: { code: "PRE101", title: "Pre", credits: 4 } });
  pre101 = pre.id;
  sec.PRE101 = (await db.section.create({ data: { courseId: pre.id, termId: past.id, code: "PRE101_A", letter: "A" } })).id;
  for (const code of ["A200", "B200", "C200", "D200", "E200", "F200", "G200", "FULL200"]) {
    const c = await db.course.create({ data: { code, title: code, credits: 4, ...(code === "A200" ? { prerequisites: { create: { requiresId: pre.id } } } : {}) } });
    sec[code] = (await db.section.create({ data: { courseId: c.id, termId: next.id, code: `${code}_A`, letter: "A", seatLimit: code === "FULL200" ? 1 : 40 } })).id;
  }
  await mkStudent("ann", "B"); // passed PRE101
  await mkStudent("bob"); // never took it
  await mkStudent("cat", "E"); // failed it
  await mkStudent("dan");
  await mkStudent("eve");
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

const ok = (name: string, code: string, extra: object = {}) => reg.registerStudent({ userId: stu[name].userId, sectionId: sec[code], today: TODAY, actorId: stu[name].userId, ...extra });

test("the registration term is the first one that has not finished its add/drop days", async () => {
  expect((await reg.registrationTerm(TODAY))?.id).toBe(nextTermId);
  expect((await reg.registrationTerm(D(10, 10)))?.id).toBe(nextTermId); // add/drop days
  expect(await reg.registrationTerm(D(12, 30))).toBeNull();
});

test("a student registers, leaving an enrolment and one history row, and the prerequisite is checked", async () => {
  await expect(ok("bob", "A200")).rejects.toThrow("PRE101"); // bob never passed it
  await ok("ann", "A200");
  const e = await db.enrollment.findUniqueOrThrow({ where: { userId_sectionId_role: { userId: stu.ann.userId, sectionId: sec.A200, role: "STUDENT" } } });
  expect(e.status).toBe("ACTIVE");
  expect(await db.enrollmentChange.count({ where: { enrollmentId: e.id } })).toBe(1);
  expect(await db.changeLog.count({ where: { recordType: "enrollment" } })).toBe(0); // a student's own change is in EnrollmentChange only
  await expect(ok("ann", "A200")).rejects.toThrow("already");
});

test("a student can retake PRE101 after an E, but not after a pass", async () => {
  const pre = await db.section.create({ data: { courseId: pre101, termId: nextTermId, code: "PRE101_B", letter: "B" } });
  await reg.registerStudent({ userId: stu.cat.userId, sectionId: pre.id, today: TODAY, actorId: stu.cat.userId });
  await expect(reg.registerStudent({ userId: stu.ann.userId, sectionId: pre.id, today: TODAY, actorId: stu.ann.userId })).rejects.toThrow("passed");
});

test("overload: the 5th course makes 20 credits and uses one overload; a 6th is refused; dropping clears the overload", async () => {
  for (const c of ["B200", "C200", "D200", "E200"]) await ok("dan", c); // 16
  expect(await db.overloadUse.count({ where: { studentId: stu.dan.profileId } })).toBe(0);
  await ok("dan", "F200"); // 20
  expect(await db.overloadUse.count({ where: { studentId: stu.dan.profileId, termId: nextTermId } })).toBe(1);
  await expect(ok("dan", "G200")).rejects.toThrow("20");
  await reg.dropStudent({ userId: stu.dan.userId, sectionId: sec.F200, today: TODAY, actorId: stu.dan.userId });
  expect(await db.overloadUse.count({ where: { studentId: stu.dan.profileId } })).toBe(0);
});

test("a student who used 2 overload trimesters before cannot go above 16 again", async () => {
  for (const [i, name] of ["X1", "X2"].entries()) {
    const t = await db.term.create({ data: { name: name, startDate: D(1 + i, 1), endDate: D(1 + i, 20) } });
    await db.overloadUse.create({ data: { studentId: stu.eve.profileId, termId: t.id } });
  }
  for (const c of ["B200", "C200", "D200", "E200"]) await ok("eve", c); // 16 is fine
  await expect(ok("eve", "F200")).rejects.toThrow("only 2");
});

test("two students racing for the last seat: exactly one gets it", async () => {
  const results = await Promise.allSettled([ok("ann", "FULL200"), ok("bob", "FULL200")]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const loser = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
  expect(String(loser.reason)).toContain("full");
  expect(await db.enrollment.count({ where: { sectionId: sec.FULL200, status: "ACTIVE" } })).toBe(1);
});

test("a drop and a new registration reuse the same enrolment row", async () => {
  await reg.dropStudent({ userId: stu.ann.userId, sectionId: sec.A200, today: TODAY, actorId: stu.ann.userId });
  await ok("ann", "A200");
  const rows = await db.enrollment.findMany({ where: { userId: stu.ann.userId, sectionId: sec.A200 } });
  expect(rows).toHaveLength(1);
  expect(rows[0].status).toBe("ACTIVE");
  expect(await db.enrollmentChange.count({ where: { enrollmentId: rows[0].id } })).toBe(3); // added, dropped, added
});

test("after the window only the admin can change it, with a reason, and it is logged", async () => {
  const LATE = D(9, 20);
  await expect(reg.registerStudent({ userId: stu.bob.userId, sectionId: sec.B200, today: LATE, actorId: stu.bob.userId })).rejects.toThrow("admin");
  await expect(reg.registerStudent({ userId: stu.bob.userId, sectionId: sec.B200, today: LATE, actorId: adminId, reason: " " })).rejects.toThrow("reason");
  await reg.registerStudent({ userId: stu.bob.userId, sectionId: sec.B200, today: LATE, actorId: adminId, reason: "Late approval" });
  const log = await db.changeLog.findMany({ where: { recordType: "enrollment", targetUserId: stu.bob.userId } });
  expect(log).toHaveLength(1);
  expect(log[0]).toMatchObject({ actorId: adminId, sectionId: sec.B200, newValue: "Added", reason: "Late approval" });
  await expect(reg.dropStudent({ userId: stu.bob.userId, sectionId: sec.B200, today: LATE, actorId: stu.bob.userId })).rejects.toThrow("admin");
  await reg.dropStudent({ userId: stu.bob.userId, sectionId: sec.B200, today: LATE, actorId: adminId, reason: "Asked to leave" });
  expect(await db.changeLog.count({ where: { recordType: "enrollment", targetUserId: stu.bob.userId } })).toBe(2);
});

test("a removed student cannot be registered, by the student or the admin", async () => {
  await mkStudent("gus");
  await db.user.update({ where: { id: stu.gus.userId }, data: { active: false } });
  await expect(ok("gus", "C200")).rejects.toThrow("removed");
  await expect(ok("gus", "C200", { actorId: adminId, reason: "Late approval" })).rejects.toThrow("removed");
  expect(await db.enrollment.count({ where: { userId: stu.gus.userId } })).toBe(0);
});

test("the catalogue says what each section would do", async () => {
  const rows = await reg.catalogue(stu.bob.userId, TODAY);
  const by = (code: string) => rows.find((r) => r.code === code)!;
  expect(by("A200").blocked).toContain("PRE101"); // bob has no PRE101
  expect(by("B200").blocked).toBeNull();
  expect(by("FULL200").seatsLeft).toBe(0);
  expect(by("FULL200").blocked).toContain("full");
  const ann = await reg.catalogue(stu.ann.userId, TODAY);
  expect(ann.find((r) => r.code === "A200")!.registered).toBe(true);
  expect(ann.find((r) => r.code === "A200")!.prereqsMet).toBe(true);
});

test("setWindow keeps one window per term and logs the change", async () => {
  await reg.setWindow({ termId: nextTermId, opensAt: D(8, 1), closesAt: D(9, 10), actorId: adminId });
  expect(await db.registrationWindow.count({ where: { termId: nextTermId } })).toBe(1);
  expect((await db.registrationWindow.findUniqueOrThrow({ where: { termId: nextTermId } })).closesAt).toEqual(D(9, 10));
  expect(await db.changeLog.count({ where: { recordType: "registration_window" } })).toBe(1);
  await expect(reg.setWindow({ termId: nextTermId, opensAt: D(9, 10), closesAt: D(8, 1), actorId: adminId })).rejects.toThrow("before");
  expect(pastTermId).toBeGreaterThan(0);
});
