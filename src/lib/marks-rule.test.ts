import { expect, test } from "vitest";
import { parseRule } from "./marks-rule";

test("settings input becomes a rule, and bad numbers are refused", () => {
  expect(parseRule({ kind: "NONE" })).toEqual({ rule: { kind: "NONE" } });
  expect(parseRule({ kind: "ALL_OR_NOTHING", marks: 10, thresholdPct: 75 })).toEqual({ rule: { kind: "ALL_OR_NOTHING", marks: 10, thresholdPct: 75 } });
  expect(parseRule({ kind: "PER_CLASS", perClass: 0.5, cap: 10 })).toEqual({ rule: { kind: "PER_CLASS", perClass: 0.5, cap: 10 } });
  expect("error" in parseRule({ kind: "ALL_OR_NOTHING", marks: 10, thresholdPct: 120 })).toBe(true);
  expect("error" in parseRule({ kind: "PER_CLASS", perClass: -1, cap: 10 })).toBe(true);
  expect("error" in parseRule({ kind: "PER_CLASS", perClass: NaN, cap: 10 })).toBe(true);
  expect("error" in parseRule({ kind: "WHATEVER" })).toBe(true);
});
