import { notFound } from "next/navigation";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getNote, listChat, listCollabs, openCollab } from "@/lib/tools-data";

// While previewing as a student (Student View) the real person is the teacher, so these show nothing of theirs and cannot be used.
function flags(actor: Awaited<ReturnType<typeof authorize>>, target: Awaited<ReturnType<typeof sectionTarget>>) {
  return { canUse: can(actor, "tool.use", target), mine: actor.preview == null };
}

export async function loadCollabs(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { canUse, mine } = flags(actor, target);
  const enrolments = canUse ? await db.enrollment.findMany({ where: { sectionId, status: "ACTIVE", userId: { not: actor.id } }, include: { user: { select: { name: true } } } }) : [];
  return {
    sectionId, canUse,
    items: mine ? await listCollabs(sectionId, actor.id) : [],
    people: enrolments.map((e) => ({ id: e.userId, name: e.user.name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function loadCollab(sectionId: number, id: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { canUse } = flags(actor, target);
  const doc = await openCollab(sectionId, id, actor.id);
  if (!doc) notFound();
  return { sectionId, canEdit: canUse, ...doc };
}

export async function loadNotebook(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { canUse, mine } = flags(actor, target);
  return { sectionId, canEdit: canUse, body: mine ? await getNote(sectionId, actor.id) : "" };
}

export async function loadChat(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { canUse } = flags(actor, target);
  return { sectionId, canPost: canUse, meId: actor.id, messages: await listChat(sectionId) };
}
