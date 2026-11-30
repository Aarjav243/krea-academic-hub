import { expect, test } from "vitest";
import { checkLength, MAX_BODY, MAX_TITLE } from "./text-limits";

test("a title or body over the cap is refused; ordinary text and empty values pass", () => {
  expect(() => checkLength("x".repeat(MAX_TITLE), "<p>hi</p>", null, undefined)).not.toThrow();
  expect(() => checkLength("x".repeat(MAX_TITLE + 1))).toThrow(/title/);
  expect(() => checkLength("ok", "x".repeat(MAX_BODY + 1))).toThrow(/too long/);
  expect(() => checkLength(null, "fine", "y".repeat(MAX_BODY + 1))).toThrow(/too long/);
});
