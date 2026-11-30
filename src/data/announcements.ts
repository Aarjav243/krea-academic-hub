import { notFound } from "next/navigation";
import { demoNow } from "@/lib/assignment";
import { announcementState } from "@/lib/announcements";
import { markRead } from "@/lib/announcements-data";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { can, type Actor, type Target } from "@/lib/permissions";

// Staff (content.edit), members, and the demo clock, for an actor already checked with authorize().
async function facts(actor: Actor, target: Target, sectionId: number) {
  const isStaff = can(actor, "content.edit", target);
  const member = isStaff || (await db.enrollment.count({ where: { userId: actor.id, sectionId, status: "ACTIVE" } })) > 0;
  return { isStaff, member, now: demoNow(await getToday()) };
}

const names = async (ids: number[]) => new Map((await db.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));

// The announcements list. A student sees only live ones; staff see scheduled and closed ones too, marked as such.
export async function loadAnnouncements(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { isStaff, now } = await facts(actor, target, sectionId);
  const rows = await db.announcement.findMany({ where: { sectionId }, orderBy: { postAt: "desc" }, include: { replies: { select: { id: true } }, reads: { where: { userId: actor.id }, select: { userId: true } } } });
  const author = await names(rows.map((a) => a.authorId));
  const items = rows
    .map((a) => ({ id: a.id, title: a.title, bodyHtml: a.bodyHtml, author: author.get(a.authorId) ?? "Teacher", postAt: a.postAt, state: announcementState(a, now), unread: a.reads.length === 0, replies: a.replies.length, commentsOn: a.commentsOn }))
    .filter((a) => isStaff || a.state === "live");
  return { sectionId, isStaff, items, unread: items.filter((a) => a.unread && a.state === "live").length };
}

// One announcement with its replies. Opening it marks it read for the person.
export async function loadAnnouncement(sectionId: number, id: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { isStaff, member, now } = await facts(actor, target, sectionId);
  const a = await db.announcement.findFirst({ where: { id, sectionId }, include: { replies: { orderBy: { createdAt: "asc" } } } });
  if (!a || (!isStaff && announcementState(a, now) !== "live")) notFound();
  if (member) await markRead({ userId: actor.id, sectionId, announcementId: a.id });
  const who2 = await names([a.authorId, ...a.replies.map((r) => r.userId)]);
  return {
    sectionId, isStaff, id: a.id, title: a.title, bodyHtml: a.bodyHtml, author: who2.get(a.authorId) ?? "Teacher", postAt: a.postAt, availableUntil: a.availableUntil, state: announcementState(a, now), commentsOn: a.commentsOn,
    preview: actor.preview != null,
    canReply: actor.preview == null && member && (isStaff || a.commentsOn),
    replies: a.replies.map((r) => ({ id: r.id, author: who2.get(r.userId) ?? "Someone", bodyHtml: r.bodyHtml, createdAt: r.createdAt, mine: r.userId === actor.id })),
  };
}

// The new / edit form. "Post to" lists this section and the other sections of the same course that the person also teaches.
export async function loadAnnouncementForm(sectionId: number, id: number | null) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  if (!can(actor, "content.edit", target)) notFound();
  const mine = await db.section.findUniqueOrThrow({ where: { id: sectionId }, select: { courseId: true, termId: true } });
  const others = await db.enrollment.findMany({
    where: { userId: actor.id, status: "ACTIVE", role: { in: ["TEACHER", "TA"] }, section: { courseId: mine.courseId, termId: mine.termId } },
    select: { section: { select: { id: true, code: true } } },
  });
  const sections = [...new Map([...others.map((o) => o.section), ...(await db.section.findMany({ where: { id: sectionId }, select: { id: true, code: true } }))].map((s) => [s.id, s])).values()].sort((a, b) => a.id - b.id);
  const a = id ? await db.announcement.findFirst({ where: { id, sectionId } }) : null;
  if (id && !a) notFound();
  return {
    sectionId, id, sections,
    value: a ? { title: a.title, bodyHtml: a.bodyHtml, postAt: a.postAt, availableUntil: a.availableUntil, commentsOn: a.commentsOn } : { title: "", bodyHtml: "", postAt: null as Date | null, availableUntil: null as Date | null, commentsOn: true },
  };
}
