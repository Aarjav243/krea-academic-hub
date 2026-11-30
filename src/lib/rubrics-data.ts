import { db } from "./db";
import { saveGrade } from "./grading-data";
import { assessmentTotal, gradeFromRubric, rubricPoints, validateRubric, type Criterion, type Rating } from "./rubrics";

export type CriterionInput = { id: number | null; description: string; points: number; ratings: Rating[]; outcomeId?: number | null };
type Scores = Record<number, number>;

export const toCriteria = (rows: { id: number; description: string; points: number; ratings: unknown; outcomeId?: number | null }[]): Criterion[] =>
  rows.map((c) => ({ id: c.id, description: c.description, points: c.points, ratings: c.ratings as Rating[], outcomeId: c.outcomeId ?? null }));

// Create or change a rubric. A criterion that keeps its id stays (so old assessments still point at it); new ones are added, missing ones dropped.
export async function saveRubric(x: { sectionId: number; id?: number; actorId: number; title: string; criteria: CriterionInput[] }) {
  const title = x.title.trim();
  const problem = validateRubric({ title, criteria: x.criteria.map((c) => ({ ...c, id: c.id ?? 0 })) });
  if (problem) throw new Error(problem);
  const crit = (c: CriterionInput, position: number) => ({ position, description: c.description.trim(), points: c.points, ratings: c.ratings, outcomeId: c.outcomeId ?? null });
  const linked = [...new Set(x.criteria.flatMap((c) => (c.outcomeId ? [c.outcomeId] : [])))];
  if (linked.length && (await db.outcome.count({ where: { id: { in: linked }, sectionId: x.sectionId } })) !== linked.length) throw new Error("That outcome was not found in this course.");

  if (!x.id) {
    const made = await db.rubric.create({ data: { sectionId: x.sectionId, title, criteria: { create: x.criteria.map(crit) } } });
    await db.changeLog.create({ data: { actorId: x.actorId, recordType: "rubric", sectionId: x.sectionId, newValue: title } });
    return made.id;
  }
  const before = await db.rubric.findFirst({ where: { id: x.id, sectionId: x.sectionId }, include: { criteria: true } });
  if (!before) throw new Error("That rubric was not found in this course.");
  const have = new Set(before.criteria.map((c) => c.id));
  const keep = x.criteria.flatMap((c) => (c.id == null ? [] : [c.id]));
  if (keep.some((id) => !have.has(id))) throw new Error("That rubric has no such criterion.");
  await db.$transaction([
    db.rubric.update({ where: { id: before.id }, data: { title } }),
    db.rubricCriterion.deleteMany({ where: { rubricId: before.id, id: { notIn: keep } } }),
    ...x.criteria.map((c, i) => (c.id == null ? db.rubricCriterion.create({ data: { rubricId: before.id, ...crit(c, i) } }) : db.rubricCriterion.update({ where: { id: c.id }, data: crit(c, i) }))),
    db.changeLog.create({ data: { actorId: x.actorId, recordType: "rubric", sectionId: x.sectionId, oldValue: before.title, newValue: title } }),
  ]);
  return before.id;
}

// A rubric that was used to assess someone's work stays (their rubric view would break). An unused one goes; its assignments just lose it.
export async function deleteRubric(x: { sectionId: number; id: number; actorId: number }) {
  const r = await db.rubric.findFirst({ where: { id: x.id, sectionId: x.sectionId } });
  if (!r) throw new Error("That rubric was not found in this course.");
  if (await db.rubricAssessment.count({ where: { rubricId: r.id } })) throw new Error("That rubric was used to assess student work, so it cannot be deleted.");
  await db.$transaction([
    db.assignment.updateMany({ where: { rubricId: r.id }, data: { rubricId: null, rubricForGrading: false } }),
    db.rubricCriterion.deleteMany({ where: { rubricId: r.id } }),
    db.rubric.delete({ where: { id: r.id } }),
    db.changeLog.create({ data: { actorId: x.actorId, recordType: "rubric", sectionId: x.sectionId, oldValue: r.title, newValue: "(deleted)" } }),
  ]);
}

export async function latestAssessment(submissionId: number) {
  const a = await db.rubricAssessment.findFirst({ where: { submissionId }, orderBy: { id: "desc" } });
  return a && { ...a, scores: a.scores as Scores, comments: (a.comments ?? {}) as Record<number, string> };
}

// The grader picks a rating for each criterion. Every save adds a new assessment row (the newest wins).
// If the assignment uses the rubric for grading, the score is set first through saveGrade, so a changed score needs a reason and a refusal writes nothing.
export async function saveRubricAssessment(x: { sectionId: number; assignmentId: number; studentId: number; graderId: number; scores: Scores; comments: Record<number, string>; reason: string }) {
  const a = await db.assignment.findFirst({ where: { id: x.assignmentId, sectionId: x.sectionId }, include: { rubric: { include: { criteria: { orderBy: { position: "asc" } } } } } });
  if (!a) throw new Error("That assignment was not found in this course.");
  if (!a.rubric) throw new Error("That assignment has no rubric.");
  if (!(await db.enrollment.findFirst({ where: { sectionId: x.sectionId, userId: x.studentId, role: "STUDENT" } }))) throw new Error("That person is not a student in this course.");

  const criteria = toCriteria(a.rubric.criteria);
  const total = assessmentTotal(criteria, x.scores);
  if (a.rubricForGrading) await saveGrade({ sectionId: x.sectionId, assignmentId: a.id, studentId: x.studentId, graderId: x.graderId, score: gradeFromRubric(total, rubricPoints(criteria), a.points), reason: x.reason });

  const sub = await db.submission.upsert({ where: { assignmentId_userId: { assignmentId: a.id, userId: x.studentId } }, update: {}, create: { assignmentId: a.id, userId: x.studentId } });
  const words = Object.fromEntries(Object.entries(x.comments).filter(([, t]) => t.trim()).map(([k, t]) => [k, t.trim()]));
  await db.rubricAssessment.create({ data: { rubricId: a.rubric.id, submissionId: sub.id, scores: x.scores, comments: Object.keys(words).length ? words : undefined, graderId: x.graderId } });
  return { total };
}
