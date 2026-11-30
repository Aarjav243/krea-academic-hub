import { expect, test } from "vitest";
import { clearFails, recordFail, tooManyFails } from "./login-limit";

const MIN = 60_000;

test("5 wrong tries lock an email for 10 minutes, then it opens again", () => {
  const t0 = 1_000_000;
  for (let i = 0; i < 4; i++) recordFail("a@t.test", t0 + i);
  expect(tooManyFails("a@t.test", t0 + 10)).toBe(false);
  recordFail("a@t.test", t0 + 5);
  expect(tooManyFails("a@t.test", t0 + 10)).toBe(true);
  expect(tooManyFails("a@t.test", t0 + 9 * MIN)).toBe(true);
  expect(tooManyFails("a@t.test", t0 + 10 * MIN + 10)).toBe(false);
});

test("one email's tries do not lock another, and a good login clears the count", () => {
  for (let i = 0; i < 5; i++) recordFail("b@t.test", 1);
  expect(tooManyFails("b@t.test", 2)).toBe(true);
  expect(tooManyFails("c@t.test", 2)).toBe(false);
  clearFails("b@t.test");
  expect(tooManyFails("b@t.test", 2)).toBe(false);
});
