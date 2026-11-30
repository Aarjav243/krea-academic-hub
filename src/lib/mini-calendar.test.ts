import { expect, test } from "vitest";
import { monthGrid } from "./mini-calendar";

test("August 2026 starts on a Saturday and has 31 days in 6 rows", () => {
  const { label, weeks } = monthGrid(new Date(Date.UTC(2026, 7, 26)));
  expect(label).toBe("August 2026");
  expect(weeks[0]).toEqual([null, null, null, null, null, null, 1]);
  expect(weeks).toHaveLength(6);
  expect(weeks.flat().filter((d) => d != null)).toHaveLength(31);
  expect(weeks.every((w) => w.length === 7)).toBe(true);
});

test("February 2026 fits exactly in 4 rows", () => {
  const { weeks } = monthGrid(new Date(Date.UTC(2026, 1, 10)));
  expect(weeks).toHaveLength(4);
  expect(weeks[3][6]).toBe(28);
});
