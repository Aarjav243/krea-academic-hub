import { db } from "./db";

// The bell: newest 20 notifications of one person, and how many are unread.
export async function listNotifications(userId: number) {
  const [rows, unread] = await Promise.all([
    db.notification.findMany({ where: { userId }, orderBy: { id: "desc" }, take: 20 }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { unread, items: rows.map((n) => ({ id: n.id, title: n.title, link: n.link, read: n.readAt != null })) };
}

// One notification (only if it is yours) or, with no id, all of yours.
export async function markRead(userId: number, id?: number) {
  await db.notification.updateMany({ where: { userId, readAt: null, ...(id == null ? {} : { id }) }, data: { readAt: new Date() } });
}

// Star or un-star a course. Returns whether it is now starred. Only for a course the person is in.
export async function toggleFavorite(userId: number, sectionId: number) {
  const key = { userId_sectionId: { userId, sectionId } };
  if (await db.favoriteCourse.findUnique({ where: key })) {
    await db.favoriteCourse.delete({ where: key });
    return false;
  }
  if (!(await db.enrollment.findFirst({ where: { userId, sectionId, status: "ACTIVE" }, select: { id: true } }))) throw new Error("You are not in this course.");
  await db.favoriteCourse.create({ data: { userId, sectionId } });
  return true;
}
