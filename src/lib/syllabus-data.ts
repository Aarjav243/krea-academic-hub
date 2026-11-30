// The syllabus text of a section (tasks.md 3.12). Callers have already checked that the person is staff (see src/actions/syllabus.ts).
import { db } from "./db";
import { checkLength } from "./text-limits";

export async function saveSyllabus(x: { sectionId: number; actorId: number; bodyHtml: string }) {
  checkLength(null, x.bodyHtml);
  const s = await db.section.findUniqueOrThrow({ where: { id: x.sectionId }, select: { syllabusHtml: true } });
  if (s.syllabusHtml === x.bodyHtml) return;
  await db.section.update({ where: { id: x.sectionId }, data: { syllabusHtml: x.bodyHtml } });
  await db.changeLog.create({ data: { actorId: x.actorId, recordType: "syllabus", sectionId: x.sectionId, oldValue: s.syllabusHtml ? "Syllabus text" : null, newValue: x.bodyHtml ? "Syllabus edited" : "Syllabus cleared" } });
}
