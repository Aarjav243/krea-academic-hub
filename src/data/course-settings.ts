import { authorize, sectionTarget } from "@/lib/authorize";
import { courseMenu } from "@/lib/course-menu";
import { parseSettings } from "@/lib/course-settings";
import { db } from "@/lib/db";

// Everything the Settings tabs show for one course. Staff only.
export async function loadSettings(sectionId: number) {
  await authorize("content.edit", await sectionTarget(sectionId));
  const s = await db.section.findUniqueOrThrow({ where: { id: sectionId }, include: { course: true, term: true } });
  const siblings = await db.section.findMany({ where: { termId: s.termId, courseId: s.courseId }, orderBy: { letter: "asc" }, select: { id: true, code: true, letter: true, published: true } });
  return {
    sectionId, code: s.code, title: s.course.title, term: s.term.name, published: s.published, homePage: s.homePage,
    settings: parseSettings(s.settingsJson),
    menu: courseMenu(s.navHidden, s.navOrder, true), // every item, in order, with `hidden`
    siblings,
  };
}
