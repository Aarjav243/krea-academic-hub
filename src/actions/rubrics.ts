"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { deleteRubric, saveRubric, saveRubricAssessment, type CriterionInput } from "@/lib/rubrics-data";

type Result = { error?: string; id?: number; total?: number };

async function run(sectionId: number, work: () => Promise<Result | void>): Promise<Result> {
  try {
    const out = await work();
    revalidatePath(`/courses/${sectionId}`, "layout");
    return out ?? {};
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

export async function saveRubricAction(sectionId: number, id: number | null, p: { title: string; criteria: CriterionInput[] }): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, async () => ({ id: await saveRubric({ sectionId, id: id ?? undefined, actorId, ...p }) }));
}

export async function deleteRubricAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteRubric({ sectionId, id, actorId }));
}

// The grader picks ratings in SpeedGrader. If the rubric sets the grade, changing a score that was already given needs a reason.
export async function saveRubricAssessmentAction(sectionId: number, assignmentId: number, studentId: number, p: { scores: Record<number, number>; comments: Record<number, string>; reason: string }): Promise<Result> {
  const { id: graderId } = await authorize("grade.write", await sectionTarget(sectionId));
  return run(sectionId, async () => ({ total: (await saveRubricAssessment({ sectionId, assignmentId, studentId, graderId, ...p })).total }));
}
