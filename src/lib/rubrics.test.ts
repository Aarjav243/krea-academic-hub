import { expect, test } from "vitest";
import { assessmentTotal, gradeFromRubric, ratingFor, rubricPoints, validateRubric, type Criterion } from "./rubrics";

const crit = (id: number, points: number, ratings: [number, string][] = [[points, "Full"], [0, "None"]]): Criterion => ({ id, description: `C${id}`, points, ratings: ratings.map(([p, d]) => ({ points: p, description: d })) });
const rubric = [crit(1, 4), crit(2, 6, [[6, "Great"], [3, "Some"], [0, "None"]])];

test("a rubric needs a title, a criterion with a description, and ratings that fit inside the criterion points", () => {
  const ok = { title: "Essay", criteria: rubric };
  expect(validateRubric(ok)).toBeNull();
  expect(validateRubric({ ...ok, title: " " })).toMatch(/title/);
  expect(validateRubric({ ...ok, criteria: [] })).toMatch(/criterion/);
  expect(validateRubric({ ...ok, criteria: [{ ...crit(1, 4), description: " " }] })).toMatch(/description/);
  expect(validateRubric({ ...ok, criteria: [crit(1, -1)] })).toMatch(/points/);
  expect(validateRubric({ ...ok, criteria: [crit(1, 4, [[5, "Too many"], [0, "None"]])] })).toMatch(/rating/);
  expect(validateRubric({ ...ok, criteria: [{ ...crit(1, 4), ratings: [] }] })).toMatch(/rating/);
});

test("rubric points are the sum of the criteria", () => {
  expect(rubricPoints(rubric)).toBe(10);
});

test("a score picks the rating with exactly those points; anything else picks none", () => {
  expect(ratingFor(rubric[1], 3)?.description).toBe("Some");
  expect(ratingFor(rubric[1], 4)).toBeNull();
});

test("the assessment total adds the chosen points and refuses unknown criteria and out-of-range points", () => {
  expect(assessmentTotal(rubric, { 1: 4, 2: 3 })).toBe(7);
  expect(assessmentTotal(rubric, { 1: 2.5 })).toBe(2.5); // a criterion left out counts as 0
  expect(() => assessmentTotal(rubric, { 9: 1 })).toThrow(/criterion/);
  expect(() => assessmentTotal(rubric, { 1: 5 })).toThrow(/0 to 4/);
  expect(() => assessmentTotal(rubric, { 1: -1 })).toThrow(/0 to 4/);
});

test("the grade from a rubric is scaled to the assignment's points and rounded to 2 places", () => {
  expect(gradeFromRubric(7, 10, 10)).toBe(7);
  expect(gradeFromRubric(7, 10, 20)).toBe(14);
  expect(gradeFromRubric(1, 3, 10)).toBe(3.33);
  expect(gradeFromRubric(0, 0, 10)).toBe(0); // an empty rubric cannot divide by zero
});
