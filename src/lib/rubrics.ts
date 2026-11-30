// Pure rules for rubrics (tasks.md 3.7). Nothing here touches the database.
export type Rating = { points: number; description: string };
export type Criterion = { id: number; description: string; points: number; ratings: Rating[]; outcomeId?: number | null };

export function validateRubric(r: { title: string; criteria: Criterion[] }): string | null {
  if (!r.title.trim()) return "Give the rubric a title.";
  if (!r.criteria.length) return "Add at least one criterion.";
  for (const c of r.criteria) {
    if (!c.description.trim()) return "Every criterion needs a description.";
    if (!Number.isFinite(c.points) || c.points < 0) return `"${c.description}": points must be 0 or more.`;
    if (!c.ratings.length) return `"${c.description}": add at least one rating.`;
    if (c.ratings.some((x) => !Number.isFinite(x.points) || x.points < 0 || x.points > c.points)) return `"${c.description}": every rating must be between 0 and ${c.points} points.`;
  }
  return null;
}

export const rubricPoints = (criteria: Criterion[]) => criteria.reduce((sum, c) => sum + c.points, 0);

// The rating a score lands on: the one with exactly those points, or none (the grader typed a score between ratings).
export const ratingFor = (c: Criterion, points: number) => c.ratings.find((x) => x.points === points) ?? null;

// scores: criterion id -> points. A criterion left out counts as 0. Unknown criteria and out-of-range points are refused.
export function assessmentTotal(criteria: Criterion[], scores: Record<number, number>): number {
  let total = 0;
  for (const [key, points] of Object.entries(scores)) {
    const c = criteria.find((x) => x.id === Number(key));
    if (!c) throw new Error("That rubric has no such criterion.");
    if (!Number.isFinite(points) || points < 0 || points > c.points) throw new Error(`"${c.description}": choose 0 to ${c.points} points.`);
    total += points;
  }
  return Math.round(total * 100) / 100;
}

// "Use this rubric for assignment grading": the rubric total, scaled to the assignment's points.
export const gradeFromRubric = (total: number, rubricTotal: number, assignmentPoints: number) =>
  rubricTotal > 0 ? Math.round((total / rubricTotal) * assignmentPoints * 100) / 100 : 0;
