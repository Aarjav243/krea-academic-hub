"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { QUESTIONS, type Answers } from "@/lib/feedback";
import { createForm, setOpens, submitFeedback } from "@/lib/feedback-data";

// A student sends the feedback form of one of their courses (once; the answer is saved with no name on it).
export async function submitFeedbackAction(sectionId: number, form: FormData): Promise<{ error?: string }> {
  const actor = await authorize("feedback.submit", await sectionTarget(sectionId));
  const ratings = Object.fromEntries(QUESTIONS.map((q) => [q.key, Number(form.get(q.key))])) as Answers;
  try {
    await submitFeedback({ userId: actor.id, sectionId, today: await getToday(), ratings, comment: String(form.get("comment") ?? "") });
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not send." };
  }
  revalidatePath("/feedback");
  revalidatePath(`/attendance/${sectionId}`);
  return {};
}

const opensAt = (form: FormData) => {
  const v = String(form.get("opens") ?? "").trim();
  return v ? new Date(`${v}T00:00:00Z`) : null;
};

// Admin: make a section's feedback form, or move its opening date (blank = open at once).
export async function saveFeedbackFormAction(sectionId: number, exists: boolean, form: FormData): Promise<{ error?: string }> {
  const actor = await authorize("feedback.manage");
  try {
    await (exists ? setOpens : createForm)({ sectionId, opensAt: opensAt(form), actorId: actor.id });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  revalidatePath("/admin/feedback");
  revalidatePath("/feedback");
  return {};
}
