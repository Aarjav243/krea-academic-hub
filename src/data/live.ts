import { notFound } from "next/navigation";
import { authorize, sectionTarget } from "@/lib/authorize";
import { demoNow } from "@/lib/assignment";
import { getToday } from "@/lib/demo-clock";
import { listLive, openRoom } from "@/lib/live-data";
import { can } from "@/lib/permissions";

// BigBlueButton demo (5.6). Everyone in the course can look; staff can schedule; joining is for course members (not admin, not Student View).
export async function loadLive(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  return { sectionId, canSchedule: can(actor, "content.edit", target), canJoin: can(actor, "tool.use", target), ...(await listLive(sectionId, demoNow(await getToday()))) };
}

export async function loadRoom(sectionId: number, id: number) {
  const actor = await authorize("tool.use", await sectionTarget(sectionId));
  const room = await openRoom(sectionId, id, actor.id);
  if (!room) notFound();
  return { sectionId, ...room };
}
