"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { cancelLive, scheduleLive } from "@/lib/live-data";

async function run(sectionId: number, work: () => Promise<unknown>): Promise<{ error?: string }> {
  try {
    await work();
    revalidatePath(`/courses/${sectionId}`, "layout");
    return {};
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

export async function scheduleLiveAction(sectionId: number, p: { title: string; startsAt: string; minutes: number }) {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => scheduleLive({ sectionId, actorId, title: p.title, startsAt: p.startsAt ? new Date(p.startsAt) : null, minutes: p.minutes }));
}

export async function cancelLiveAction(sectionId: number, id: number) {
  await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => cancelLive({ sectionId, id }));
}
