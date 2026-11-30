import { validateEvent, type CalItem } from "./calendar";
import { db } from "./db";
import { myWork } from "./work-data";

export type EventFields = { title: string; details: string; startsAt: Date; endsAt: Date | null; location: string | null };

// Everything on one person's calendar between start (inclusive) and end (exclusive): class sessions, assignment due dates and events.
// A student sees their own due dates (an override can change them); staff see the due dates of the courses they teach.
// `undated` = published assignments with no due date (the Undated list).
export async function calendarItems(o: { userId: number; studentSectionIds: number[]; staffSectionIds: number[]; start: Date; end: Date; now: Date }) {
  const all = [...new Set([...o.studentSectionIds, ...o.staffSectionIds])];
  const inRange = { gte: o.start, lt: o.end };
  const [sessions, events, staffWork, mine] = await Promise.all([
    db.classSession.findMany({ where: { sectionId: { in: all }, startsAt: inRange }, include: { section: { include: { course: true } } }, orderBy: { startsAt: "asc" } }),
    db.calendarEvent.findMany({ where: { startsAt: inRange, OR: [{ ownerId: o.userId, sectionId: null }, { sectionId: { in: all } }] }, orderBy: { startsAt: "asc" } }),
    o.staffSectionIds.length ? db.assignment.findMany({ where: { sectionId: { in: o.staffSectionIds }, published: true }, include: { section: { include: { course: true } } } }) : [],
    myWork(o.userId, o.studentSectionIds, o.now),
  ]);
  const staff = new Set(o.staffSectionIds);

  const assignments: CalItem[] = [
    ...mine.map((w) => ({ key: `assignment-${w.id}`, kind: "assignment" as const, sectionId: w.sectionId, title: w.title, startsAt: w.dueAt, endsAt: null, details: w.code, link: `/courses/${w.sectionId}/assignments/${w.id}` })),
    ...staffWork.map((a) => ({ key: `assignment-${a.id}`, kind: "assignment" as const, sectionId: a.sectionId, title: a.title, startsAt: a.dueAt, endsAt: null, details: a.section.course.code, link: `/courses/${a.sectionId}/assignments/${a.id}` })),
  ];
  const items: CalItem[] = [
    ...sessions.map((s) => ({ key: `class-${s.id}`, kind: "class" as const, sectionId: s.sectionId, title: `${s.section.course.code} class`, startsAt: s.startsAt, endsAt: s.endsAt, location: s.room, details: s.section.course.title, link: `/courses/${s.sectionId}` })),
    ...assignments.filter((a) => a.startsAt && a.startsAt >= o.start && a.startsAt < o.end),
    ...events.map((e) => ({ key: `event-${e.id}`, kind: "event" as const, sectionId: e.sectionId, title: e.title, startsAt: e.startsAt, endsAt: e.endsAt, location: e.location, details: e.details, editable: e.ownerId === o.userId || (e.sectionId != null && staff.has(e.sectionId)) })),
  ].sort((a, b) => a.startsAt!.getTime() - b.startsAt!.getTime() || a.key.localeCompare(b.key));
  return { items, undated: assignments.filter((a) => a.startsAt == null) };
}

// A personal event (sectionId null) or a course event (only staff of that course). Returns the new id.
export async function createEvent(o: { userId: number; staffSectionIds: number[]; sectionId: number | null; fields: EventFields }) {
  const problem = validateEvent(o.fields);
  if (problem) throw new Error(problem);
  if (o.sectionId != null && !o.staffSectionIds.includes(o.sectionId)) throw new Error("Only staff of the course may add an event for it.");
  return (await db.calendarEvent.create({ data: { ownerId: o.userId, sectionId: o.sectionId, title: o.fields.title.trim(), details: o.fields.details, startsAt: o.fields.startsAt, endsAt: o.fields.endsAt, location: o.fields.location?.trim() || null } })).id;
}

// The owner, or staff of the event's course, may change or delete it. Nobody else.
async function ownEvent(id: number, userId: number, staffSectionIds: number[]) {
  const e = await db.calendarEvent.findUnique({ where: { id } });
  if (!e) throw new Error("That event was not found.");
  if (e.ownerId !== userId && !(e.sectionId != null && staffSectionIds.includes(e.sectionId))) throw new Error("You are not allowed to change this event.");
  return e;
}

export async function editEvent(o: { id: number; userId: number; staffSectionIds: number[]; fields: EventFields }) {
  await ownEvent(o.id, o.userId, o.staffSectionIds);
  const problem = validateEvent(o.fields);
  if (problem) throw new Error(problem);
  await db.calendarEvent.update({ where: { id: o.id }, data: { title: o.fields.title.trim(), details: o.fields.details, startsAt: o.fields.startsAt, endsAt: o.fields.endsAt, location: o.fields.location?.trim() || null } });
}

export async function deleteEvent(o: { id: number; userId: number; staffSectionIds: number[] }) {
  await ownEvent(o.id, o.userId, o.staffSectionIds);
  await db.calendarEvent.delete({ where: { id: o.id } });
}

// The tick on a personal task: its owner only. Course events have no tick.
export async function setEventDone(o: { id: number; userId: number; done: boolean; now: Date }) {
  const e = await db.calendarEvent.findUnique({ where: { id: o.id } });
  if (!e) throw new Error("That event was not found.");
  if (e.ownerId !== o.userId) throw new Error("You are not allowed to change this task.");
  if (e.sectionId != null) throw new Error("Only a personal task can be ticked.");
  await db.calendarEvent.update({ where: { id: o.id }, data: { doneAt: o.done ? o.now : null } });
}
