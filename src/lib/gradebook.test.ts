import { expect, test } from "vitest";
import { cellTag, classSummary, courseTotal, droppedIndexes, parseCsv, readGradeCsv, toCsv } from "./gradebook";

const item = (points: number, score: number | null, groupId = 1, excused = false) => ({ points, score, groupId, excused });

test("the total adds points; a missing score counts as 0 unless 'only graded' is on; excused is skipped", () => {
  const items = [item(10, 8), item(10, null), item(20, 10, 1, true)];
  expect(courseTotal(items, [], false, false)).toEqual({ pct: 40, earned: 8, possible: 20 });
  expect(courseTotal(items, [], false, true)).toEqual({ pct: 80, earned: 8, possible: 10 });
  expect(courseTotal([item(10, null)], [], false, true).pct).toBeNull();
  expect(courseTotal([], [], false, false).pct).toBeNull();
});

test("weighted groups: each group is a percent, then the weights are applied; empty groups drop out and the rest scale up", () => {
  const groups = [{ id: 1, weight: 40 }, { id: 2, weight: 60 }, { id: 3, weight: 50 }];
  const items = [item(10, 5, 1), item(10, 10, 2)];
  expect(courseTotal(items, groups, true, false).pct).toBe(80); // (0.5*40 + 1*60) / 100
  expect(courseTotal(items, groups, false, false).pct).toBe(75); // same items, weights off
  expect(courseTotal([item(10, 5, 1)], groups, true, false).pct).toBe(50); // only group 1 has work
});

test("the box plot numbers appear only when five or more scores are in", () => {
  expect(classSummary([1, 2, 3, 4])).toBeNull();
  expect(classSummary([9, 1, 5, 3, 7])).toEqual({ min: 1, q1: 2, median: 5, q3: 8, max: 9 }); // quartiles: the median of each half
  expect(classSummary([1, 2, 3, 4, 5, 6])).toMatchObject({ q1: 2, median: 3.5, q3: 5 });
  expect(classSummary([1, 2, 3, 4, 9.170216345810331])?.max).toBe(9.17); // seed scores have extra decimals
});

test("CSV keeps commas, quotes and new lines inside a cell", () => {
  const rows = [["Name", "Note"], ["A, B", 'He said "hi"'], ["C", "x\ny"]];
  expect(parseCsv(toCsv(rows))).toEqual(rows);
});

const assignments = [{ id: 7, title: "Quiz 1", points: 10 }, { id: 8, title: "Essay", points: 20 }];
const students = [{ id: 1, rollNo: "R1" }, { id: 2, rollNo: "R2" }];

test("a grade file gives the changes; blank cells are skipped", () => {
  const text = toCsv([["Student", "Roll no", "Quiz 1 [7]", "Essay [8]"], ["Ann", "R1", "9", ""], ["Bob", "R2", "", "15.5"]]);
  expect(readGradeCsv(text, assignments, students)).toEqual({ changes: [{ studentId: 1, assignmentId: 7, score: 9 }, { studentId: 2, assignmentId: 8, score: 15.5 }], errors: [] });
});

test("a grade file with any bad row gives errors and no changes at all", () => {
  const head = ["Student", "Roll no", "Quiz 1 [7]"];
  const bad = (row: string[]) => readGradeCsv(toCsv([head, row]), assignments, students);
  expect(bad(["Ann", "R1", "abc"])).toMatchObject({ changes: [], errors: [expect.stringContaining("abc")] });
  expect(bad(["Ann", "R1", "-2"]).changes).toEqual([]);
  expect(bad(["Zed", "R9", "5"])).toMatchObject({ changes: [], errors: [expect.stringContaining("R9")] });
  expect(readGradeCsv(toCsv([["Student", "Roll no", "Nothing [99]"], ["Ann", "R1", "5"]]), assignments, students).errors[0]).toContain("99");
  expect(readGradeCsv("", assignments, students).errors.length).toBe(1);
});

test("cellTag: excused, missing, then resubmitted (new hand-in after a grade), late, ungraded", () => {
  const c = (o: Partial<Parameters<typeof cellTag>[0]> = {}) => cellTag({ state: "submitted", late: false, hadGrade: false, ...o });
  expect(c()).toBe("ungraded");
  expect(c({ late: true })).toBe("late");
  expect(c({ hadGrade: true })).toBe("resubmitted");
  expect(c({ hadGrade: true, late: true })).toBe("resubmitted"); // the teacher's next step is a regrade
  expect(c({ state: "excused", hadGrade: true })).toBe("excused");
  expect(c({ state: "missing" })).toBe("missing");
  expect(c({ state: "graded", hadGrade: true })).toBeNull(); // graded and not handed in again: no tag
  expect(c({ state: "graded", late: true })).toBe("late");
  expect(c({ state: "due" })).toBeNull();
});

test("drop lowest: a group can ignore its lowest scores; off by default; at least one score stays; excused and ungraded work is not dropped", () => {
  const items = [item(10, 2, 1), item(10, 8, 1), item(10, 6, 1), item(10, 5, 2)];
  expect(courseTotal(items, [{ id: 1, weight: 0 }], false, false).pct).toBe(52.5); // off: 21 of 40
  const on = [{ id: 1, weight: 0, dropLowest: 1 }];
  expect(courseTotal(items, on, false, false).pct).toBe(63.33); // the 2 goes: 19 of 30
  expect([...droppedIndexes(items, on, false)]).toEqual([0]);
  expect([...droppedIndexes([item(10, 2, 1), item(10, 8, 1)], [{ id: 1, weight: 0, dropLowest: 5 }], false)]).toEqual([0]); // one always stays
  expect([...droppedIndexes([item(10, null, 1), item(10, 4, 1), item(10, 9, 1)], on, true)]).toEqual([1]); // 'only graded': the empty one is not counted, so not dropped
  expect(courseTotal([item(10, 2, 1), item(10, 8, 1)], [{ id: 1, weight: 100, dropLowest: 1 }], true, false).pct).toBe(80); // works with weights too
});
