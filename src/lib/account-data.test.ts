import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Section 1: teacher t1, TA kay, student ann. Section 2: kay is its teacher too (so kay may import there); ann is only a student of section 1.
const dir = mkdtempSync(join(tmpdir(), "krea-account-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let a: typeof import("./account-data");
let n: typeof import("./notify");
let m: typeof import("./modules-data");
let s1 = 0, s2 = 0, t1 = 0, kay = 0, ann = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  a = await import("./account-data");
  n = await import("./notify");
  m = await import("./modules-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [t1, kay, ann] = [await mk("t1"), await mk("kay"), await mk("ann")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 6, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  for (const [u, s, role] of [[t1, s1, "TEACHER"], [kay, s1, "TA"], [ann, s1, "STUDENT"], [kay, s2, "TEACHER"]] as const) await db.enrollment.create({ data: { userId: u, sectionId: s, role } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("notify skips a person who turned that kind off, and only that kind", async () => {
  await a.saveNoticeKinds(ann, ["graded"]);
  await n.notify([{ userId: ann, kind: "graded", title: "G" }, { userId: ann, kind: "announcement", title: "A" }, { userId: kay, kind: "graded", title: "G" }]);
  expect((await db.notification.findMany({ where: { userId: ann } })).map((x) => x.kind)).toEqual(["announcement"]);
  expect(await db.notification.count({ where: { userId: kay, kind: "graded" } })).toBe(1);
  await a.saveNoticeKinds(ann, []);
  await n.notify([{ userId: ann, kind: "graded", title: "G2" }]);
  expect(await db.notification.count({ where: { userId: ann, kind: "graded" } })).toBe(1);
});

test("profile and notice settings are kept per person and read back", async () => {
  await a.saveProfile(ann, { pronouns: "she/her", bio: "Hi", links: [{ title: "Site", url: "https://a.test" }] });
  await a.saveNoticeKinds(ann, ["report", "nonsense"]);
  expect(await a.getPrefs(ann)).toEqual({ pronouns: "she/her", bio: "Hi", links: [{ title: "Site", url: "https://a.test" }], off: ["report"] });
  expect(await a.getPrefs(kay)).toEqual({ pronouns: "", bio: "", links: [], off: [] });
  await a.saveNoticeKinds(ann, []);
});

test("Send To keeps a shared item for the receiver, even when they turned its notice off", async () => {
  const mod = await m.saveModule({ sectionId: s1, actorId: t1, fields: { name: "M", published: true, unlockAt: null, prereqIds: [], requireSequential: false } });
  const it = await m.saveItem({ sectionId: s1, moduleId: mod.id, actorId: t1, fields: { type: "header", title: "Slides", refId: null, url: "", indent: 0, published: true, requirement: null } });
  await a.saveNoticeKinds(kay, ["shared_content"]);
  await m.sendItem({ sectionId: s1, id: it.id, toUserId: kay, actorId: t1 });
  expect(await db.notification.count({ where: { userId: kay, kind: "shared_content" } })).toBe(0);
  expect(await a.listShared(kay)).toMatchObject([{ title: "Slides", from: "t1", sectionId: s1, itemId: it.id }]);
  expect(await a.listShared(ann)).toEqual([]);
  await a.saveNoticeKinds(kay, []);
});

test("import copies the item into a course the receiver teaches, then the share is gone; others cannot touch it", async () => {
  const [row] = await a.listShared(kay);
  await expect(a.importShared({ id: row.id, userId: ann, toSectionId: s1 })).rejects.toThrow(/not found|yours/i);
  await expect(a.importShared({ id: row.id, userId: kay, toSectionId: 999999 })).rejects.toThrow(/teach/i);
  await a.importShared({ id: row.id, userId: kay, toSectionId: s2 });
  expect(await db.moduleItem.count({ where: { title: "Slides", module: { sectionId: s2 } } })).toBe(1);
  expect(await a.listShared(kay)).toEqual([]);
});

test("remove deletes only your own shared item", async () => {
  const mod = await db.module.findFirstOrThrow({ where: { sectionId: s1 } });
  const it = await db.moduleItem.findFirstOrThrow({ where: { moduleId: mod.id } });
  await m.sendItem({ sectionId: s1, id: it.id, toUserId: kay, actorId: t1 });
  const [row] = await a.listShared(kay);
  await a.removeShared({ id: row.id, userId: ann });
  expect(await a.listShared(kay)).toHaveLength(1);
  await a.removeShared({ id: row.id, userId: kay });
  expect(await a.listShared(kay)).toEqual([]);
});

test("global announcements: shown from their post time until they end", async () => {
  const d = (day: number) => new Date(Date.UTC(2026, 7, day, 12));
  await a.postGlobal({ authorId: t1, title: "Holiday", body: "<p>Closed</p>", postAt: d(20), until: d(28) });
  await a.postGlobal({ authorId: t1, title: "Later", body: "x", postAt: d(30), until: null });
  await expect(a.postGlobal({ authorId: t1, title: " ", body: "x", postAt: d(20), until: null })).rejects.toThrow(/title/i);
  expect((await a.currentGlobal(d(26))).map((g) => g.title)).toEqual(["Holiday"]);
  expect((await a.currentGlobal(d(29))).map((g) => g.title)).toEqual([]);
  expect((await a.currentGlobal(d(31))).map((g) => g.title)).toEqual(["Later"]);
});

test("dashboard card choices: colour, nickname and move are saved per person", async () => {
  await a.saveCardChoice({ userId: ann, sectionId: s1, color: "#0B874B", nickname: "Lab" });
  await a.saveCardChoice({ userId: ann, sectionId: s2, color: "", nickname: "" });
  await a.moveCardChoice({ userId: ann, shown: [s1, s2], sectionId: s2, dir: "up" });
  const mine = await a.getCards(ann);
  expect(mine.cards[s1]).toEqual({ color: "#0B874B", nickname: "Lab" });
  expect(mine.cards[s2]).toBeUndefined();
  expect(mine.order).toEqual([s2, s1]);
  expect((await a.getCards(kay)).order).toEqual([]); // nobody else is touched
  // moving a card in one list keeps the saved order of cards in the other list (published and unpublished are separate lists)
  await a.moveCardChoice({ userId: ann, shown: [s1], sectionId: s1, dir: "up" });
  expect((await a.getCards(ann)).order).toEqual([s2, s1]);
  await expect(a.saveCardChoice({ userId: ann, sectionId: s1, color: "red", nickname: "" })).rejects.toThrow(/colour/i);
  expect((await a.getCards(ann)).cards[s1]?.color).toBe("#0B874B"); // a refused save changes nothing
});
