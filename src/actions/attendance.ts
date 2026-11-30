"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { recordAttendance } from "@/lib/attendance-data";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { parseRule, type RuleInput } from "@/lib/marks-rule";

// A teacher or TA changes one student's attendance for one class. Returns an error message instead of throwing so the page can show it.
export async function markAttendanceAction(sessionId: number, studentId: number, status: "PRESENT" | "ABSENT", reason: string): Promise<{ error?: string }> {
  const session = await db.classSession.findUnique({ where: { id: sessionId }, select: { sectionId: true } });
  if (!session) return { error: "That class was not found." };
  const actor = await authorize("attendance.mark", await sectionTarget(session.sectionId));
  try {
    await recordAttendance({ sessionId, studentId, status, reason, actorId: actor.id, today: await getToday() });
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  revalidatePath(`/courses/${session.sectionId}/attendance`);
  return {};
}

// A teacher sets how attendance turns into marks for their course (task 2.19). The gradebook column follows at once.
export async function saveMarksRuleAction(sectionId: number, input: RuleInput): Promise<{ error?: string }> {
  await authorize("attendance.rule.set", await sectionTarget(sectionId));
  const parsed = parseRule(input);
  if ("error" in parsed) return { error: parsed.error };
  const r = parsed.rule;
  const data = { kind: r.kind, marks: r.kind === "ALL_OR_NOTHING" ? r.marks : null, thresholdPct: r.kind === "ALL_OR_NOTHING" ? r.thresholdPct : null, perClass: r.kind === "PER_CLASS" ? r.perClass : null, cap: r.kind === "PER_CLASS" ? r.cap : null };
  await db.attendanceMarksRule.upsert({ where: { sectionId }, create: { sectionId, ...data }, update: data });
  revalidatePath(`/courses/${sectionId}/settings`);
  revalidatePath(`/courses/${sectionId}/grades`);
  return {};
}
