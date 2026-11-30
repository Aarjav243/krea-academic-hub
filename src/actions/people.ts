"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { deleteGroup, saveGroup } from "@/lib/people-data";

type Result = { error?: string };

async function run(sectionId: number, work: () => Promise<void>): Promise<Result> {
  try {
    await work();
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  revalidatePath(`/courses/${sectionId}/people`);
  return {};
}

export async function saveGroupAction(sectionId: number, id: number | null, name: string, memberIds: number[]): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => saveGroup({ sectionId, id: id ?? undefined, actorId, name, memberIds }));
}

export async function deleteGroupAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteGroup({ sectionId, id, actorId }));
}
