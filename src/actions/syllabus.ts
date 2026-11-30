"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { saveSyllabus } from "@/lib/syllabus-data";

export async function saveSyllabusAction(sectionId: number, bodyHtml: string): Promise<{ error?: string }> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  try {
    await saveSyllabus({ sectionId, actorId, bodyHtml });
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  revalidatePath(`/courses/${sectionId}`, "layout");
  return {};
}
