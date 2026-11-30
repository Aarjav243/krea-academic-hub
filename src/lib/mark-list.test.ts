import { expect, test } from "vitest";
import { markList, type Taken } from "./mark-list";

const d = (m: number) => new Date(Date.UTC(2025, m, 1));
const t = (enrollmentId: number, courseId: number, termId: number, letter: string | null, credits = 4): Taken => ({
  enrollmentId, courseId, code: `C${courseId}`, title: `Course ${courseId}`, credits, type: "Elective", termId, termName: `Term ${termId}`, termStart: d(termId), letter, trajectory: letter ? "PROFICIENT" : null,
});

test("terms are numbered in order, TGPA/CGPA follow the grade rules, and an E that was retaken links to the new attempt", () => {
  const out = markList([t(3, 2, 3, "B"), t(1, 1, 1, "A"), t(2, 2, 2, "E"), t(4, 3, 3, null)]);
  expect(out.terms.map((x) => x.number)).toEqual([1, 2, 3]);
  expect(out.terms.map((x) => x.tgpa)).toEqual([9.6, 0, 8.4]); // the running course (no grade yet) is left out
  expect(out.terms.map((x) => x.credits)).toEqual([4, 0, 4]); // credits earned: the E earns none
  expect(out.terms[1].rows[0].retakenBy).toBe(3);
  expect(out.terms[0].rows[0].retakenBy).toBeNull();
  expect(out.terms.map((x) => x.cgpa)).toEqual([9.6, 4.8, 9]); // after the retake the E drops out: (9.6 + 8.4) / 2
  expect(out.totalCredits).toBe(8);
  expect(out.cgpa).toBe(9);
});

test("no attempts gives no terms and no CGPA", () => {
  expect(markList([])).toEqual({ terms: [], totalCredits: 0, cgpa: null });
});
