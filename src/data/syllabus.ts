import { loadAssignments } from "@/data/assignments";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { monthGrid } from "@/lib/mini-calendar";
import { can } from "@/lib/permissions";
import { summaryRows, todayIndex } from "@/lib/syllabus";

// The syllabus text, the Course Summary (the assignments this person can see, by due date) and the month calendar.
export async function loadSyllabus(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const [s, work] = await Promise.all([
    db.section.findUniqueOrThrow({ where: { id: sectionId }, select: { syllabusHtml: true } }),
    loadAssignments(sectionId), // already limited to what this person may see, with their own due dates
  ]);
  const rows = summaryRows(work.items.filter((i) => work.canEdit ? i.published : true), work.groups);
  const today = work.now;
  const month = monthGrid(today);
  const dueDays = rows.filter((r) => r.dueAt && r.dueAt.getUTCFullYear() === today.getUTCFullYear() && r.dueAt.getUTCMonth() === today.getUTCMonth()).map((r) => r.dueAt!.getUTCDate());
  return {
    sectionId, canEdit: can(actor, "content.edit", target), bodyHtml: s.syllabusHtml, rows, todayRow: todayIndex(rows, today),
    calendar: { ...month, today: today.getUTCDate(), dueDays },
  };
}
