import { authorize } from "@/lib/authorize";
import { NOTICE_KINDS } from "@/lib/account";
import { currentGlobal, getPrefs, listShared } from "@/lib/account-data";
import { courseName, tagsOf } from "@/lib/course-name";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { demoNow } from "@/lib/assignment";
import { fmtDateTime } from "@/lib/format";

// The Account pages. Everything here is about the signed-in person only; in Student View (a teacher looking as a student) it is refused.

export async function loadProfile() {
  const actor = await authorize("account.own");
  const [prefs, user] = await Promise.all([getPrefs(actor.id), db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { name: true, email: true } })]);
  return { name: user.name, email: user.email, pronouns: prefs.pronouns, bio: prefs.bio, links: prefs.links };
}

export async function loadNoticeSettings() {
  const actor = await authorize("account.own");
  const { off } = await getPrefs(actor.id);
  return NOTICE_KINDS.map((k) => ({ kind: k.kind as string, label: k.label as string, on: !off.includes(k.kind) }));
}

// Shared Content plus the courses this person teaches this term (where an item can be imported).
export async function loadShared() {
  const actor = await authorize("account.own");
  const today = await getToday();
  const [items, mine] = await Promise.all([
    listShared(actor.id),
    db.enrollment.findMany({
      where: { userId: actor.id, role: { in: ["TEACHER", "TA"] }, status: "ACTIVE", section: { term: { startDate: { lte: today }, endDate: { gte: today } } } },
      include: { section: { include: { course: { include: { tags: { include: { program: true } } } } } } },
    }),
  ]);
  return {
    items: items.map((i) => ({ id: i.id, title: i.title, type: i.type, from: i.from, when: fmtDateTime(i.at), preview: `/courses/${i.sectionId}/modules/items/${i.itemId}` })),
    courses: mine.map((e) => ({ sectionId: e.sectionId, name: courseName(e.section.course, e.section.letter, tagsOf(e.section.course)) })),
  };
}

export async function loadQr() {
  const actor = await authorize("account.own");
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { name: true, email: true } });
  return { id: actor.id, name: user.name, email: user.email };
}

// History: changes this person made, and changes made to their own records (a student sees their own grade and attendance changes).
export async function loadHistory() {
  const actor = await authorize("account.own");
  const logs = await db.changeLog.findMany({ where: { OR: [{ actorId: actor.id }, { targetUserId: actor.id }] }, orderBy: { id: "desc" }, take: 200 }); // ponytail: newest 200, add paging if needed
  const users = new Map((await db.user.findMany({ where: { id: { in: [...new Set(logs.flatMap((l) => [l.actorId, ...(l.targetUserId ? [l.targetUserId] : [])]))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const secs = new Map((await db.section.findMany({ where: { id: { in: [...new Set(logs.flatMap((l) => (l.sectionId ? [l.sectionId] : [])))] } }, include: { course: true } })).map((s) => [s.id, `${s.course.code} ${s.letter}`]));
  return logs.map((l) => ({
    id: l.id, when: fmtDateTime(l.createdAt), by: l.actorId === actor.id ? "You" : users.get(l.actorId) ?? "Someone",
    about: l.targetUserId == null ? "" : l.targetUserId === actor.id ? "You" : users.get(l.targetUserId) ?? "",
    course: l.sectionId ? secs.get(l.sectionId) ?? "" : "", type: l.recordType, from: l.oldValue ?? "", to: l.newValue, reason: l.reason ?? "",
  }));
}

// Admin: every global announcement, newest first, with whether it is showing now.
export async function loadGlobalAnnouncements() {
  await authorize("announcement.global");
  const now = demoNow(await getToday());
  const [all, live] = await Promise.all([db.globalAnnouncement.findMany({ orderBy: { postAt: "desc" } }), currentGlobal(now)]);
  const showing = new Set(live.map((g) => g.id));
  return { now: now.toISOString(), items: all.map((g) => ({ id: g.id, title: g.title, body: g.body, from: fmtDateTime(g.postAt), until: g.until ? fmtDateTime(g.until) : "", showing: showing.has(g.id) })) };
}
