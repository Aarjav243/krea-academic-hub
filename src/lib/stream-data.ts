import { announcementState } from "./announcements";
import { db } from "./db";

export type StreamItem = { key: string; kind: "Announcement" | "Assignment" | "Discussion" | "Quiz"; title: string; link: string; at: Date; hidden: boolean };

// One feed of the course: newest 30 of announcements, assignments, discussions and quizzes.
// A student sees only what is live. Staff see the rest too, marked hidden.
export async function courseStream(x: { sectionId: number; now: Date; isStaff: boolean }): Promise<StreamItem[]> {
  const where = { sectionId: x.sectionId };
  const base = `/courses/${x.sectionId}`;
  const [notes, tasks, talks, quizzes] = await Promise.all([
    db.announcement.findMany({ where, orderBy: { postAt: "desc" }, take: 30 }),
    db.assignment.findMany({ where, orderBy: { createdAt: "desc" }, take: 30 }),
    db.discussion.findMany({ where, orderBy: { createdAt: "desc" }, take: 30 }),
    db.quiz.findMany({ where, orderBy: { id: "desc" }, take: 30 }),
  ]);
  const all: StreamItem[] = [
    ...notes.map((a) => ({ key: `a${a.id}`, kind: "Announcement" as const, title: a.title, link: `${base}/announcements/${a.id}`, at: a.postAt, hidden: announcementState(a, x.now) !== "live" })),
    ...tasks.map((a) => ({ key: `t${a.id}`, kind: "Assignment" as const, title: a.title, link: `${base}/assignments/${a.id}`, at: a.createdAt, hidden: !a.published })),
    ...talks.map((d) => ({ key: `d${d.id}`, kind: "Discussion" as const, title: d.title, link: `${base}/discussions/${d.id}`, at: d.createdAt, hidden: !d.published || (d.delayedPostAt != null && d.delayedPostAt > x.now) })),
    ...quizzes.map((q) => ({ key: `q${q.id}`, kind: "Quiz" as const, title: q.title, link: `${base}/quizzes/${q.id}`, at: q.availableFrom ?? new Date(0), hidden: !q.published })),
  ];
  // ponytail: a quiz has no created date, so it sorts by its available-from date (or last). Add a createdAt column if the order matters.
  return all.filter((i) => x.isStaff || !i.hidden).sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 30);
}

// The person's own notices that point into this course. The trailing slash keeps course 12 from matching course 1.
export async function courseNotices(userId: number, sectionId: number) {
  const rows = await db.notification.findMany({ where: { userId, link: { startsWith: `/courses/${sectionId}/` } }, orderBy: { id: "desc" }, take: 50 });
  return rows.map((n) => ({ id: n.id, title: n.title, link: n.link as string, read: n.readAt != null, at: n.createdAt }));
}
