import { notFound } from "next/navigation";
import { authorize, sectionTarget } from "@/lib/authorize";
import { can } from "@/lib/permissions";
import { courseMenu } from "@/lib/course-menu";
import { courseName, tagsOf } from "@/lib/course-name";
import { db } from "@/lib/db";

// Header and menu for one course page.
export async function loadCourse(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const s = await db.section.findUniqueOrThrow({ where: { id: sectionId }, include: { term: true, course: { include: { tags: { include: { program: true } } } } } });
  const canEdit = can(actor, "content.edit", target);
  if (!s.published && !canEdit && actor.preview == null) notFound(); // students cannot open an unpublished course (a teacher in Student View still can)
  return { sectionId, name: courseName(s.course, s.letter, tagsOf(s.course)), code: s.course.code, term: s.term.name, canEdit, menu: courseMenu(s.navHidden, s.navOrder, canEdit) };
}
