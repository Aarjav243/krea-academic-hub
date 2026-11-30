"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { demoNow } from "@/lib/assignment";
import { saveAssignment, saveGroup, submitWork } from "@/lib/assignment-data";
import { db } from "@/lib/db";
import { saveUpload } from "@/lib/storage";

const fail = (e: unknown): { error: string } => {
  if (e instanceof ForbiddenError) throw e;
  return { error: e instanceof Error ? e.message : "Could not save." };
};
const when = (iso: string) => (iso ? new Date(iso) : null);

export type AssignmentPayload = {
  id: number | null; title: string; bodyHtml: string; points: number; groupId: number | null; displayGradeAs: string; types: string[]; allowedAttempts: number | null;
  peerReview: boolean; anonymousGrading: boolean; rubricId: number | null; rubricForGrading: boolean; dueAt: string; availableFrom: string; availableUntil: string;
  overrides: { userId: number; dueAt: string; availableFrom: string; availableUntil: string }[]; publish: boolean; notify: boolean;
};

// Teacher, TA or admin saves an assignment (draft, or "Save & Publish").
export async function saveAssignmentAction(sectionId: number, p: AssignmentPayload): Promise<{ error?: string; id?: number }> {
  const actor = await authorize("content.edit", await sectionTarget(sectionId));
  try {
    const saved = await saveAssignment({
      sectionId, id: p.id ?? undefined, actorId: actor.id, publish: p.publish, notify: p.notify,
      fields: { title: p.title, bodyHtml: p.bodyHtml, points: p.points, groupId: p.groupId, displayGradeAs: p.displayGradeAs, submissionTypes: p.types, allowedAttempts: p.allowedAttempts, peerReview: p.peerReview, anonymousGrading: p.anonymousGrading, rubricId: p.rubricId, rubricForGrading: p.rubricForGrading, dueAt: when(p.dueAt), availableFrom: when(p.availableFrom), availableUntil: when(p.availableUntil) },
      overrides: p.overrides.map((o) => ({ userId: o.userId, groupId: null, dueAt: when(o.dueAt), availableFrom: when(o.availableFrom), availableUntil: when(o.availableUntil) })),
    });
    revalidatePath(`/courses/${sectionId}/assignments`);
    return { id: saved.id };
  } catch (e) {
    return fail(e);
  }
}

export async function saveGroupAction(sectionId: number, g: { id?: number; name: string; weight: number }): Promise<{ error?: string }> {
  await authorize("content.edit", await sectionTarget(sectionId));
  try {
    await saveGroup({ sectionId, ...g });
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/courses/${sectionId}/assignments`);
  return {};
}

// The student hands in text, a link, a file or a Drive file. Form fields: text, url, file, driveFileId.
export async function submitWorkAction(assignmentId: number, form: FormData): Promise<{ error?: string }> {
  const a = await db.assignment.findUnique({ where: { id: assignmentId }, select: { sectionId: true } });
  if (!a) return { error: "That assignment was not found." };
  const target = await sectionTarget(a.sectionId);
  const actor = await authorize("course.view", target);
  await authorize("submission.submit", { ...target, studentId: actor.id });
  try {
    const upload = form.get("file");
    const file = upload instanceof File && upload.size > 0 ? await saveUpload(upload, actor.id, a.sectionId) : null;
    const drive = Number(form.get("driveFileId")) || undefined; // a Google Drive demo file; submitWork checks the student may use it
    await submitWork({ assignmentId, userId: actor.id, now: demoNow(await getToday()), bodyText: String(form.get("text") ?? ""), url: String(form.get("url") ?? ""), fileId: file?.id, driveFileId: drive });
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/courses/${a.sectionId}/assignments`);
  return {};
}
