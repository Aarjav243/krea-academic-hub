import { courseName, tagsOf } from "@/lib/course-name";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { getActor } from "@/lib/auth";
import { redirect } from "next/navigation";

// All Courses: every course the person is in, in three lists by term dates: current, past and future.
export async function loadAllCourses() {
  // public: any signed-in person; only their own enrolments are read
  const actor = await getActor();
  if (!actor) redirect("/login");
  const today = await getToday();
  const [rows, stars] = await Promise.all([
    db.enrollment.findMany({
      where: { userId: actor.id, status: "ACTIVE" },
      include: { section: { include: { term: true, course: { include: { tags: { include: { program: true } } } } } } },
    }),
    db.favoriteCourse.findMany({ where: { userId: actor.id } }),
  ]);
  const starred = new Set(stars.map((s) => s.sectionId));
  const list = rows
    .map((e) => ({
      sectionId: e.sectionId, name: courseName(e.section.course, e.section.letter, tagsOf(e.section.course)), term: e.section.term.name,
      role: e.role, published: e.section.published, favorite: starred.has(e.sectionId), start: e.section.term.startDate, end: e.section.term.endDate,
    }))
    .sort((a, b) => b.start.getTime() - a.start.getTime() || a.name.localeCompare(b.name));
  const group = (keep: (c: (typeof list)[number]) => boolean) => list.filter(keep).map((c) => ({ sectionId: c.sectionId, name: c.name, term: c.term, role: c.role, published: c.published, favorite: c.favorite }));
  return {
    current: group((c) => c.start <= today && c.end >= today),
    past: group((c) => c.end < today),
    future: group((c) => c.start > today),
  };
}
