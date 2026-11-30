"use server";

import { revalidatePath } from "next/cache";
import { exportGradesCsv } from "@/data/gradebook";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { addParticipation, importGrades, saveGradebookSettings } from "@/lib/gradebook-data";

const fail = (e: unknown): { error: string } => {
  if (e instanceof ForbiddenError) throw e;
  return { error: e instanceof Error ? e.message : "Could not save." };
};

// The grade file to download (Export). Staff who can grade only.
export async function exportGradesAction(sectionId: number): Promise<{ text: string; name: string }> {
  await authorize("grade.write", await sectionTarget(sectionId));
  return exportGradesCsv(sectionId);
}

// Import: every score in the file is saved like a SpeedGrader score. A file with any problem saves nothing.
export async function importGradesAction(sectionId: number, text: string): Promise<{ error?: string; saved?: number }> {
  const actor = await authorize("grade.write", await sectionTarget(sectionId));
  try {
    const r = await importGrades({ sectionId, graderId: actor.id, text });
    if (r.errors.length) return { error: r.errors.slice(0, 5).join(" ") + (r.errors.length > 5 ? ` (and ${r.errors.length - 5} more)` : "") };
    revalidatePath(`/courses/${sectionId}`, "layout");
    return { saved: r.saved };
  } catch (e) {
    return fail(e);
  }
}

// "Add Participation column": same permission as grading.
export async function addParticipationAction(sectionId: number, points: number): Promise<{ error?: string }> {
  const actor = await authorize("grade.write", await sectionTarget(sectionId));
  try {
    await addParticipation({ sectionId, actorId: actor.id, points });
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/courses/${sectionId}`, "layout");
  return {};
}

// Gradebook Settings: the weighting switch, each group's weight and how many lowest scores each group ignores.
export async function saveGradebookSettingsAction(sectionId: number, weighted: boolean, weights: Record<number, number>, drops: Record<number, number>): Promise<{ error?: string }> {
  const actor = await authorize("content.edit", await sectionTarget(sectionId));
  try {
    await saveGradebookSettings({ sectionId, actorId: actor.id, weighted, weights, drops });
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/courses/${sectionId}`, "layout");
  return {};
}
