import { expect, test } from "vitest";
import { changesOpen, creditError, registerError, retakeError, seatError, unmetPrereqs, type Attempt } from "./registration";

const D = (m: number, d: number) => new Date(Date.UTC(2026, m - 1, d));
const term = { startDate: D(10, 5) };
const win = { opensAt: D(8, 17), closesAt: D(9, 4) };

test("changes are open inside the admin window, and for 14 days after the term starts", () => {
  expect(changesOpen(D(8, 16), term, win).open).toBe(false); // before the window
  expect(changesOpen(D(8, 17), term, win).open).toBe(true); // first day
  expect(changesOpen(D(9, 4), term, win).open).toBe(true); // last day counts
  expect(changesOpen(D(9, 5), term, win).open).toBe(false); // closed until the term starts
  expect(changesOpen(D(10, 5), term, win).open).toBe(true); // day 0 of add/drop
  expect(changesOpen(D(10, 18), term, win).open).toBe(true); // day 13
  const late = changesOpen(D(10, 19), term, win); // day 14: admin only
  expect(late.open).toBe(false);
  expect(late.why).toContain("admin");
  expect(changesOpen(D(8, 20), term, null).open).toBe(false); // no window set
});

test("credits: 16 is normal, up to 20 needs an overload, and only 2 overload trimesters are allowed", () => {
  expect(creditError({ current: 12, add: 4, overloadsElsewhere: 0 })).toBeNull(); // exactly 16
  expect(creditError({ current: 16, add: 4, overloadsElsewhere: 1 })).toBeNull(); // 20, second overload
  expect(creditError({ current: 16, add: 4, overloadsElsewhere: 2 })).toContain("only 2");
  expect(creditError({ current: 20, add: 3, overloadsElsewhere: 0 })).toContain("20");
  expect(creditError({ current: 17, add: 3, overloadsElsewhere: 0 })).toBeNull(); // 20 is the top
  expect(creditError({ current: 17, add: 4, overloadsElsewhere: 0 })).toContain("20"); // 21
});

test("seats: a full section is refused", () => {
  expect(seatError(39, 40)).toBeNull();
  expect(seatError(40, 40)).toContain("full");
});

test("prerequisites must be passed (D or above); E or no grade does not count", () => {
  const prereqs = [{ id: 1, code: "DATA101" }, { id: 2, code: "ECON101" }];
  const history: Attempt[] = [{ courseId: 1, letter: "D" }, { courseId: 2, letter: "E" }];
  expect(unmetPrereqs(prereqs, history)).toEqual(["ECON101"]);
  expect(unmetPrereqs(prereqs, [...history, { courseId: 2, letter: null }])).toEqual(["ECON101"]); // taking it now is not passing it
  expect(unmetPrereqs([], [])).toEqual([]);
});

test("a course can be taken again only after an E", () => {
  expect(retakeError(7, [])).toBeNull();
  expect(retakeError(7, [{ courseId: 7, letter: "E" }])).toBeNull(); // retake
  expect(retakeError(7, [{ courseId: 7, letter: "B" }])).toContain("passed");
  expect(retakeError(7, [{ courseId: 7, letter: null }])).toContain("already");
  expect(retakeError(7, [{ courseId: 7, letter: "E" }, { courseId: 7, letter: "A" }])).toContain("passed"); // retaken and passed
  expect(retakeError(7, [{ courseId: 8, letter: "A" }])).toBeNull();
});

test("registerError gives the first problem, in a fixed order", () => {
  const ok = { today: D(8, 26), term, window: win, courseId: 7, credits: 4, current: 12, overloadsElsewhere: 0, attempts: [] as Attempt[], prereqs: [] as { id: number; code: string }[], seatsTaken: 10, seatLimit: 40 };
  expect(registerError(ok)).toBeNull();
  expect(registerError({ ...ok, today: D(9, 20) })).toContain("admin"); // window first
  expect(registerError({ ...ok, ignoreWindow: true, today: D(9, 20) })).toBeNull(); // the admin may override the window only
  expect(registerError({ ...ok, attempts: [{ courseId: 7, letter: "A" }] })).toContain("passed");
  expect(registerError({ ...ok, prereqs: [{ id: 1, code: "DATA101" }] })).toContain("DATA101");
  expect(registerError({ ...ok, seatsTaken: 40 })).toContain("full");
  expect(registerError({ ...ok, current: 18, credits: 4 })).toContain("20");
});
