import { demoNow } from "@/lib/assignment";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { currentGlobal, getCards } from "@/lib/account-data";
import { CARD_COLORS, orderCards } from "@/lib/cards";
import { streakDays } from "@/lib/streak";
import { gradePct, myWork, needsGrading, todoOf } from "@/lib/work-data";
import { loadShell } from "./shell";

// The dashboard: everything is about the signed-in person's own courses this term. A student sees Course work, grades and
// their teachers; staff see what needs grading and how many students they have.
const DAY = 86_400_000;
// Plain text for a one-line preview. ponytail: strips tags and four common entities only; the text is shown as text, never as HTML.
const preview = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim().slice(0, 160);

export async function loadDashboard() {
  // public: loadShell checks that someone is signed in; every query below is limited to that person's own courses
  const me = await loadShell();
  const today = await getToday();
  const now = demoNow(today);
  const asStudent = me.courses.filter((c) => c.role === "STUDENT");
  const asStaff = me.courses.filter((c) => c.role !== "STUDENT");
  const work = await myWork(me.id, asStudent.map((c) => c.sectionId), now);
  const todo = todoOf(work);
  const all = me.courses.map((c) => c.sectionId);

  const [announcements, people, counts, toGrade, global, prefs, term, events] = await Promise.all([
    db.announcement.findMany({ where: { sectionId: { in: all }, postAt: { lte: now }, OR: [{ availableUntil: null }, { availableUntil: { gt: now } }] }, orderBy: { postAt: "desc" }, take: 20 }),
    asStudent.length ? db.enrollment.findMany({ where: { sectionId: { in: asStudent.map((c) => c.sectionId) }, role: { in: ["TEACHER", "TA"] }, status: "ACTIVE" }, include: { user: { select: { id: true, name: true } } } }) : [],
    asStaff.length ? db.enrollment.groupBy({ by: ["sectionId"], where: { sectionId: { in: asStaff.map((c) => c.sectionId) }, role: "STUDENT", status: "ACTIVE" }, _count: true }) : [],
    needsGrading(asStaff.map((c) => c.sectionId)),
    currentGlobal(now),
    getCards(me.id),
    db.term.findFirst({ where: { startDate: { lte: today }, endDate: { gte: today } } }),
    // my own tasks (personal calendar events), a month either side of today
    db.calendarEvent.findMany({ where: { ownerId: me.id, sectionId: null, startsAt: { gte: new Date(now.getTime() - 30 * DAY), lte: new Date(now.getTime() + 30 * DAY) } }, orderBy: { startsAt: "asc" } }),
  ]);
  const [authors, reads] = await Promise.all([
    db.user.findMany({ where: { id: { in: [...new Set(announcements.map((a) => a.authorId))] } }, select: { id: true, name: true } }),
    db.announcementRead.findMany({ where: { userId: me.id, announcementId: { in: announcements.map((a) => a.id) } }, select: { announcementId: true } }),
  ]);
  const author = new Map(authors.map((u) => [u.id, u.name]));
  const read = new Set(reads.map((r) => r.announcementId));
  const name = new Map(me.courses.map((c) => [c.sectionId, c.name]));
  const code = new Map(me.courses.map((c) => [c.sectionId, c.code]));
  // A student never sees a course that is not published. Staff see it in its own section, with a Publish button.
  const visible = me.courses.filter((c) => c.published || c.role !== "STUDENT");
  const starred = visible.some((c) => c.favorite) ? visible.filter((c) => c.favorite) : visible;
  const cards = orderCards(starred, prefs.order).map((c, i) => ({
    sectionId: c.sectionId, code: c.code, name: c.name, term: c.term, role: c.role, published: c.published,
    nickname: prefs.cards[c.sectionId]?.nickname ?? "", color: prefs.cards[c.sectionId]?.color ?? CARD_COLORS[i % CARD_COLORS.length], customColor: prefs.cards[c.sectionId]?.color ?? "",
  }));

  return {
    name: me.name, isStudent: asStudent.length > 0,
    cards,
    now,
    // every item of my work (the page filters and counts it); the page needs only these fields
    work: work.map((i) => ({ id: i.id, sectionId: i.sectionId, code: i.code, title: i.title, points: i.points, dueAt: i.dueAt, state: i.state, score: i.score })),
    grades: asStudent.map((c) => {
      const next = todo.find((i) => i.sectionId === c.sectionId && i.state === "due");
      return { sectionId: c.sectionId, name: c.name, term: c.term, pct: gradePct(work.filter((i) => i.sectionId === c.sectionId)), next: next ? { id: next.id, title: next.title, dueAt: next.dueAt } : null };
    }),
    streak: streakDays(work.filter((i) => i.state === "missing" && i.dueAt).map((i) => i.dueAt!), term?.startDate ?? today, now),
    tasks: events.map((e) => ({ id: e.id, title: e.title, startsAt: e.startsAt, done: e.doneAt != null })),
    global: global.map((g) => ({ id: g.id, title: g.title, body: g.body })),
    announcements: announcements.map((a) => ({ id: a.id, sectionId: a.sectionId, course: code.get(a.sectionId) ?? "", title: a.title, by: author.get(a.authorId) ?? "", postAt: a.postAt, preview: preview(a.bodyHtml), read: read.has(a.id) })),
    people: people.map((p) => ({ id: p.id, userId: p.user.id, sectionId: p.sectionId, course: code.get(p.sectionId) ?? "", name: p.user.name, role: p.role === "TA" ? "Teaching Assistant" : "Teacher" })),
    classes: asStaff.map((c) => ({ sectionId: c.sectionId, name: name.get(c.sectionId) ?? "", students: counts.find((x) => x.sectionId === c.sectionId)?._count ?? 0 })),
    toGrade,
  };
}
