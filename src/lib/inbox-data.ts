import { db } from "./db";
import { validateMessage } from "./inbox";

const NOT_MEMBER = "You are not in this conversation.";

// Who a person may write to: everyone who shares an active course with them. An admin may write to anyone.
export async function reachableIds(userId: number, isAdmin: boolean): Promise<Set<number>> {
  if (isAdmin) return new Set((await db.user.findMany({ where: { id: { not: userId } }, select: { id: true } })).map((u) => u.id));
  const mySections = (await db.enrollment.findMany({ where: { userId, status: "ACTIVE" }, select: { sectionId: true } })).map((e) => e.sectionId);
  const others = await db.enrollment.findMany({ where: { sectionId: { in: mySections }, status: "ACTIVE", userId: { not: userId } }, select: { userId: true } });
  return new Set(others.map((e) => e.userId));
}

// A file may be attached only by the person who uploaded it.
async function checkFiles(fileIds: number[], ownerId: number) {
  if (!fileIds.length) return;
  const own = await db.file.count({ where: { id: { in: fileIds }, ownerId } });
  if (own !== new Set(fileIds).size) throw new Error("You can attach only your own files.");
}

// Starts a conversation. Returns its id. Every recipient must be reachable, and, when a course is chosen, be in that course.
export async function startConversation(o: { senderId: number; recipientIds: number[]; subject: string; body: string; sectionId: number | null; fileIds: number[]; isAdmin: boolean; now: Date }) {
  const recipientIds = [...new Set(o.recipientIds)].filter((r) => r !== o.senderId);
  const problem = validateMessage({ recipientIds, subject: o.subject, body: o.body });
  if (problem) throw new Error(problem);
  let allowed = await reachableIds(o.senderId, o.isAdmin);
  if (o.sectionId != null) {
    const inCourse = await db.enrollment.findMany({ where: { sectionId: o.sectionId, status: "ACTIVE" }, select: { userId: true } });
    const ids = new Set(inCourse.map((e) => e.userId));
    if (!o.isAdmin && !ids.has(o.senderId)) throw new Error("You are not in that course.");
    allowed = new Set([...allowed].filter((id) => ids.has(id)));
  }
  const names = await db.user.findMany({ where: { id: { in: recipientIds.filter((r) => !allowed.has(r)) } }, select: { name: true } });
  if (names.length) throw new Error(`You cannot message ${names.map((n) => n.name).join(", ")}${o.sectionId != null ? " in this course" : ""}.`);
  await checkFiles(o.fileIds, o.senderId);
  const c = await db.conversation.create({
    data: {
      subject: o.subject.trim(), sectionId: o.sectionId, createdAt: o.now,
      members: { create: [{ userId: o.senderId }, ...recipientIds.map((userId) => ({ userId, unread: true }))] },
      messages: { create: { authorId: o.senderId, recipientIds: recipientIds.join(","), body: o.body, fileIds: o.fileIds.join(","), createdAt: o.now } },
    },
  });
  return c.id;
}

async function memberRow(conversationId: number, userId: number) {
  const m = await db.conversationMember.findUnique({ where: { conversationId_userId: { conversationId, userId } } });
  if (!m) throw new Error(NOT_MEMBER);
  return m;
}

// A reply goes to everyone else in the conversation: it is unread for them again, and comes back out of their archive and their deleted ones.
export async function reply(o: { conversationId: number; authorId: number; body: string; fileIds: number[]; now: Date }) {
  await memberRow(o.conversationId, o.authorId);
  const others = (await db.conversationMember.findMany({ where: { conversationId: o.conversationId, userId: { not: o.authorId } } })).map((m) => m.userId);
  const problem = validateMessage({ recipientIds: others, subject: "-", body: o.body });
  if (problem) throw new Error(problem);
  await checkFiles(o.fileIds, o.authorId);
  await db.message.create({ data: { conversationId: o.conversationId, authorId: o.authorId, recipientIds: others.join(","), body: o.body, fileIds: o.fileIds.join(","), createdAt: o.now } });
  await db.conversationMember.updateMany({ where: { conversationId: o.conversationId, userId: { not: o.authorId } }, data: { unread: true, archived: false, deleted: false } });
}

export async function markRead(o: { conversationId: number; userId: number }) {
  await memberRow(o.conversationId, o.userId);
  await db.conversationMember.update({ where: { conversationId_userId: { conversationId: o.conversationId, userId: o.userId } }, data: { unread: false } });
}

export async function setStarred(o: { conversationId: number; userId: number; starred: boolean }) {
  await memberRow(o.conversationId, o.userId);
  await db.conversationMember.update({ where: { conversationId_userId: { conversationId: o.conversationId, userId: o.userId } }, data: { starred: o.starred } });
}

export async function setUnread(o: { conversationId: number; userId: number }) {
  await memberRow(o.conversationId, o.userId);
  await db.conversationMember.update({ where: { conversationId_userId: { conversationId: o.conversationId, userId: o.userId } }, data: { unread: true } });
}

// "Delete" hides the conversation for this person only. The messages stay for everyone else (and for the record).
export async function deleteForMe(o: { conversationId: number; userId: number }) {
  await memberRow(o.conversationId, o.userId);
  await db.conversationMember.update({ where: { conversationId_userId: { conversationId: o.conversationId, userId: o.userId } }, data: { deleted: true, unread: false } });
}

export async function setArchived(o: { conversationId: number; userId: number; archived: boolean }) {
  await memberRow(o.conversationId, o.userId);
  await db.conversationMember.update({ where: { conversationId_userId: { conversationId: o.conversationId, userId: o.userId } }, data: { archived: o.archived } });
}

// Opening a conversation marks it read for the person. Null when they are not in it.
export async function readThread(o: { conversationId: number; userId: number }) {
  const me = await db.conversationMember.findUnique({ where: { conversationId_userId: { conversationId: o.conversationId, userId: o.userId } } });
  if (!me || me.deleted) return null;
  if (me.unread) await db.conversationMember.update({ where: { conversationId_userId: { conversationId: o.conversationId, userId: o.userId } }, data: { unread: false } });
  const c = await db.conversation.findUniqueOrThrow({ where: { id: o.conversationId }, include: { messages: { orderBy: { id: "asc" } }, members: true } });
  return { id: c.id, subject: c.subject, sectionId: c.sectionId, starred: me.starred, archived: me.archived, memberIds: c.members.map((m) => m.userId), messages: c.messages };
}

export async function unreadCount(userId: number) {
  return db.conversationMember.count({ where: { userId, unread: true, archived: false, deleted: false } });
}

// One row per conversation the person is in, newest message first.
export async function listThreads(o: { userId: number }) {
  const rows = await db.conversationMember.findMany({
    where: { userId: o.userId, deleted: false },
    include: { conversation: { include: { messages: { orderBy: { id: "desc" } }, members: { select: { userId: true } } } } },
  });
  return rows
    .map((m) => {
      const c = m.conversation, last = c.messages[0];
      return {
        id: c.id, subject: c.subject, sectionId: c.sectionId, unread: m.unread, starred: m.starred, archived: m.archived,
        sent: c.messages.some((x) => x.authorId === o.userId), count: c.messages.length,
        lastAt: last?.createdAt ?? c.createdAt, lastBody: last?.body ?? "", lastAuthorId: last?.authorId ?? 0,
        memberIds: c.members.map((x) => x.userId).filter((id) => id !== o.userId),
      };
    })
    .sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime() || b.id - a.id);
}

// May this person open this attachment? Only members of a conversation that has it. (Files are linked by a comma list, so the
// database narrows by text and the exact id is checked here.)
export async function canOpenAttachment(fileId: number, userId: number) {
  const msgs = await db.message.findMany({ where: { fileIds: { contains: String(fileId) }, conversation: { members: { some: { userId } } } }, select: { fileIds: true } });
  return msgs.some((m) => m.fileIds.split(",").includes(String(fileId)));
}
