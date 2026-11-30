import { db } from "@/lib/db";
import { gradePoints, TRAJECTORIES, type TrajectoryName } from "@/lib/grades";

export type FinalGradeRow = { studentId: number; letter: string; trajectory: TrajectoryName };

// The professor or TA submits final grades (prd 8, G8.x). No approval step: students see them at once.
// Every row is checked first; then all changes are saved together, each with a ChangeLog row. Old rows stay (append-only).
// A row that matches the current grade is skipped. Changing a grade that already exists needs a reason.
export async function submitFinalGrades({ sectionId, actorId, rows, reason }: { sectionId: number; actorId: number; rows: FinalGradeRow[]; reason: string }) {
  const enrollments = await db.enrollment.findMany({
    where: { sectionId, role: "STUDENT", status: "ACTIVE", userId: { in: rows.map((r) => r.studentId) } },
    include: { finalGrades: { orderBy: { id: "desc" }, take: 1 } },
  });
  const byStudent = new Map(enrollments.map((e) => [e.userId, e]));

  let changesExisting = false;
  const writes = rows.flatMap((r) => {
    gradePoints(r.letter); // throws "Unknown grade"
    if (!TRAJECTORIES.includes(r.trajectory)) throw new Error(`Unknown trajectory: ${r.trajectory}`);
    const enr = byStudent.get(r.studentId);
    if (!enr) throw new Error("That person is not a student in this course.");
    const old = enr.finalGrades[0];
    if (old && old.letter === r.letter && old.trajectory === r.trajectory) return [];
    if (old) changesExisting = true;
    return [{ enr, r, oldValue: old ? `${old.letter} / ${old.trajectory}` : null }];
  });
  if (changesExisting && !reason.trim()) throw new Error("Give a reason for changing a grade that was already submitted.");

  await db.$transaction(
    writes.flatMap(({ enr, r, oldValue }) => [
      db.finalGradeEntry.create({ data: { enrollmentId: enr.id, letter: r.letter, trajectory: r.trajectory, setById: actorId, reason: reason.trim() || null } }),
      db.changeLog.create({ data: { actorId, recordType: "final_grade", targetUserId: r.studentId, sectionId, oldValue, newValue: `${r.letter} / ${r.trajectory}`, reason: reason.trim() || null } }),
    ]),
  );
  return { saved: writes.length };
}
