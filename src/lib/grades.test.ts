import { expect, test } from "vitest";
import { cgpa, creditsEarned, GRADE_POINTS, gradePoints, isPass, tgpa } from "./grades";

const d = (y: number, m: number) => new Date(Date.UTC(y, m - 1, 1));
const at = (courseId: number, credits: number, letter: string | null, termStart = d(2025, 1)) => ({ courseId, credits, letter, termStart });

// G8.1
test("grade point table", () => {
  expect(GRADE_POINTS).toEqual({ "A+": 10, A: 9.6, "A-": 9.2, "B+": 8.8, B: 8.4, "B-": 8.0, "C+": 7.6, C: 7.2, "C-": 6.8, D: 6.4, E: 0 });
  expect(gradePoints("B+")).toBe(8.8);
  expect(() => gradePoints("Z")).toThrow();
});

test("E is the only fail", () => {
  expect(isPass("D")).toBe(true);
  expect(isPass("E")).toBe(false);
});

// G8.4: a 12-credit core term, four 3-credit courses (the pattern in the recording)
test("TGPA is credit weighted, 2 decimals", () => {
  expect(tgpa([at(1, 3, "A"), at(2, 3, "A-"), at(3, 3, "B+"), at(4, 3, "A+")])).toBe(9.4);
  expect(tgpa([at(1, 4, "A"), at(2, 3, "C")])).toBe(8.57); // 60 / 7
});

test("TGPA includes E, skips ungraded, and is null with nothing graded", () => {
  expect(tgpa([at(1, 4, "A+"), at(2, 4, "E")])).toBe(5);
  expect(tgpa([at(1, 4, "A+"), at(2, 4, null)])).toBe(10);
  expect(tgpa([at(1, 4, null)])).toBeNull();
  expect(tgpa([])).toBeNull();
});

test("TGPA rounds half up without float error", () => {
  expect(tgpa([at(1, 1, "A"), at(2, 2, "B-")])).toBe(8.53); // 25.6/3 = 8.5333
  expect(tgpa([at(1, 5, "C-"), at(2, 3, "B-")])).toBe(7.25);
  expect(tgpa([at(1, 8, "D"), at(2, 1, "A")])).toBe(6.76); // (51.2+9.6)/9 = 6.7555.. -> 6.76
});

// G8.5
test("CGPA covers all terms", () => {
  expect(cgpa([at(1, 4, "A+", d(2024, 1)), at(2, 4, "C", d(2025, 1))])).toBe(8.6);
});

test("an E that was retaken and graded is left out; the new grade counts", () => {
  const failed = at(1, 4, "E", d(2024, 1));
  const retake = at(1, 4, "B", d(2025, 1));
  expect(cgpa([failed, retake, at(2, 4, "A+", d(2024, 1))])).toBe(9.2); // (8.4 + 10) / 2
});

test("an E with no retake still counts as 0; an ungraded retake does not remove it yet", () => {
  expect(cgpa([at(1, 4, "E", d(2024, 1)), at(2, 4, "A+", d(2024, 1))])).toBe(5);
  expect(cgpa([at(1, 4, "E", d(2024, 1)), at(1, 4, null, d(2025, 1)), at(2, 4, "A+", d(2024, 1))])).toBe(5);
});

test("retaking twice: only the latest attempt counts", () => {
  const list = [at(1, 4, "E", d(2024, 1)), at(1, 4, "E", d(2025, 1)), at(1, 4, "C", d(2026, 1))];
  expect(cgpa(list)).toBe(7.2);
});

test("the term TGPA still includes the failed attempt", () => {
  expect(tgpa([at(1, 4, "E"), at(2, 4, "A+")])).toBe(5);
});

// G8.7
test("credits earned are the credits of passed courses", () => {
  expect(creditsEarned([at(1, 4, "D"), at(2, 4, "E"), at(3, 3, "A"), at(4, 4, null)])).toBe(7);
});
