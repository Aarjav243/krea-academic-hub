"use server";

import { revalidatePath } from "next/cache";
import { addUser, createCourse, createDiscipline, createTerm, editDiscipline, editTerm, enrollStaff, removeStaff, removeUser, restoreUser } from "@/lib/admin-data";
import type { NewUserRole } from "@/lib/admin";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { dropStudent, registerStudent } from "@/lib/registration-data";

const fail = (e: unknown): { error: string } => {
  if (e instanceof ForbiddenError) throw e;
  return { error: e instanceof Error ? e.message : "Could not save." };
};
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => (text(f, k) === "" ? NaN : Number(text(f, k)));
const asDate = (v: string) => new Date(`${v}T00:00:00Z`);
const refresh = () => {
  revalidatePath("/admin", "layout");
};

// 6.1 Add a student, professor or TA (admin only). The email is made from the name when left blank.
export async function addUserAction(form: FormData): Promise<{ error?: string; id?: number }> {
  const actor = await authorize("user.manage");
  try {
    const u = await addUser({
      name: text(form, "name"), email: text(form, "email"), role: text(form, "role") as NewUserRole,
      batchYear: num(form, "batch") || undefined, degreeYears: num(form, "degree") || undefined,
      programIds: form.getAll("programs").map(Number).filter(Boolean), actorId: actor.id,
    });
    refresh();
    return { id: u.id };
  } catch (e) {
    return fail(e);
  }
}

// "Remove" switches the person off (see removeUser). Needs a reason.
export async function removeUserAction(userId: number, reason: string, restore: boolean): Promise<{ error?: string }> {
  const actor = await authorize("user.manage");
  try {
    await (restore ? restoreUser : removeUser)({ userId, actorId: actor.id, reason });
  } catch (e) {
    return fail(e);
  }
  refresh();
  return {};
}

// Put a person in a section: a student goes through the registration rules, a professor or TA is simply added. HOD: own discipline only.
export async function enrolAction(form: FormData): Promise<{ error?: string }> {
  const code = text(form, "section");
  const section = await db.section.findUnique({ where: { code } });
  const actor = await authorize("enrollment.manage", section ? await sectionTarget(section.id) : {});
  try {
    if (!section) return { error: `No section has the code ${code || "(empty)"}.` };
    const userId = Number(form.get("userId"));
    const reason = text(form, "reason");
    const role = text(form, "role");
    if (role === "STUDENT") await registerStudent({ userId, sectionId: section.id, today: await getToday(), actorId: actor.id, reason });
    else await enrollStaff({ userId, sectionId: section.id, role: role as "TA" | "TEACHER", actorId: actor.id, reason });
  } catch (e) {
    return fail(e);
  }
  refresh();
  revalidatePath("/admin/registration");
  return {};
}

// Take a person out of one section (any role).
export async function dropEnrolAction(enrollmentId: number, reason: string): Promise<{ error?: string }> {
  const e = await db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
  const actor = await authorize("enrollment.manage", await sectionTarget(e.sectionId));
  try {
    if (e.role === "STUDENT") await dropStudent({ userId: e.userId, sectionId: e.sectionId, today: await getToday(), actorId: actor.id, reason });
    else await removeStaff({ userId: e.userId, sectionId: e.sectionId, role: e.role, actorId: actor.id, reason });
  } catch (err) {
    return fail(err);
  }
  refresh();
  revalidatePath("/admin/registration");
  return {};
}

// 6.2 Create a course. Core (KCCS) courses have no discipline and are admin only; a HOD can only use their own discipline.
export async function createCourseAction(form: FormData): Promise<{ error?: string }> {
  const disciplineId = num(form, "discipline");
  const actor = await authorize("course.create", Number.isNaN(disciplineId) ? {} : { disciplineId });
  try {
    const tags = form.getAll("programs").map((id) => ({ programId: Number(id), tag: (text(form, `tag-${id}`) === "E" ? "E" : "R") as "R" | "E" }));
    const count = num(form, "sections");
    await createCourse({
      code: text(form, "code").toUpperCase(), title: text(form, "title"), credits: num(form, "credits"), seatLimit: num(form, "seats"),
      disciplineId: Number.isNaN(disciplineId) ? null : disciplineId, crossCode: text(form, "crossCode").toUpperCase() || null, tags,
      prereqCodes: text(form, "prereqs").split(/[\s,]+/), actorId: actor.id,
      sections: count > 0 ? { termId: num(form, "term"), batch: num(form, "batch"), trimester: num(form, "trimester"), count } : null,
    });
  } catch (e) {
    return fail(e);
  }
  refresh();
  return {};
}

// 6.3 Terms and disciplines (admin only).
export async function createTermAction(form: FormData): Promise<{ error?: string }> {
  const actor = await authorize("term.create");
  try {
    await createTerm({ name: text(form, "name"), start: asDate(text(form, "start")), end: asDate(text(form, "end")), actorId: actor.id });
  } catch (e) {
    return fail(e);
  }
  refresh();
  revalidatePath("/admin/registration");
  return {};
}

export async function createDisciplineAction(form: FormData): Promise<{ error?: string }> {
  const actor = await authorize("discipline.create");
  try {
    await createDiscipline({ code: text(form, "code").toUpperCase(), name: text(form, "name"), actorId: actor.id });
  } catch (e) {
    return fail(e);
  }
  refresh();
  return {};
}

// Edit a term's name and dates, or a discipline's name (the code stays).
export async function editTermAction(id: number, form: FormData): Promise<{ error?: string }> {
  const actor = await authorize("term.create");
  try {
    await editTerm({ id, name: text(form, "name"), start: asDate(text(form, "start")), end: asDate(text(form, "end")), actorId: actor.id });
  } catch (e) {
    return fail(e);
  }
  refresh();
  revalidatePath("/admin/registration");
  return {};
}

export async function editDisciplineAction(id: number, form: FormData): Promise<{ error?: string }> {
  const actor = await authorize("discipline.create");
  try {
    await editDiscipline({ id, name: text(form, "name"), actorId: actor.id });
  } catch (e) {
    return fail(e);
  }
  refresh();
  return {};
}
