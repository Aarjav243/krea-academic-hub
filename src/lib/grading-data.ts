import { db } from "./db";
import { noticeRows } from "./notify";

// Every grade lives in the database as a new row: GradeEntry holds the score, ChangeLog holds who/when/why.
// Old rows are never changed or deleted (append-only). The current grade is the newest GradeEntry.
async function studentSubmission(sectionId: number, assignmentId: number, studentId: number) {
  const a = await db.assignment.findFirst({ where: { id: assignmentId, sectionId }, include: { section: { include: { course: true } } } });
  if (!a) throw new Error("That assignment was not found in this course.");
  const enrolled = await db.enrollment.findFirst({ where: { sectionId, userId: studentId, role: "STUDENT" } });
  if (!enrolled) throw new Error("That person is not a student in this course.");
  // The student may have handed in nothing yet; the grader can still grade or comment, so make the row.
  const sub = await db.submission.upsert({ where: { assignmentId_userId: { assignmentId, userId: studentId } }, update: {}, create: { assignmentId, userId: studentId } });
  return { a, sub };
}

// The grader types a score. A new score adds a GradeEntry + a ChangeLog row + a "graded" notification, all or nothing.
// Changing a score that was already given needs a reason. The same score again does nothing.
export async function saveGrade({ sectionId, assignmentId, studentId, graderId, score, reason }: { sectionId: number; assignmentId: number; studentId: number; graderId: number; score: number; reason: string }) {
  if (!Number.isFinite(score) || score < 0) throw new Error("Type a score of 0 or more.");
  const { a, sub } = await studentSubmission(sectionId, assignmentId, studentId);
  const now = Math.round(score * 100) / 100;
  const link = `/courses/${sectionId}/assignments/${assignmentId}`;
  const wantsNotice = (await noticeRows([{ userId: studentId, kind: "graded", title: "", link }])).length > 0;

  // The "last score" is read inside the transaction, so two saves at the same moment cannot both pass the reason check.
  return db.$transaction(async (tx) => {
    const last = await tx.gradeEntry.findFirst({ where: { submissionId: sub.id }, orderBy: { id: "desc" } });
    if (last?.score != null && Math.round(last.score * 100) / 100 === now) return { saved: false }; // seed scores have extra decimals; compare as shown
    if (now > a.points) throw new Error(`A score cannot be more than the ${a.points} points of this assignment.`);
    if (last?.score != null && !reason.trim()) throw new Error("Give a reason for changing a score that was already given.");

    // ponytail: the log names the assignment by title (it has no assignment column); two assignments with one title share a history
    const label = (v: number | null | undefined) => (v == null ? null : `${a.title}: ${v}`);
    await tx.gradeEntry.create({ data: { submissionId: sub.id, score: now, graderId } });
    await tx.changeLog.create({ data: { actorId: graderId, recordType: "grade", targetUserId: studentId, sectionId, oldValue: label(last?.score), newValue: label(now)!, reason: reason.trim() || null } });
    await tx.submission.update({ where: { id: sub.id }, data: { status: "graded" } });
    if (wantsNotice) await tx.notification.create({ data: { userId: studentId, kind: "graded", title: `${last ? "Grade changed" : "Graded"}: ${a.title} (${a.section.course.code})`, link } });
    return { saved: true };
  });
}

// A comment from the grader on one student's work (emoji are just text). The student sees it on their assignment page.
export async function addComment({ sectionId, assignmentId, studentId, authorId, body, fileId }: { sectionId: number; assignmentId: number; studentId: number; authorId: number; body: string; fileId: number | null }) {
  if (!body.trim()) throw new Error("Write a comment first.");
  const { sub } = await studentSubmission(sectionId, assignmentId, studentId);
  return db.submissionComment.create({ data: { submissionId: sub.id, authorId, body: body.trim(), fileId } });
}
