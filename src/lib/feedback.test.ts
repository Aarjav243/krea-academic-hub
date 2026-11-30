import { expect, test } from "vitest";
import { MIN_RESPONSES, shuffle, summarize } from "./feedback";

const row = (n: number, comment: string | null = null) => ({ clarity: n, organisation: n, engagement: n, fairness: n, overall: n, comment });

test("results stay hidden until there are 3 responses", () => {
  expect(MIN_RESPONSES).toBe(3);
  expect(summarize([])).toBeNull();
  expect(summarize([row(5), row(5)])).toBeNull();
  expect(summarize([row(5), row(5), row(5)])?.count).toBe(3);
});

test("averages are per question, rounded to one place", () => {
  const s = summarize([row(5), row(4), row(4)])!;
  expect(s.averages.map((a) => a.average)).toEqual([4.3, 4.3, 4.3, 4.3, 4.3]);
  expect(s.averages[0]).toMatchObject({ key: "clarity", counts: [0, 0, 0, 2, 1] }); // how many gave 1..5
});

test("comments are shuffled, blanks dropped, and never in the order they were saved", () => {
  const rows = ["a", "b", "c", "d", "e", ""].map((c, i) => row(3, i === 5 ? "  " : c));
  const out = summarize(rows, () => 0)!.comments;
  expect([...out].sort()).toEqual(["a", "b", "c", "d", "e"]);
  expect(out).not.toEqual(["a", "b", "c", "d", "e"]); // a fixed rng still moves them
  expect(shuffle([1, 2, 3, 4], () => 0.99)).toHaveLength(4);
});
