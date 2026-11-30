import { db } from "./db";
import { datesFor, studentStatus, type State } from "./assignment";
import { groupIdsOf } from "./assignment-data";

export type WorkItem = { id: number; sectionId: number; code: string; title: string; points: number; dueAt: Date | null; state: State; late: boolean; score: number | null };

// A student's published assignments in some of their courses, each with their own dates and status (an override can change the due date).
export async function myWork(userId: number, sectionIds: number[], now: Date): Promise<WorkItem[]> {
  if (!sectionIds.length) return [];
  const [assignments, subs] = await Promise.all([
    db.assignment.findMany({ where: { sectionId: { in: sectionIds }, published: true }, include: { overrides: true, section: { include: { course: true } } } }),
    db.submission.findMany({ where: { userId, assignment: { sectionId: { in: sectionIds }, published: true } }, include: { gradeEntries: { orderBy: { id: "desc" }, take: 1 } } }),
  ]);
  const mine = new Map(subs.map((s) => [s.assignmentId, s]));
  const groups = new Map(await Promise.all(sectionIds.map(async (id) => [id, await groupIdsOf(id, userId)] as const)));
  // A column with nothing to hand in (Participation) is not work to do until it has a mark.
  return assignments.filter((a) => a.submissionTypes !== "none" || mine.get(a.id)?.status === "graded").map((a) => {
    const dates = datesFor(a, a.overrides, userId, groups.get(a.sectionId) ?? []);
    const sub = mine.get(a.id);
    const graded = sub?.status === "graded";
    const { state, late } = studentStatus({ dates, now, submittedAt: sub?.submittedAt ?? null, graded, excused: sub?.excused ?? false });
    return { id: a.id, sectionId: a.sectionId, code: a.section.course.code, title: a.title, points: a.points, dueAt: dates.dueAt, state, late, score: graded ? sub?.gradeEntries[0]?.score ?? null : null };
  });
}

// Work still to do: not handed in and open (due) or past its due date (missing). Soonest first; undated last.
export const todoOf = (items: WorkItem[]) =>
  items.filter((i) => i.state === "due" || i.state === "missing").sort((a, b) => (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity) || a.id - b.id);

// Points earned over points possible, for the graded work in one course. Null when nothing is graded yet.
export function gradePct(items: WorkItem[]): number | null {
  const graded = items.filter((i) => i.state === "graded" && i.score != null);
  const possible = graded.reduce((n, i) => n + i.points, 0);
  return possible > 0 ? Math.round((graded.reduce((n, i) => n + (i.score ?? 0), 0) / possible) * 1000) / 10 : null;
}

// Hand-ins waiting for a grade, per assignment, in the given courses (what a teacher sees as "needs grading").
export async function needsGrading(sectionIds: number[]) {
  if (!sectionIds.length) return [];
  const subs = await db.submission.findMany({ where: { status: "submitted", assignment: { sectionId: { in: sectionIds }, published: true } }, select: { assignment: { select: { id: true, title: true, sectionId: true, section: { select: { course: { select: { code: true } } } } } } } });
  const by = new Map<number, { id: number; sectionId: number; code: string; title: string; count: number }>();
  for (const s of subs) {
    const a = s.assignment;
    by.set(a.id, { id: a.id, sectionId: a.sectionId, code: a.section.course.code, title: a.title, count: (by.get(a.id)?.count ?? 0) + 1 });
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.id - b.id);
}
