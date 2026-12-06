import { cache } from "react";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import { courseName, tagsOf } from "@/lib/course-name";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getToday } from "@/lib/demo-clock";
import { remind } from "@/lib/feedback-data";
import { listNotifications } from "@/lib/home-data";
import { unreadCount } from "@/lib/inbox-data";

// What the left rail needs: who is signed in, and their courses this term. cache: the layout and the dashboard both ask for it in one page view.
export const loadShell = cache(async () => {
  // public: any signed-in person may see the rail; it returns only their own name and courses
  const actor = await getActor();
  if (!actor) redirect("/login");
  const today = await getToday();
  const enrollments = await db.enrollment.findMany({
    where: { userId: actor.id, status: "ACTIVE", section: { term: { startDate: { lte: today }, endDate: { gte: today } } } },
    include: { section: { include: { term: true, course: { include: { discipline: true, tags: { include: { program: true } } } } } } },
  });
  const stars = new Set((await db.favoriteCourse.findMany({ where: { userId: actor.id } })).map((f) => f.sectionId));
  const courses = enrollments
    .map((e) => {
      const { course, id, letter, term, published } = e.section;
      return { sectionId: id, name: courseName(course, letter, tagsOf(course)), term: term.name, code: course.code, role: e.role, favorite: stars.has(id), published };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
  if (actor.isStudent && !actor.preview) await remind(actor.id, today); // lazy reminders: one bell notice per open, unsent feedback form
  return {
    id: actor.id,
    name: actor.name,
    notifications: await listNotifications(actor.id),
    inboxUnread: await unreadCount(actor.id),
    email: actor.email,
    courses,
    isStudent: actor.isStudent,
    studentView: actor.preview ?? null,
    isStaff: can(actor, "report.view", {}), // admin, HOD, professor or TA: sees Reports
    isAdmin: can(actor, "announcement.global", {}),
    hasAdminArea: can(actor, "admin.view", {}), // admin or HOD: the rail link opens the admin overview, not just Reports
  };
});
