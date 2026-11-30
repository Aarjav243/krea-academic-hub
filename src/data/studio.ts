import { authorize, sectionTarget } from "@/lib/authorize";
import { listStudio } from "@/lib/studio-data";
import { can } from "@/lib/permissions";

// Studio (5.5): a person's own recordings in this course. Anyone in the course can look; recording is for tool users (not Student View).
export async function loadStudio(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  return { sectionId, canUse: can(actor, "tool.use", target), items: await listStudio(sectionId, actor.id) };
}
