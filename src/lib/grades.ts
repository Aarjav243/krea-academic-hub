// Grade rules G8.1 to G8.7 (prd.md section 8). VERIFY AGAINST OFFICIAL HANDBOOK: the table below is the one place to fix.

export const GRADE_POINTS: Record<string, number> = {
  "A+": 10, A: 9.6, "A-": 9.2, "B+": 8.8, B: 8.4, "B-": 8.0, "C+": 7.6, C: 7.2, "C-": 6.8, D: 6.4, E: 0,
};

export function gradePoints(letter: string): number {
  const p = GRADE_POINTS[letter];
  if (p === undefined) throw new Error(`Unknown grade: ${letter}`);
  return p;
}

export const isPass = (letter: string) => gradePoints(letter) > 0; // E is the only fail

// One course taken in one term. letter is null until the final grade is submitted.
export type Attempt = { courseId: number; credits: number; letter: string | null; termStart: Date };

// G8.4: sum(points x credits) / sum(credits) over graded courses, 2 decimals. E counts as 0 points.
// Whole-number maths (points x 10) so rounding half up is exact.
export function tgpa(attempts: Attempt[]): number | null {
  const graded = attempts.filter((a) => a.letter !== null);
  const credits = graded.reduce((n, a) => n + a.credits, 0);
  if (credits === 0) return null;
  const sum10 = graded.reduce((n, a) => n + Math.round(gradePoints(a.letter!) * 10) * a.credits, 0);
  return Math.floor((20 * sum10 + credits) / (2 * credits)) / 100;
}

// G8.5: an E that was later retaken (and graded) is left out; the latest attempt counts. An E not yet retaken counts as 0.
export function cgpa(attempts: Attempt[]): number | null {
  const retaken = (a: Attempt) => a.letter === "E" && attempts.some((b) => b.courseId === a.courseId && b.letter !== null && b.termStart > a.termStart);
  return tgpa(attempts.filter((a) => !retaken(a)));
}

// G8.7
export const creditsEarned = (attempts: Attempt[]) => attempts.reduce((n, a) => (a.letter !== null && isPass(a.letter) ? n + a.credits : n), 0);

// The Trajectory words a professor picks for each student in a course (intent.md section 9). Separate from the letter grade.
export const TRAJECTORIES = ["OUTSTANDING", "EXCELLENT", "PROFICIENT", "DEVELOPING", "NEEDS_IMPROVEMENT"] as const;
export type TrajectoryName = (typeof TRAJECTORIES)[number];
export const trajectoryLabel = (t: string) => t.charAt(0) + t.slice(1).toLowerCase().replace("_", " ");
