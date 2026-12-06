import { db } from "./db";
import { validateChat, validateCollab } from "./tools";

const inCourse = async (sectionId: number, userId: number) => (await db.enrollment.count({ where: { sectionId, userId, status: "ACTIVE" } })) > 0;

// ---- Collaborations: only members see or edit one. ----

export async function listCollabs(sectionId: number, userId: number) {
  const mine = await db.collaborationMember.findMany({ where: { userId }, select: { collaborationId: true } });
  const rows = await db.collaboration.findMany({ where: { sectionId, id: { in: mine.map((m) => m.collaborationId) } }, orderBy: { updatedAt: "desc" } });
  return rows.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt }));
}

export async function createCollab(x: { sectionId: number; actorId: number; title: string; memberIds: number[] }) {
  const problem = validateCollab(x);
  if (problem) throw new Error(problem);
  const members = [...new Set([x.actorId, ...x.memberIds])];
  const enrolled = await db.enrollment.count({ where: { sectionId: x.sectionId, status: "ACTIVE", userId: { in: members } } });
  if (enrolled < members.length) throw new Error("Only people in this course can be added.");
  const made = await db.collaboration.create({ data: { sectionId: x.sectionId, title: x.title.trim(), createdById: x.actorId } });
  await db.collaborationMember.createMany({ data: members.map((userId) => ({ collaborationId: made.id, userId })) });
  return made.id;
}

// null when it is not in this course or the person is not a member (the page then shows "not found").
export async function openCollab(sectionId: number, id: number, userId: number) {
  const c = await db.collaboration.findFirst({ where: { id, sectionId } });
  if (!c || !(await db.collaborationMember.findUnique({ where: { collaborationId_userId: { collaborationId: id, userId } } }))) return null;
  const memberIds = (await db.collaborationMember.findMany({ where: { collaborationId: id } })).map((m) => m.userId);
  const users = await db.user.findMany({ where: { id: { in: [...memberIds, c.updatedById ?? c.createdById] } }, select: { id: true, name: true } });
  const name = (uid: number) => users.find((u) => u.id === uid)?.name ?? "Former user";
  return { id: c.id, title: c.title, body: c.body, updatedAt: c.updatedAt, lastEditor: name(c.updatedById ?? c.createdById), members: memberIds.map((m) => ({ id: m, name: name(m) })) };
}

// ponytail: last save wins, no live co-typing; add a version check if two people edit at once.
export async function saveCollab(x: { sectionId: number; id: number; actorId: number; body: string }) {
  const member = await db.collaborationMember.findUnique({ where: { collaborationId_userId: { collaborationId: x.id, userId: x.actorId } } });
  const c = await db.collaboration.findFirst({ where: { id: x.id, sectionId: x.sectionId } });
  if (!member || !c) throw new Error("You are not a member of this collaboration.");
  await db.collaboration.update({ where: { id: x.id }, data: { body: x.body, updatedById: x.actorId, updatedAt: new Date() } });
}

// ---- Notebook: one row per person and course, only ever read by that person. ----

export async function getNote(sectionId: number, userId: number) {
  return (await db.note.findUnique({ where: { sectionId_userId: { sectionId, userId } } }))?.body ?? "";
}

export async function saveNote(x: { sectionId: number; userId: number; body: string }) {
  const key = { sectionId: x.sectionId, userId: x.userId };
  await db.note.upsert({ where: { sectionId_userId: key }, create: { ...key, body: x.body }, update: { body: x.body, updatedAt: new Date() } });
}

// ---- Chat: one room per course. ----

export async function postChat(x: { sectionId: number; authorId: number; body: string }) {
  const problem = validateChat(x.body);
  if (problem) throw new Error(problem);
  if (!(await inCourse(x.sectionId, x.authorId))) throw new Error("You are not in this course.");
  await db.chatMessage.create({ data: { sectionId: x.sectionId, authorId: x.authorId, body: x.body.trim() } });
}

// The newest 100 messages, oldest first. With `afterId`, only the ones newer than that (the chat page asks for these every few seconds).
export async function listChat(sectionId: number, afterId = 0) {
  const rows = await db.chatMessage.findMany({ where: { sectionId, id: { gt: afterId } }, orderBy: { id: "desc" }, take: 100 });
  const users = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.authorId))] } }, select: { id: true, name: true } });
  return rows.reverse().map((r) => ({ id: r.id, authorId: r.authorId, author: users.find((u) => u.id === r.authorId)?.name ?? "Former user", body: r.body, createdAt: r.createdAt }));
}
