"use server";

import { revalidatePath } from "next/cache";
import { addReply, deleteAnnouncement, deleteReply, editAnnouncement, markAllRead, markRead, postAnnouncement } from "@/lib/announcements-data";
import { demoNow } from "@/lib/assignment";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { can } from "@/lib/permissions";

type Result = { error?: string; id?: number };

async function run(sectionId: number, work: () => Promise<Result | void>): Promise<Result> {
  try {
    const out = await work();
    revalidatePath(`/courses/${sectionId}`, "layout");
    return out ?? {};
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

export type AnnouncementPayload = { sectionIds: number[]; title: string; bodyHtml: string; postAt: string; availableUntil: string; commentsOn: boolean };
const fieldsOf = (p: AnnouncementPayload, now: Date) => ({ title: p.title, bodyHtml: p.bodyHtml, postAt: p.postAt ? new Date(p.postAt) : now, availableUntil: p.availableUntil ? new Date(p.availableUntil) : null, commentsOn: p.commentsOn });

// Post to the chosen sections: the person must be staff in every one of them.
export async function postAnnouncementAction(sectionId: number, p: AnnouncementPayload): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  for (const other of p.sectionIds.filter((s) => s !== sectionId)) await authorize("content.edit", await sectionTarget(other));
  const now = demoNow(await getToday());
  return run(sectionId, async () => ({ id: (await postAnnouncement({ sectionIds: p.sectionIds, actorId, now, fields: fieldsOf(p, now) }))[0] }));
}

export async function editAnnouncementAction(sectionId: number, id: number, p: AnnouncementPayload): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  const now = demoNow(await getToday());
  return run(sectionId, () => editAnnouncement({ sectionId, id, actorId, now, fields: fieldsOf(p, now) }));
}

export async function deleteAnnouncementAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteAnnouncement({ sectionId, id, actorId }));
}

// Anyone who can see the course may mark their own dots read; the data layer only touches their own rows.
export async function markAllReadAction(sectionId: number): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  const now = demoNow(await getToday());
  return run(sectionId, () => markAllRead({ userId: actor.id, sectionId, now }));
}

// The dashboard's tick on one announcement: marks it read for this person only.
export async function markAnnouncementReadAction(sectionId: number, announcementId: number): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  return run(sectionId, () => markRead({ userId: actor.id, sectionId, announcementId }));
}

export async function addReplyAction(sectionId: number, announcementId: number, bodyHtml: string): Promise<Result> {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const now = demoNow(await getToday());
  return run(sectionId, () => addReply({ sectionId, announcementId, userId: actor.id, isStaff: can(actor, "content.edit", target), bodyHtml, now }));
}

export async function deleteReplyAction(sectionId: number, replyId: number): Promise<Result> {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  return run(sectionId, () => deleteReply({ sectionId, replyId, userId: actor.id, isStaff: can(actor, "content.edit", target) }));
}
