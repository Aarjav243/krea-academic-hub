import { recentAnnouncements } from "@/lib/announcements-data";
import { demoNow } from "@/lib/assignment";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { monthGrid } from "@/lib/mini-calendar";
import { homeTarget } from "@/lib/pages";
import { can } from "@/lib/permissions";
import { myWork, needsGrading, todoOf } from "@/lib/work-data";

// The course home page and its right sidebar. A student sees their own to-do; a teacher sees what needs grading.
export async function loadCourseHome(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const canEdit = can(actor, "content.edit", target);
  const today = await getToday();
  const s = await db.section.findUniqueOrThrow({ where: { id: sectionId }, select: { published: true, syllabusHtml: true, homePage: true } });
  const hasFront = (await db.page.count({ where: { sectionId, frontPage: true, published: true } })) > 0;
  const isMember = (await db.enrollment.count({ where: { userId: actor.id, sectionId, status: "ACTIVE" } })) > 0;
  const isStudent = isMember && !canEdit;

  const mine = isStudent ? await myWork(actor.id, [sectionId], demoNow(today)) : [];
  const published = canEdit ? await db.assignment.findMany({ where: { sectionId, published: true }, select: { dueAt: true } }) : [];
  const dueDates = isStudent ? mine.map((i) => i.dueAt) : published.map((a) => a.dueAt);
  const month = monthGrid(today);
  const dueDays = dueDates.filter((d): d is Date => d != null && d.getUTCFullYear() === today.getUTCFullYear() && d.getUTCMonth() === today.getUTCMonth()).map((d) => d.getUTCDate());

  return {
    sectionId, canEdit, isStudent, published: s.published, syllabusHtml: s.syllabusHtml,
    target: homeTarget(s.homePage, hasFront), // what Choose Home Page picked; the page redirects unless it is the activity stream
    announcements: await recentAnnouncements(sectionId, actor.id, demoNow(today)),
    todo: todoOf(mine).slice(0, 5),
    toGrade: canEdit ? (await needsGrading([sectionId])).slice(0, 5) : [],
    calendar: { ...month, today: today.getUTCDate(), dueDays },
  };
}
