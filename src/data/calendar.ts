import { getActor } from "@/lib/auth";
import { demoNow } from "@/lib/assignment";
import { toIcs, viewRange, type CalView } from "@/lib/calendar";
import { calendarItems } from "@/lib/calendar-data";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { redirect } from "next/navigation";

// A person's sections: the ones they study in and the ones they teach or assist in.
async function mySections() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const today = await getToday();
  // this term's courses only, like the left rail
  const sections = await db.section.findMany({ where: { id: { in: actor.enrollments.map((e) => e.sectionId) }, term: { startDate: { lte: today }, endDate: { gte: today } } }, include: { course: true } });
  const roleOf = new Map(actor.enrollments.map((e) => [e.sectionId, e.role]));
  const studentSectionIds = sections.filter((s) => roleOf.get(s.id) === "STUDENT" && s.published).map((s) => s.id); // a student sees no dates of an unpublished course
  const staffSectionIds = sections.filter((s) => roleOf.get(s.id) !== "STUDENT").map((s) => s.id);
  return { actor, studentSectionIds, staffSectionIds, sections: sections.sort((a, b) => a.course.code.localeCompare(b.course.code)) };
}

// The Calendar page: one view (month, week or agenda) around a date. Everything is the signed-in person's own.
export async function loadCalendar(view: CalView, dateIso: string | undefined) {
  // public: any signed-in person (also in Student View, which only looks) sees their own calendar
  const { actor, studentSectionIds, staffSectionIds, sections } = await mySections();
  const today = await getToday();
  const anchor = dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso) && !Number.isNaN(Date.parse(dateIso)) ? new Date(`${dateIso}T00:00:00Z`) : today;
  const { start, end } = viewRange(view, anchor);
  const { items, undated } = await calendarItems({ userId: actor.id, studentSectionIds, staffSectionIds, start, end, now: demoNow(today) });
  return {
    view, anchor, today, start, end, items, undated, canEdit: actor.preview == null,
    // the colour list: My calendar first, then each course in code order
    courses: sections.map((s) => ({ sectionId: s.id, code: `${s.course.code}(${s.letter})`, staff: staffSectionIds.includes(s.id) })),
  };
}

// The .ics feed: about two months back and four months ahead.
export async function loadCalendarFeed() {
  // public: any signed-in person gets only their own calendar
  const { actor, studentSectionIds, staffSectionIds } = await mySections();
  const today = await getToday();
  const DAY = 86_400_000;
  const { items } = await calendarItems({ userId: actor.id, studentSectionIds, staffSectionIds, start: new Date(today.getTime() - 60 * DAY), end: new Date(today.getTime() + 120 * DAY), now: demoNow(today) });
  return toIcs(items, demoNow(today));
}
