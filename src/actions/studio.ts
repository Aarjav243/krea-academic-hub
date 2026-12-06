"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { can } from "@/lib/permissions";
import { stagedFrom } from "@/lib/storage";
import { saveStudio, listMyStudio } from "@/lib/studio-data";

// Form fields: upload (the recording, from addUploads), title. A teacher's or TA's recording is shared with the course; a student's stays private.
export async function saveStudioAction(sectionId: number, form: FormData): Promise<{ error?: string }> {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("tool.use", target);
  try {
    const [file] = await stagedFrom(form, actor.id);
    if (!file) return { error: "The recording is empty. Record something first." };
    await saveStudio({ sectionId, ownerId: actor.id, title: String(form.get("title") ?? ""), file, shared: can(actor, "content.edit", target) });
    revalidatePath(`/courses/${sectionId}/studio`);
    return {};
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

// For the editor's Insert > Media list: the signed-in person's recordings in any course.
export async function myStudioAction() {
  const actor = await authorize("files.own", {});
  return listMyStudio(actor.id);
}
