import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeAll, expect, test } from "vitest";

// Uses its own database file, so it never touches prisma/dev.db.
const dir = mkdtempSync(join(tmpdir(), "krea-seed-"));
const dbFile = join(dir, "test.db").replaceAll("\\", "/");
process.env.DATABASE_URL = `file:${dbFile}`;
process.env.SNAPSHOT_DIR = join(dir, "snap");
process.env.DEMO_MODE = "1"; // the seed refuses to wipe anything without it

let seed: typeof import("./insert");
let db: typeof import("@/lib/db").db;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  seed = await import("./insert");
  db = (await import("@/lib/db")).db;
  await seed.seedDatabase();
}, 600_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("the school has the people the PRD asks for, and the five demo accounts", async () => {
  expect(await db.discipline.count()).toBe(18);
  expect(await db.studentProfile.count()).toBeGreaterThanOrEqual(1000);
  expect(await db.siteRole.count({ where: { kind: "HOD" } })).toBe(18);
  expect(await db.siteRole.count({ where: { kind: "ADMIN" } })).toBe(1);
  const emails = ["meera.iyer", "arjun.menon", "kavya.nair", "sunita.rao", "rahul.verma"].map((n) => `${n}@demo.krea-hub.test`);
  expect(await db.user.count({ where: { email: { in: emails } } })).toBe(5);
  const meera = await db.studentProfile.findUniqueOrThrow({ where: { rollNo: "SIASUG2024-117" }, include: { programs: { include: { program: true }, orderBy: { position: "asc" } } } });
  expect(meera.degreeYears).toBe(4);
  expect(meera.programs.map((p) => `${p.program.kind} ${p.program.name}`)).toEqual(["MAJOR Data Science", "MINOR Economics"]);
});

test("every student has a valid load in every term: 12 to 16 credits, or up to 20 with an overload record", async () => {
  // The registration term is still open, so a few students (the Full section) have a part load there.
  const registering = (await db.registrationWindow.findFirstOrThrow()).termId;
  const rows = await db.enrollment.findMany({ where: { role: "STUDENT", section: { termId: { not: registering } } }, select: { userId: true, section: { select: { termId: true, course: { select: { credits: true } } } } } });
  const load = new Map<string, number>();
  for (const e of rows) { const k = `${e.userId}:${e.section.termId}`; load.set(k, (load.get(k) ?? 0) + e.section.course.credits); }
  const overloads = new Set((await db.overloadUse.findMany()).map((o) => o.studentId));
  const profiles = new Map((await db.studentProfile.findMany()).map((p) => [p.userId, p.id]));
  const bad = [...load].filter(([k, credits]) => {
    if (credits >= 12 && credits <= 16) return false;
    return !(credits <= 20 && overloads.has(profiles.get(Number(k.split(":")[0]))!));
  });
  expect(bad).toEqual([]);
  const maxOverloads = new Map<number, number>();
  for (const o of await db.overloadUse.findMany()) maxOverloads.set(o.studentId, (maxOverloads.get(o.studentId) ?? 0) + 1);
  expect(Math.max(...maxOverloads.values())).toBeLessThanOrEqual(2);
});

test("the demo story is in place: Meera is in DATA202 A with Dr. Menon and Kavya, and her week has no clash", async () => {
  const meera = await db.user.findUniqueOrThrow({ where: { email: "meera.iyer@demo.krea-hub.test" } });
  const term = await db.term.findFirstOrThrow({ where: { name: { contains: "AY 2026-27 - Trimester 1" } } });
  const mine = await db.enrollment.findMany({ where: { userId: meera.id, role: "STUDENT", section: { termId: term.id } }, include: { section: { include: { slots: true, enrollments: { include: { user: true } } } } } });
  const data202 = mine.find((e) => e.section.code === "DATA202_SIASUG 2024-28_T7_A");
  expect(data202).toBeDefined();
  const staff = data202!.section.enrollments.filter((e) => e.role !== "STUDENT").map((e) => `${e.role} ${e.user.name}`).sort();
  expect(staff).toEqual(["TA Kavya Nair", "TEACHER Dr. Arjun Menon"]);
  const cells = mine.flatMap((e) => e.section.slots.map((s) => `${s.dayOfWeek} ${s.startTime}`));
  expect(new Set(cells).size).toBe(cells.length);
});

test("terms, the demo date and the registration window are set", async () => {
  expect(await db.term.count()).toBe(11);
  expect((await db.demoSettings.findUniqueOrThrow({ where: { id: 1 } })).today.toISOString()).toBe("2026-08-26T00:00:00.000Z");
  expect(await db.registrationWindow.count()).toBe(1);
});

test("reset puts the data back from the snapshot, and it takes 10 seconds or less", async () => {
  expect(await seed.resetDemo()).toBe("reseeded"); // no snapshot yet: seeds, then saves one
  const raw = new Database(dbFile);
  raw.pragma("foreign_keys = OFF");
  raw.exec("UPDATE User SET name = 'Vandalised'; DELETE FROM Enrollment; DELETE FROM GradeEntry");
  raw.close();
  const t0 = Date.now();
  expect(await seed.resetDemo()).toBe("restored");
  expect(Date.now() - t0).toBeLessThan(10_000);
  expect(await db.user.count({ where: { name: "Vandalised" } })).toBe(0);
  expect(await db.enrollment.count()).toBeGreaterThan(20000);
  expect(await db.biometricPunch.count()).toBeGreaterThan(100000);
}, 600_000);

test("the detail reached the database: counts match what was built, and Meera's story is there", async () => {
  const { buildDetail } = await import("./detail");
  const { buildPlan } = await import("./plan");
  const d = buildDetail(buildPlan());
  expect(await db.classSession.count()).toBe(d.sessions.length);
  expect(await db.biometricPunch.count()).toBe(d.punches.length);
  expect(await db.submission.count()).toBe(d.submissions.length);
  expect(await db.finalGradeEntry.count()).toBe(d.finalGrades.length);
  expect(await db.changeLog.count()).toBe(d.changeLog.length);
  const meera = await db.user.findUniqueOrThrow({ where: { email: "meera.iyer@demo.krea-hub.test" } });
  const subs = await db.submission.findMany({ where: { userId: meera.id, assignment: { section: { code: "DATA202_SIASUG 2024-28_T7_A" } } }, include: { assignment: true } });
  expect(subs.map((x) => x.assignment.title).sort()).toEqual(["Assignment 1", "Assignment 2"]);
});

test("every running course has modules, and the running term has one that is locked until a later date", async () => {
  const { buildDetail } = await import("./detail");
  const { buildModules } = await import("./modules");
  const { buildPlan, DEMO_TODAY } = await import("./plan");
  const plan = buildPlan();
  const m = buildModules(plan, buildDetail(plan));
  expect(await db.module.count()).toBe(m.modules.length);
  expect(await db.moduleItem.count()).toBe(m.items.length);
  expect(await db.moduleItemCompletion.count()).toBe(m.completions.length);
  expect(await db.module.count({ where: { section: { termId: plan.nextTermId } } })).toBe(0);
  const running = await db.section.count({ where: { termId: { not: plan.nextTermId } } });
  expect((await db.module.groupBy({ by: ["sectionId"] })).length).toBe(running);
  expect(await db.module.count({ where: { section: { termId: plan.currentTermId }, unlockAt: { gt: DEMO_TODAY } } })).toBeGreaterThan(0);
  // every item points at something that exists in its own course
  const pages = new Set((await db.page.findMany({ select: { id: true } })).map((p) => p.id));
  expect(m.items.filter((i) => i.type === "page").every((i) => pages.has(i.refId!))).toBe(true);
}, 120_000);

test("exactly one registration section is Full, and Meera is not in it", async () => {
  const { buildPlan, MEERA_ROLL } = await import("./plan");
  const plan = buildPlan();
  const next = await db.section.findMany({ where: { termId: plan.nextTermId } });
  const counts = await db.enrollment.groupBy({ by: ["sectionId"], where: { role: "STUDENT", status: "ACTIVE", sectionId: { in: next.map((s) => s.id) } }, _count: { _all: true } });
  const taken = new Map(counts.map((g) => [g.sectionId, g._count._all]));
  const full = next.filter((s) => (taken.get(s.id) ?? 0) >= s.seatLimit);
  expect(full).toHaveLength(1);
  expect(taken.get(full[0].id)).toBe(full[0].seatLimit);
  const meera = await db.studentProfile.findUniqueOrThrow({ where: { rollNo: MEERA_ROLL } });
  expect(await db.enrollment.count({ where: { sectionId: full[0].id, userId: meera.userId } })).toBe(0);
}, 120_000);
