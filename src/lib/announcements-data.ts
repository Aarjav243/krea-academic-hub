// Announcement writes, read marks and replies (tasks.md 3.3). Callers have already checked who may do it (see src/actions/announcements.ts).
// Posting, editing and deleting leave a ChangeLog row with record type "announcement".
import { db } from "./db";
import { noticeRows, notify } from "./notify";
import { announcementState, plainText, validateAnnouncement } from "./announcements";
import { checkLength } from "./text-limits";

const log = (actorId: number, sectionId: number, oldValue: string | null, newValue: string) => db.changeLog.create({ data: { actorId, recordType: "announcement", sectionId, oldValue, newValue } });

// The latest live announcements for the course home page.
export async function recentAnnouncements(sectionId: number, userId: number, now: Date, take = 3) {
  const rows = await db.announcement.findMany({
    where: { sectionId, postAt: { lte: now }, OR: [{ availableUntil: null }, { availableUntil: { gt: now } }] },
    orderBy: { postAt: "desc" }, take, include: { reads: { where: { userId }, select: { userId: true } } },
  });
  return rows.map((a) => ({ id: a.id, title: a.title, postAt: a.postAt, unread: a.reads.length === 0 }));
}

export type AnnouncementFields = { title: string; bodyHtml: string; postAt: Date; availableUntil: Date | null; commentsOn: boolean };

async function inSection(sectionId: number, id: number) {
  const a = await db.announcement.findFirst({ where: { id, sectionId } });
  if (!a) throw new Error("That announcement was not found in this course.");
  return a;
}

// One announcement per chosen section. Students are told at once when it is live; a delayed one tells nobody.
// ponytail: there is no scheduler, so a delayed announcement never sends a notification; add one when the site runs on a server with a clock.
export async function postAnnouncement(x: { sectionIds: number[]; actorId: number; now: Date; fields: AnnouncementFields }): Promise<number[]> {
  const f = x.fields;
  const sectionIds = [...new Set(x.sectionIds)];
  if (!sectionIds.length) throw new Error("Choose at least one section to post to.");
  const problem = validateAnnouncement(f);
  if (problem) throw new Error(problem);
  checkLength(f.title, f.bodyHtml);
  const title = f.title.trim();
  const live = f.postAt <= x.now;
  // Who to tell is worked out first; then every announcement, log row and notice is written in one transaction, so a failure leaves nothing half-posted.
  const told = new Map<number, number[]>();
  const codes = new Map<number, string>();
  if (live) {
    for (const sectionId of sectionIds) {
      codes.set(sectionId, (await db.section.findUniqueOrThrow({ where: { id: sectionId }, include: { course: true } })).course.code);
      const students = await db.enrollment.findMany({ where: { sectionId, role: "STUDENT", status: "ACTIVE" }, select: { userId: true } });
      const kept = await noticeRows(students.map((s) => ({ userId: s.userId, kind: "announcement", title: "", link: "" })));
      told.set(sectionId, kept.map((n) => n.userId));
    }
  }
  return db.$transaction(async (tx) => {
    const ids: number[] = [];
    for (const sectionId of sectionIds) {
      const saved = await tx.announcement.create({ data: { sectionId, title, bodyHtml: f.bodyHtml, authorId: x.actorId, postAt: f.postAt, availableUntil: f.availableUntil, commentsOn: f.commentsOn } });
      ids.push(saved.id);
      await tx.changeLog.create({ data: { actorId: x.actorId, recordType: "announcement", sectionId, oldValue: null, newValue: `Posted announcement "${title}"${live ? "" : " (delayed)"}` } });
      const userIds = told.get(sectionId) ?? [];
      if (userIds.length) await tx.notification.createMany({ data: userIds.map((userId) => ({ userId, kind: "announcement", title: `New announcement: ${title} (${codes.get(sectionId)})`, link: `/courses/${sectionId}/announcements/${saved.id}` })) });
    }
    return ids;
  });
}

export async function editAnnouncement(x: { sectionId: number; id: number; actorId: number; now: Date; fields: AnnouncementFields }) {
  const f = x.fields;
  const before = await inSection(x.sectionId, x.id);
  const problem = validateAnnouncement(f);
  if (problem) throw new Error(problem);
  checkLength(f.title, f.bodyHtml);
  const title = f.title.trim();
  await db.announcement.update({ where: { id: before.id }, data: { title, bodyHtml: f.bodyHtml, postAt: f.postAt, availableUntil: f.availableUntil, commentsOn: f.commentsOn } });
  const changes = [
    before.title !== title && `renamed from "${before.title}"`,
    before.bodyHtml !== f.bodyHtml && "text edited",
    before.postAt.getTime() !== f.postAt.getTime() && "post date changed",
    (before.availableUntil?.getTime() ?? 0) !== (f.availableUntil?.getTime() ?? 0) && "available-until changed",
    before.commentsOn !== f.commentsOn && (f.commentsOn ? "comments on" : "comments off"),
  ].filter(Boolean);
  if (changes.length) await log(x.actorId, x.sectionId, `Announcement "${before.title}"`, `Announcement "${title}": ${changes.join(", ")}`);
}

export async function deleteAnnouncement(x: { sectionId: number; id: number; actorId: number }) {
  const a = await inSection(x.sectionId, x.id);
  await db.announcementReply.deleteMany({ where: { announcementId: a.id } });
  await db.announcementRead.deleteMany({ where: { announcementId: a.id } });
  await db.announcement.delete({ where: { id: a.id } });
  await log(x.actorId, x.sectionId, `Announcement "${a.title}"`, "Deleted");
}

export async function markRead(x: { userId: number; sectionId: number; announcementId: number }) {
  await inSection(x.sectionId, x.announcementId);
  const key = { announcementId_userId: { announcementId: x.announcementId, userId: x.userId } };
  if (!(await db.announcementRead.findUnique({ where: key }))) await db.announcementRead.create({ data: { announcementId: x.announcementId, userId: x.userId } });
}

// Mark All as Read: every announcement of this course that is live now. Scheduled ones stay unread.
export async function markAllRead(x: { userId: number; sectionId: number; now: Date }) {
  const all = await db.announcement.findMany({ where: { sectionId: x.sectionId }, select: { id: true, postAt: true, availableUntil: true } });
  const done = new Set((await db.announcementRead.findMany({ where: { userId: x.userId, announcementId: { in: all.map((a) => a.id) } }, select: { announcementId: true } })).map((r) => r.announcementId));
  const todo = all.filter((a) => !done.has(a.id) && announcementState(a, x.now) === "live");
  if (todo.length) await db.announcementRead.createMany({ data: todo.map((a) => ({ announcementId: a.id, userId: x.userId })) });
}

// A student can reply only to a live announcement with comments on; staff can always reply (to anything in the course).
export async function addReply(x: { sectionId: number; announcementId: number; userId: number; isStaff: boolean; bodyHtml: string; now: Date }) {
  const a = await inSection(x.sectionId, x.announcementId);
  if (!x.isStaff && !(await db.enrollment.count({ where: { userId: x.userId, sectionId: x.sectionId, status: "ACTIVE" } }))) throw new Error("Only members of this course can reply.");
  if (!x.isStaff && announcementState(a, x.now) !== "live") throw new Error("That announcement was not found in this course.");
  if (!x.isStaff && !a.commentsOn) throw new Error("Comments are turned off for this announcement.");
  if (!plainText(x.bodyHtml)) throw new Error("Write something to reply.");
  checkLength(null, x.bodyHtml);
  await db.announcementReply.create({ data: { announcementId: a.id, userId: x.userId, bodyHtml: x.bodyHtml } });
  if (a.authorId !== x.userId) {
    const me = await db.user.findUniqueOrThrow({ where: { id: x.userId }, select: { name: true } });
    await notify([{ userId: a.authorId, kind: "announcement_reply", title: `${me.name} replied to "${a.title}"`, link: `/courses/${x.sectionId}/announcements/${a.id}` }]);
  }
}

export async function deleteReply(x: { sectionId: number; replyId: number; userId: number; isStaff: boolean }) {
  const r = await db.announcementReply.findFirst({ where: { id: x.replyId, announcement: { sectionId: x.sectionId } } });
  if (!r) throw new Error("That reply was not found in this course.");
  if (!x.isStaff && r.userId !== x.userId) throw new Error("You can only delete your own replies.");
  await db.announcementReply.delete({ where: { id: r.id } });
}
