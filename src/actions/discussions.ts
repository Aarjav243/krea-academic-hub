"use server";

import { revalidatePath } from "next/cache";
import { demoNow } from "@/lib/assignment";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { deleteDiscussion, deleteEntry, editEntry, postEntry, reportEntry, saveDiscussion, setDiscussionFlags, setEntriesRead, toggleLike } from "@/lib/discussions-data";
import { saveUpload } from "@/lib/storage";

type Result = { error?: string; id?: number; liked?: boolean; fileId?: number };
const MAX_ATTACHMENT = 10 * 1024 * 1024; // same as a hand-in
const PREVIEW = "Student View is a preview. Nothing can be posted here.";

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

const when = (iso: string) => (iso ? new Date(iso) : null);
export type DiscussionPayload = {
  title: string; bodyHtml: string; anonymous: "off" | "partial" | "full"; mustReplyFirst: boolean; allowLiking: boolean; published: boolean; peerReview: boolean;
  graded: boolean; points: number; dueAt: string; delayedPostAt: string; lockAt: string; rubricId: number | null; rubricForGrading: boolean;
};

export async function saveDiscussionAction(sectionId: number, id: number | null, p: DiscussionPayload): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, async () => ({
    id: (await saveDiscussion({ sectionId, id: id ?? undefined, actorId, fields: { ...p, dueAt: when(p.dueAt), delayedPostAt: when(p.delayedPostAt), lockAt: when(p.lockAt) } })).id,
  }));
}

export async function setDiscussionFlagsAction(sectionId: number, id: number, flags: Partial<{ pinned: boolean; closed: boolean; published: boolean }>): Promise<Result> {
  await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => setDiscussionFlags({ sectionId, id, flags }));
}

export async function deleteDiscussionAction(sectionId: number, id: number): Promise<Result> {
  await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteDiscussion({ sectionId, id }));
}

// Everything below is something a person does as themselves. Student View may look but not post.
export async function postEntryAction(sectionId: number, discussionId: number, p: { parentId: number | null; bodyHtml: string; anonymous: boolean; fileId?: number | null }): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  const now = demoNow(await getToday());
  return run(sectionId, async () => ({ id: (await postEntry({ sectionId, discussionId, userId: actor.id, ...p, fileId: p.fileId ?? null, now })).id }));
}

// Form field: file. The file is kept for the poster in this course and is not listed on the Files page; the post then points to it.
export async function uploadPostFileAction(sectionId: number, form: FormData): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  const up = form.get("file");
  if (!(up instanceof File) || !up.size) return { error: "Choose a file to attach." };
  try {
    return { fileId: (await saveUpload(up, actor.id, sectionId, MAX_ATTACHMENT)).id };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not upload." };
  }
}

// Mark posts read or unread for the signed-in person only. Student View keeps no marks.
export async function setReadAction(sectionId: number, discussionId: number, entryIds: number[] | "all", read: boolean): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  return run(sectionId, () => setEntriesRead({ sectionId, discussionId, userId: actor.id, entryIds, read }));
}

export async function editEntryAction(sectionId: number, entryId: number, bodyHtml: string): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  const now = demoNow(await getToday());
  return run(sectionId, () => editEntry({ sectionId, entryId, userId: actor.id, bodyHtml, now }));
}

export async function deleteEntryAction(sectionId: number, entryId: number): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  return run(sectionId, () => deleteEntry({ sectionId, entryId, userId: actor.id }));
}

export async function toggleLikeAction(sectionId: number, entryId: number): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  return run(sectionId, () => toggleLike({ sectionId, entryId, userId: actor.id }));
}

export async function reportEntryAction(sectionId: number, entryId: number, reason: string): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  return run(sectionId, () => reportEntry({ sectionId, entryId, userId: actor.id, reason }));
}
