"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { dropStudent, registerStudent, setWindow } from "@/lib/registration-data";

const fail = (e: unknown): { error: string } => {
  if (e instanceof ForbiddenError) throw e;
  return { error: e instanceof Error ? e.message : "Could not save." };
};
const asDate = (v: FormDataEntryValue | null) => new Date(`${String(v ?? "")}T00:00:00Z`);

// A student registers for, or drops, a section of the next term. The rules (window, seats, credits, prerequisites) are checked in registration-data.ts.
export async function registerAction(sectionId: number, drop: boolean): Promise<{ error?: string }> {
  const actor = await authorize("register");
  try {
    const i = { userId: actor.id, sectionId, today: await getToday(), actorId: actor.id };
    await (drop ? dropStudent(i) : registerStudent(i));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/registration");
  return {};
}

// The admin opens or changes the registration window of a term.
export async function setWindowAction(form: FormData): Promise<{ error?: string }> {
  const actor = await authorize("registration.window");
  try {
    await setWindow({ termId: Number(form.get("termId")), opensAt: asDate(form.get("opens")), closesAt: asDate(form.get("closes")), actorId: actor.id });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/registration");
  revalidatePath("/registration");
  return {};
}

// The admin adds or drops a student after add/drop has ended (or any time). It always needs a reason and goes in the change log.
export async function changeEnrollmentAction(form: FormData): Promise<{ error?: string }> {
  const rollNo = String(form.get("rollNo") ?? "").trim();
  const code = String(form.get("section") ?? "").trim();
  const section = await db.section.findUnique({ where: { code } });
  const actor = await authorize("enrollment.manage", section ? await sectionTarget(section.id) : {});
  try {
    const profile = await db.studentProfile.findUnique({ where: { rollNo } });
    if (!profile) return { error: `No student has roll number ${rollNo || "(empty)"}.` };
    if (!section) return { error: `No section has the code ${code || "(empty)"}.` };
    const i = { userId: profile.userId, sectionId: section.id, today: await getToday(), actorId: actor.id, reason: String(form.get("reason") ?? "") };
    await (form.get("what") === "drop" ? dropStudent(i) : registerStudent(i));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/registration");
  return {};
}
