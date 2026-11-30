"use server";

import { revalidatePath } from "next/cache";
import { demoNow } from "@/lib/assignment";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import {
  deleteBank, deleteQuestion, deleteQuiz, finishAttempt, gradeAttempt, moveQuestion, previewResult, regrade, saveAccommodation, saveAnswers, saveBank, saveQuestion, saveQuiz, setQuizPublished, startAttempt,
} from "@/lib/quizzes-data";

type Result = { error?: string; id?: number; result?: Awaited<ReturnType<typeof previewResult>> };
const PREVIEW = "Student View is a preview. Quizzes cannot be taken here.";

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

const when = (iso: string) => (iso ? new Date(iso) : null);
export type QuizPayload = {
  title: string; bodyHtml: string; quizType: string; timeLimitMin: string; allowedAttempts: string; shuffleAnswers: boolean; scoringPolicy: string; showCorrect: string; oneAtATime: boolean;
  accessCode: string; dueAt: string; availableFrom: string; availableUntil: string; published: boolean;
};

export async function saveQuizAction(sectionId: number, id: number | null, kind: "classic" | "new", p: QuizPayload): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, async () => ({
    id: (await saveQuiz({
      sectionId, id: id ?? undefined, actorId, kind,
      fields: { ...p, timeLimitMin: p.timeLimitMin.trim() ? Number(p.timeLimitMin) : null, allowedAttempts: p.allowedAttempts.trim() ? Number(p.allowedAttempts) : 1, accessCode: p.accessCode.trim() || null, dueAt: when(p.dueAt), availableFrom: when(p.availableFrom), availableUntil: when(p.availableUntil) },
    })).id,
  }));
}

export async function setQuizPublishedAction(sectionId: number, id: number, published: boolean): Promise<Result> {
  await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => setQuizPublished({ sectionId, id, published }));
}

export async function deleteQuizAction(sectionId: number, id: number): Promise<Result> {
  await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteQuiz({ sectionId, id }));
}

export async function saveQuestionAction(sectionId: number, p: { id?: number; quizId?: number; bankId?: number; type: string; points: number; data: Record<string, unknown> }): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, async () => ({ id: (await saveQuestion({ sectionId, actorId, ...p })).id }));
}

export async function deleteQuestionAction(sectionId: number, id: number): Promise<Result> {
  await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteQuestion({ sectionId, id }));
}

export async function moveQuestionAction(sectionId: number, id: number, dir: -1 | 1): Promise<Result> {
  await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => moveQuestion({ sectionId, id, dir }));
}

export async function saveBankAction(sectionId: number, id: number | null, title: string): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, async () => ({ id: (await saveBank({ sectionId, id: id ?? undefined, actorId, title })).id }));
}

export async function deleteBankAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteBank({ sectionId, id, actorId }));
}

// A teacher's trial run: marks the answers and keeps nothing.
export async function previewResultAction(sectionId: number, quizId: number, answers: Record<string, unknown>): Promise<Result> {
  await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, async () => ({ result: await previewResult({ sectionId, quizId, answers }) }));
}

// Marking and moderating.
export async function gradeAttemptAction(sectionId: number, attemptId: number, marks: Record<string, number>, fudge: number, reason: string): Promise<Result> {
  const { id: graderId } = await authorize("grade.write", await sectionTarget(sectionId));
  const now = demoNow(await getToday());
  return run(sectionId, () => gradeAttempt({ sectionId, attemptId, graderId, marks, fudge, now, reason }));
}

export async function regradeAction(sectionId: number, quizId: number, questionId: number, mode: "full_credit" | "rescore"): Promise<Result> {
  const { id: graderId } = await authorize("grade.write", await sectionTarget(sectionId));
  const now = demoNow(await getToday());
  return run(sectionId, async () => { await regrade({ sectionId, quizId, questionId, mode, graderId, now }); });
}

export async function saveAccommodationAction(sectionId: number, quizId: number, userId: number, extraAttempts: number, extraTimeMin: number): Promise<Result> {
  const { id: actorId } = await authorize("grade.write", await sectionTarget(sectionId));
  return run(sectionId, () => saveAccommodation({ sectionId, quizId, userId, extraAttempts, extraTimeMin, actorId }));
}

// Everything below is something a student does as themselves. Student View may look but not take the quiz.
export async function startAttemptAction(sectionId: number, quizId: number, code: string): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  const now = demoNow(await getToday());
  return run(sectionId, async () => ({ id: (await startAttempt({ sectionId, quizId, userId: actor.id, code, now })).id }));
}

export async function saveAnswersAction(sectionId: number, attemptId: number, answers: Record<string, unknown>): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  const now = demoNow(await getToday());
  try { await saveAnswers({ sectionId, attemptId, userId: actor.id, answers, now }); return {}; } catch (e) { return { error: e instanceof Error ? e.message : "Could not save." }; } // no revalidate: this runs every few seconds
}

export async function finishAttemptAction(sectionId: number, attemptId: number, answers: Record<string, unknown>): Promise<Result> {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview != null) return { error: PREVIEW };
  const now = demoNow(await getToday());
  return run(sectionId, async () => ({ id: (await finishAttempt({ sectionId, attemptId, userId: actor.id, answers, now })).id }));
}
