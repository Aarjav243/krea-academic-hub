import { authorize, sectionTarget } from "@/lib/authorize";
import { can } from "@/lib/permissions";
import { listOutcomes } from "@/lib/outcomes-data";

// Everyone in the course may read the outcomes. Only staff can add or delete them.
export async function loadOutcomes(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  return { sectionId, isStaff: can(actor, "content.edit", target), items: await listOutcomes(sectionId) };
}
