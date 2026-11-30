import { cgpa, creditsEarned, tgpa, type Attempt } from "./grades";

// One course a student took in one term. letter is null while the course is still running.
export type Taken = {
  enrollmentId: number; courseId: number; code: string; title: string; credits: number; type: string;
  termId: number; termName: string; termStart: Date; letter: string | null; trajectory: string | null;
};
export type MarkRow = Omit<Taken, "termStart"> & { retakenBy: number | null }; // retakenBy: the enrollment of the new attempt
export type TermBlock = { termId: number; number: number; name: string; credits: number; tgpa: number | null; cgpa: number | null; rows: MarkRow[] };

const asAttempt = (a: Taken): Attempt => ({ courseId: a.courseId, credits: a.credits, letter: a.letter, termStart: a.termStart });

// The mark list (prd.md section 9): terms in date order, numbered from 1 for this student (ponytail: a skipped term is not counted),
// each with its TGPA, credits earned, and the CGPA up to that term. TGPA and CGPA use the grade rules in grades.ts.
export function markList(taken: Taken[]) {
  const sorted = [...taken].sort((a, b) => +a.termStart - +b.termStart || a.code.localeCompare(b.code));
  const termIds = [...new Set(sorted.map((a) => a.termId))];
  const terms: TermBlock[] = termIds.map((termId, i) => {
    const inTerm = sorted.filter((a) => a.termId === termId);
    const upTo = sorted.filter((a) => termIds.indexOf(a.termId) <= i).map(asAttempt);
    return {
      termId, number: i + 1, name: inTerm[0].termName,
      credits: creditsEarned(inTerm.map(asAttempt)), tgpa: tgpa(inTerm.map(asAttempt)), cgpa: cgpa(upTo),
      rows: inTerm.map(({ termStart, ...row }) => {
        const later = row.letter === "E" ? sorted.find((b) => b.courseId === row.courseId && b.letter !== null && b.termStart > termStart) : undefined;
        return { ...row, retakenBy: later?.enrollmentId ?? null };
      }),
    };
  });
  const all = sorted.map(asAttempt);
  return { terms, totalCredits: creditsEarned(all), cgpa: cgpa(all) };
}
