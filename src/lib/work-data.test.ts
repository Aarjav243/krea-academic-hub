import { expect, test } from "vitest";
import { gradePct, todoOf, type WorkItem } from "./work-data";

const item = (o: Partial<WorkItem>): WorkItem => ({ id: 1, sectionId: 1, code: "X", title: "T", points: 10, dueAt: null, state: "due", late: false, score: null, ...o });

test("to do keeps due and missing work, soonest first, undated last", () => {
  const d = (day: number) => new Date(Date.UTC(2026, 7, day));
  const r = todoOf([item({ id: 1, state: "graded" }), item({ id: 2, dueAt: d(30) }), item({ id: 3, state: "missing", dueAt: d(20) }), item({ id: 4 }), item({ id: 5, state: "submitted" })]);
  expect(r.map((i) => i.id)).toEqual([3, 2, 4]);
});

test("grade percent counts only graded work", () => {
  expect(gradePct([item({ state: "graded", score: 8 }), item({ state: "graded", score: 6, points: 10 }), item({ state: "due" }), item({ state: "submitted" })])).toBe(70);
  expect(gradePct([item({ state: "submitted" })])).toBeNull();
});
