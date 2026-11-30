"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { STUDENT_VIEW_COOKIE } from "@/lib/student-view";

export async function enterStudentViewAction(sectionId: number) {
  await authorize("content.edit", await sectionTarget(sectionId)); // only staff of the course can preview it
  (await cookies()).set(STUDENT_VIEW_COOKIE, String(sectionId), { httpOnly: true, sameSite: "lax", path: "/" });
  redirect(`/courses/${sectionId}`);
}

// Works while previewing, so it asks only for "course.view" (which a previewing teacher still has).
export async function leaveStudentViewAction(sectionId: number) {
  await authorize("course.view", await sectionTarget(sectionId));
  (await cookies()).delete(STUDENT_VIEW_COOKIE);
  redirect(`/courses/${sectionId}/settings`);
}

// Clears what the preview left behind: the "viewed" marks on module items and the "read" marks on announcements, for this person in this course.
export async function resetStudentAction(sectionId: number) {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  if (actor.preview !== sectionId) return; // only inside Student View
  await db.moduleItemCompletion.deleteMany({ where: { userId: actor.id, item: { module: { sectionId } } } });
  await db.announcementRead.deleteMany({ where: { userId: actor.id, announcement: { sectionId } } });
  redirect(`/courses/${sectionId}`);
}
