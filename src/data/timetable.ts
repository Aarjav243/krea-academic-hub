import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { clashingIds, classesOn, weekDays, type Entry } from "@/lib/timetable";

export type TimetableView = "day" | "week";

// The Timetable page: the signed-in person's weekly classes (a student's courses, or the ones a professor or TA teaches), for the day or week around a date.
export async function loadTimetable(view: TimetableView, dateIso: string | undefined) {
  // public: any signed-in person (also in Student View, which only looks) sees their own timetable
  const actor = await getActor();
  if (!actor) redirect("/login");
  const today = await getToday();
  const anchor = dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso) && !Number.isNaN(Date.parse(dateIso)) ? new Date(`${dateIso}T00:00:00Z`) : today;
  const sectionIds = actor.enrollments.map((e) => e.sectionId);
  const slots = await db.timetableSlot.findMany({ where: { sectionId: { in: sectionIds } }, include: { section: { include: { course: true, term: true } } } });
  const teachers = new Map(
    (await db.enrollment.findMany({ where: { sectionId: { in: sectionIds }, role: "TEACHER", status: "ACTIVE" }, include: { user: { select: { name: true } } } })).map((e) => [e.sectionId, e.user.name]),
  );
  const entries: Entry[] = slots.map((x) => ({
    id: x.id, sectionId: x.sectionId, code: `${x.section.course.code}(${x.section.letter})`, name: x.section.course.title, dayOfWeek: x.dayOfWeek, startTime: x.startTime, endTime: x.endTime,
    room: x.room, teacher: teachers.get(x.sectionId) ?? "", term: { start: x.section.term.startDate, end: x.section.term.endDate },
  }));
  const dates = view === "week" ? weekDays(anchor) : [anchor];
  const days = dates.map((date) => ({ date, classes: classesOn(entries, date) }));
  // a clash is two classes on the same day that overlap, among the ones held in this view
  const clashes = clashingIds(days.flatMap((d) => d.classes));
  return { view, anchor, today, days, clashes, staff: actor.enrollments.some((e) => e.role !== "STUDENT") };
}
