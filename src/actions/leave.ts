"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { applyLeave, decideLeave, decideLeaveAsAdmin, stateOf } from "@/lib/leave-data";
import { db } from "@/lib/db";
import { saveUpload } from "@/lib/storage";

const fail = (e: unknown): { error: string } => {
  if (e instanceof ForbiddenError) throw e;
  return { error: e instanceof Error ? e.message : "Could not save." };
};
const asDate = (v: FormDataEntryValue | null) => new Date(`${String(v ?? "")}T00:00:00Z`);

// The student applies for leave: two dates, a reason, and an optional file (a doctor's note).
export async function applyLeaveAction(form: FormData): Promise<{ error?: string }> {
  const actor = await authorize("leave.apply");
  try {
    const upload = form.get("file");
    const file = upload instanceof File && upload.size > 0 ? await saveUpload(upload, actor.id) : null;
    await applyLeave({ studentId: actor.id, fromDate: asDate(form.get("from")), toDate: asDate(form.get("to")), reason: String(form.get("reason") ?? ""), fileId: file?.id });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/leave");
  return {};
}

// A professor decides for the courses they teach that this leave touches; the admin decides for everything.
export async function decideLeaveAction(leaveId: number, decision: "APPROVED" | "REJECTED"): Promise<{ error?: string }> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  const leave = await db.leaveRequest.findUnique({ where: { id: leaveId } });
  if (!leave) return { error: "That leave request was not found." };
  const today = await getToday();
  try {
    if (actor.siteRoles.some((r) => r.kind === "ADMIN")) {
      await authorize("leave.decide");
      await decideLeaveAsAdmin({ leaveId, decision, approverId: actor.id, today });
    } else {
      const now = await stateOf(leave.studentId, leaveId, today);
      const mine = now.affectedSectionIds.filter((s) => actor.enrollments.some((e) => e.sectionId === s && e.role === "TEACHER") && !now.approvals.some((a) => a.kind === "PROFESSOR" && a.sectionId === s));
      if (!mine.length) await authorize("leave.decide"); // nothing of theirs to decide: refused
      for (const sectionId of mine) {
        await authorize("leave.decide", await sectionTarget(sectionId));
        await decideLeave({ leaveId, decision, sectionId, approverId: actor.id, today });
        if (decision === "REJECTED") break;
      }
    }
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/leave");
  return {};
}
