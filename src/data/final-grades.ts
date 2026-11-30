import { loadAttendance } from "@/lib/attendance-data";
import { authorize, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";

// The Final Grades page: every active student with the current letter and Trajectory, plus attendance for the eligibility warning.
export async function loadFinalGrades(sectionId: number) {
  await authorize("finalgrade.set", await sectionTarget(sectionId));
  const enrolled = await db.enrollment.findMany({
    where: { sectionId, role: "STUDENT", status: "ACTIVE" },
    include: { user: { select: { id: true, name: true, profile: { select: { rollNo: true } } } }, finalGrades: { orderBy: { id: "desc" }, take: 1 } },
  });
  const { sections } = await loadAttendance([sectionId], await getToday(), enrolled.map((e) => e.userId));
  return enrolled
    .map((e) => {
      const stats = sections.get(sectionId)?.byStudent.get(e.userId)?.stats;
      const g = e.finalGrades[0];
      return { studentId: e.userId, name: e.user.name, rollNo: e.user.profile?.rollNo ?? "", pct: stats?.pct ?? null, eligible: stats?.eligible ?? true, letter: g?.letter ?? "", trajectory: g?.trajectory ?? "" };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
