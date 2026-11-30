"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { createOutcome, deleteOutcome } from "@/lib/outcomes-data";

type Result = { error?: string };

async function run(sectionId: number, work: () => Promise<unknown>): Promise<Result> {
  try {
    await work();
    revalidatePath(`/courses/${sectionId}`, "layout");
    return {};
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

export async function createOutcomeAction(sectionId: number, p: { title: string; description: string; masteryPoints: number }): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => createOutcome({ sectionId, actorId, ...p }));
}

export async function deleteOutcomeAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteOutcome({ sectionId, id, actorId }));
}
