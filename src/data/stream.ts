import { demoNow } from "@/lib/assignment";
import { authorize, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { can } from "@/lib/permissions";
import { courseNotices, courseStream } from "@/lib/stream-data";

export async function loadStream(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const isStaff = can(actor, "content.edit", target);
  return { sectionId, isStaff, items: await courseStream({ sectionId, now: demoNow(await getToday()), isStaff }) };
}

// Student View is a look, not a person: it shows no notices.
export async function loadCourseNotices(sectionId: number) {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  return { sectionId, items: actor.preview != null ? [] : await courseNotices(actor.id, sectionId) };
}
