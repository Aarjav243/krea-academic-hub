"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { addComment, saveGrade } from "@/lib/grading-data";
import { saveUpload } from "@/lib/storage";
import { checkStudio } from "@/lib/studio-data";

const fail = (e: unknown): { error: string } => {
  if (e instanceof ForbiddenError) throw e;
  return { error: e instanceof Error ? e.message : "Could not save." };
};

// The grader saves a score in SpeedGrader. Changing a score that was already given needs a reason.
export async function saveGradeAction(sectionId: number, assignmentId: number, studentId: number, score: number, reason: string): Promise<{ error?: string; saved?: boolean }> {
  const actor = await authorize("grade.write", await sectionTarget(sectionId));
  try {
    const r = await saveGrade({ sectionId, assignmentId, studentId, graderId: actor.id, score, reason });
    revalidatePath(`/courses/${sectionId}`, "layout");
    return r;
  } catch (e) {
    return fail(e);
  }
}

// A comment on one student's work. Form fields: body, file (optional), studioId (optional: one of the grader's own Studio recordings).
export async function addCommentAction(sectionId: number, assignmentId: number, studentId: number, form: FormData): Promise<{ error?: string }> {
  const actor = await authorize("grade.write", await sectionTarget(sectionId));
  try {
    const upload = form.get("file");
    const file = upload instanceof File && upload.size > 0 ? await saveUpload(upload, actor.id, sectionId) : null;
    const studioId = Number(form.get("studioId")) || null;
    const fileId = file?.id ?? (studioId ? await checkStudio(studioId, actor.id, sectionId) : null);
    await addComment({ sectionId, assignmentId, studentId, authorId: actor.id, body: String(form.get("body") ?? ""), fileId });
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/courses/${sectionId}`, "layout");
  return {};
}
