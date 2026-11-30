import { expect, test } from "vitest";
import { summaryRows, todayIndex } from "./syllabus";

const d = (day: number) => new Date(Date.UTC(2026, 7, day, 9));
const item = (id: number, title: string, dueAt: Date | null, groupId: number | null = null) => ({ id, title, dueAt, points: 10, groupId });
const groups = [{ id: 1, name: "Homework" }];

test("the course summary lists work by due date, undated work last, ties by title", () => {
  const rows = summaryRows([item(1, "Zed", d(20)), item(2, "Undated", null), item(3, "Alpha", d(20)), item(4, "First", d(5), 1)], groups);
  expect(rows.map((r) => r.title)).toEqual(["First", "Alpha", "Zed", "Undated"]);
  expect(rows[0].group).toBe("Homework");
  expect(rows[1].group).toBeNull();
});

test("Jump to Today finds the first dated row due today or later, whatever the time of day, else the last dated row", () => {
  const rows = summaryRows([item(1, "A", d(5)), item(2, "B", d(26)), item(3, "C", d(30)), item(4, "No date", null)], []);
  const noon = new Date(Date.UTC(2026, 7, 26, 15)); // B is due at 09:00 the same day: still "today"
  expect(todayIndex(rows, noon)).toBe(1);
  expect(todayIndex(rows, new Date(Date.UTC(2026, 7, 31)))).toBe(2); // everything dated is past: the last dated row, the nearest to today
  expect(todayIndex([], noon)).toBe(-1);
  expect(todayIndex(summaryRows([item(1, "No date", null)], []), noon)).toBe(-1); // nothing dated at all
});
