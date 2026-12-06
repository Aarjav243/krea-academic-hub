"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { createCollab, listChat, postChat, saveCollab, saveNote } from "@/lib/tools-data";

type Result = { error?: string; id?: number };

async function run(sectionId: number, work: () => Promise<number | void>): Promise<Result> {
  try {
    const id = await work();
    revalidatePath(`/courses/${sectionId}`, "layout");
    return id ? { id } : {};
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

export async function createCollabAction(sectionId: number, p: { title: string; memberIds: number[] }): Promise<Result> {
  const { id: actorId } = await authorize("tool.use", await sectionTarget(sectionId));
  return run(sectionId, () => createCollab({ sectionId, actorId, ...p }));
}

export async function saveCollabAction(sectionId: number, id: number, body: string): Promise<Result> {
  const { id: actorId } = await authorize("tool.use", await sectionTarget(sectionId));
  return run(sectionId, () => saveCollab({ sectionId, id, actorId, body }));
}

export async function saveNoteAction(sectionId: number, body: string): Promise<Result> {
  const { id: userId } = await authorize("tool.use", await sectionTarget(sectionId));
  return run(sectionId, () => saveNote({ sectionId, userId, body }));
}

// The chat page asks for new messages every few seconds; this reads only those, not the whole page.
export async function newChatAction(sectionId: number, afterId: number) {
  await authorize("course.view", await sectionTarget(sectionId));
  return listChat(sectionId, Number(afterId) || 0);
}

export async function postChatAction(sectionId: number, body: string): Promise<Result> {
  const { id: authorId } = await authorize("tool.use", await sectionTarget(sectionId));
  return run(sectionId, () => postChat({ sectionId, authorId, body }));
}
