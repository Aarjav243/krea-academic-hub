"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { submitFinalGrades, type FinalGradeRow } from "@/lib/final-grade-data";

// A professor or TA submits final letter grades and Trajectory words (task 2.20).
export async function submitFinalGradesAction(sectionId: number, rows: FinalGradeRow[], reason: string): Promise<{ error?: string; saved?: number }> {
  const actor = await authorize("finalgrade.set", await sectionTarget(sectionId));
  try {
    const { saved } = await submitFinalGrades({ sectionId, actorId: actor.id, rows, reason });
    revalidatePath(`/courses/${sectionId}/final-grades`);
    revalidatePath("/grades-credits");
    return { saved };
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}
