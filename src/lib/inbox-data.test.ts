import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Section 1: teacher t1, TA kay, students ann and bob. Section 2: teacher t2, student cat. admin is in no course.
const dir = mkdtempSync(join(tmpdir(), "krea-inbox-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;

let db: typeof import("./db").db;
let i: typeof import("./inbox-data");
let s1 = 0, s2 = 0, t1 = 0, t2 = 0, kay = 0, ann = 0, bob = 0, cat = 0, admin = 0;
const now = new Date(Date.UTC(2026, 7, 26, 12));
const start = (o: Partial<Parameters<typeof import("./inbox-data").startConversation>[0]> = {}) =>
  i.startConversation({ senderId: ann, recipientIds: [t1], subject: "Question", body: "<p>Hello</p>", sectionId: null, fileIds: [], isAdmin: false, now, ...o });
const mine = (userId: number, id: number) => db.conversationMember.findUniqueOrThrow({ where: { conversationId_userId: { conversationId: id, userId } } });

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  i = await import("./inbox-data");
  const mk = async (name: string) => (await db.user.create({ data: { email: `${name}@t.test`, name, passwordHash: "x" } })).id;
  [t1, t2, kay, ann, bob, cat, admin] = [await mk("t1"), await mk("t2"), await mk("kay"), await mk("ann"), await mk("bob"), await mk("cat"), await mk("admin")];
  const term = await db.term.create({ data: { name: "T", startDate: new Date(Date.UTC(2026, 6, 1)), endDate: new Date(Date.UTC(2026, 8, 30)) } });
  const course = await db.course.create({ data: { code: "TEST101", title: "Test", credits: 4 } });
  s1 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_A", letter: "A" } })).id;
  s2 = (await db.section.create({ data: { courseId: course.id, termId: term.id, code: "TEST101_B", letter: "B" } })).id;
  for (const [u, s, role] of [[t1, s1, "TEACHER"], [kay, s1, "TA"], [ann, s1, "STUDENT"], [bob, s1, "STUDENT"], [t2, s2, "TEACHER"], [cat, s2, "STUDENT"]] as const) await db.enrollment.create({ data: { userId: u, sectionId: s, role } });
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a person can reach only people in their own courses (an admin can reach anyone)", async () => {
  const ids = async (u: number, isAdmin = false) => [...(await i.reachableIds(u, isAdmin))].sort((a, b) => a - b);
  expect(await ids(ann)).toEqual([t1, kay, bob].sort((a, b) => a - b));
  expect(await ids(cat)).toEqual([t2]);
  expect(await ids(admin, true)).toEqual([t1, t2, kay, ann, bob, cat].sort((a, b) => a - b));
});

test("starting a conversation makes everyone a member; only the others see it as unread", async () => {
  const id = await start();
  expect((await mine(ann, id)).unread).toBe(false);
  expect((await mine(t1, id)).unread).toBe(true);
  const msg = await db.message.findFirstOrThrow({ where: { conversationId: id } });
  expect(msg.authorId).toBe(ann);
  expect(msg.recipientIds).toBe(String(t1));
});

test("you cannot message someone outside your courses, or someone outside the course you chose", async () => {
  await expect(start({ recipientIds: [cat] })).rejects.toThrow(/cannot message/i);
  await expect(start({ recipientIds: [t1, cat] })).rejects.toThrow(/cannot message/i);
  await expect(start({ sectionId: s2, recipientIds: [t2] })).rejects.toThrow(/course/i); // ann is not in section 2
  await expect(start({ sectionId: s1, recipientIds: [t1, kay] })).resolves.toBeGreaterThan(0);
  await expect(start({ senderId: admin, isAdmin: true, recipientIds: [cat] })).resolves.toBeGreaterThan(0);
});

test("a message needs a recipient, a subject and some words", async () => {
  await expect(start({ recipientIds: [] })).rejects.toThrow(/recipient/i);
  await expect(start({ subject: "" })).rejects.toThrow(/subject/i);
  await expect(start({ body: "<p></p>" })).rejects.toThrow(/message/i);
});

test("a reply goes to every other member (unread again, and out of their archive); only a member can reply", async () => {
  const id = await start({ recipientIds: [t1, kay] });
  await i.setArchived({ conversationId: id, userId: kay, archived: true });
  await i.markRead({ conversationId: id, userId: t1 });
  await i.reply({ conversationId: id, authorId: t1, body: "<p>Answer</p>", fileIds: [], now });
  expect((await mine(ann, id)).unread).toBe(true);
  expect((await mine(kay, id)).unread).toBe(true);
  expect((await mine(kay, id)).archived).toBe(false);
  expect((await mine(t1, id)).unread).toBe(false); // the writer is not told about their own message
  await expect(i.reply({ conversationId: id, authorId: bob, body: "<p>Let me in</p>", fileIds: [], now })).rejects.toThrow(/not in this conversation/i);
});

test("only a member can read a conversation; opening it marks it read for that member only", async () => {
  const id = await start();
  expect(await i.readThread({ conversationId: id, userId: bob })).toBeNull();
  expect(await i.readThread({ conversationId: id, userId: cat })).toBeNull();
  expect((await mine(t1, id)).unread).toBe(true);
  const t = await i.readThread({ conversationId: id, userId: t1 });
  expect(t?.messages).toHaveLength(1);
  expect((await mine(t1, id)).unread).toBe(false);
});

test("star and archive change only your own row", async () => {
  const id = await start({ recipientIds: [t1, bob] });
  await i.setStarred({ conversationId: id, userId: t1, starred: true });
  await i.setArchived({ conversationId: id, userId: bob, archived: true });
  expect((await mine(t1, id)).starred).toBe(true);
  expect((await mine(ann, id)).starred).toBe(false);
  expect((await mine(bob, id)).archived).toBe(true);
  expect((await mine(t1, id)).archived).toBe(false);
  await expect(i.setStarred({ conversationId: id, userId: cat, starred: true })).rejects.toThrow(/not in this conversation/i);
});

test("the list says which folder each conversation is in, and the unread count ignores archived ones", async () => {
  const a = await start({ senderId: bob, recipientIds: [kay], subject: "Folder test" });
  const before = await i.unreadCount(kay);
  await i.setArchived({ conversationId: a, userId: kay, archived: true });
  expect(await i.unreadCount(kay)).toBe(before - 1);
  const rows = await i.listThreads({ userId: kay });
  const row = rows.find((r) => r.id === a)!;
  expect(row).toMatchObject({ subject: "Folder test", archived: true, sent: false });
  expect((await i.listThreads({ userId: bob })).find((r) => r.id === a)).toMatchObject({ sent: true });
});

test("an attachment must be your own file, and only members of the conversation may open it", async () => {
  const mineFile = await db.file.create({ data: { ownerId: ann, name: "notes.txt", mime: "text/plain", size: 3, path: "x-notes.txt" } });
  const theirs = await db.file.create({ data: { ownerId: t1, name: "key.txt", mime: "text/plain", size: 3, path: "x-key.txt" } });
  await expect(start({ fileIds: [theirs.id] })).rejects.toThrow(/your own/i);
  const id = await start({ fileIds: [mineFile.id] });
  expect(await i.canOpenAttachment(mineFile.id, t1)).toBe(true); // a member
  expect(await i.canOpenAttachment(mineFile.id, bob)).toBe(false); // same course, not in the conversation
  expect(await i.canOpenAttachment(mineFile.id, cat)).toBe(false);
  expect(await i.canOpenAttachment(theirs.id, t1)).toBe(false); // not attached anywhere
  expect(id).toBeGreaterThan(0);
});

test("mark as unread changes only your row; delete hides the conversation for you alone and a reply brings it back", async () => {
  const id = await start({ recipientIds: [t1, bob] });
  await i.readThread({ conversationId: id, userId: t1 });
  await i.setUnread({ conversationId: id, userId: t1 });
  expect((await mine(t1, id)).unread).toBe(true);
  expect((await mine(bob, id)).unread).toBe(true); // bob's own mark was never touched
  await expect(i.setUnread({ conversationId: id, userId: cat })).rejects.toThrow(/not in this conversation/i);

  const before = await i.unreadCount(t1);
  await i.deleteForMe({ conversationId: id, userId: t1 });
  expect(await i.unreadCount(t1)).toBe(before - 1); // a deleted one is not counted
  expect((await i.listThreads({ userId: t1 })).some((r) => r.id === id)).toBe(false);
  expect(await i.readThread({ conversationId: id, userId: t1 })).toBeNull();
  expect((await i.listThreads({ userId: ann })).some((r) => r.id === id)).toBe(true); // the others still have it
  expect((await i.readThread({ conversationId: id, userId: bob }))?.messages).toHaveLength(1);
  await expect(i.deleteForMe({ conversationId: id, userId: cat })).rejects.toThrow(/not in this conversation/i);

  await i.reply({ conversationId: id, authorId: ann, body: "<p>Still there?</p>", fileIds: [], now });
  expect((await i.listThreads({ userId: t1 })).find((r) => r.id === id)).toMatchObject({ unread: true });
  expect(await db.message.count({ where: { conversationId: id } })).toBe(2); // nothing was ever removed
});
