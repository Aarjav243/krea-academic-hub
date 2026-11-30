import { expect, test } from "vitest";
import { datesFor, studentStatus, submitBlock, type Dates } from "./assignment";

const D = (day: number, h = 0) => new Date(Date.UTC(2026, 7, day, h));
const base: Dates = { dueAt: D(20), availableFrom: D(1), availableUntil: null };

test("a student's own override replaces the assignment dates; other students keep the base", () => {
  const overrides = [{ userId: 7, groupId: null, dueAt: D(25), availableFrom: null, availableUntil: null }];
  expect(datesFor(base, overrides, 7, []).dueAt).toEqual(D(25));
  expect(datesFor(base, overrides, 8, []).dueAt).toEqual(D(20));
});

test("a group override applies to its members; the student's own override beats it", () => {
  const overrides = [
    { userId: null, groupId: 3, dueAt: D(22), availableFrom: null, availableUntil: null },
    { userId: 7, groupId: null, dueAt: D(28), availableFrom: null, availableUntil: null },
  ];
  expect(datesFor(base, overrides, 9, [3]).dueAt).toEqual(D(22));
  expect(datesFor(base, overrides, 7, [3]).dueAt).toEqual(D(28));
});

test("status: due, missing, submitted, late, graded, excused", () => {
  const now = D(21);
  const s = (o: Partial<Parameters<typeof studentStatus>[0]>) => studentStatus({ dates: base, now, submittedAt: null, graded: false, excused: false, ...o });
  expect(s({ now: D(10) })).toEqual({ state: "due", late: false });
  expect(s({})).toEqual({ state: "missing", late: false });
  expect(s({ submittedAt: D(19) })).toEqual({ state: "submitted", late: false });
  expect(s({ submittedAt: D(21) })).toEqual({ state: "submitted", late: true });
  expect(s({ submittedAt: D(21), graded: true })).toEqual({ state: "graded", late: true });
  expect(s({ excused: true })).toEqual({ state: "excused", late: false });
  expect(s({ now: D(1, -5) })).toEqual({ state: "locked", late: false });
  expect(studentStatus({ dates: { ...base, dueAt: null }, now, submittedAt: null, graded: false, excused: false }).state).toBe("due"); // no due date: never missing
});

test("submitting is blocked before opening, after closing, and when the attempts are used", () => {
  const ok = { dates: base, now: D(10), attemptsUsed: 0, allowedAttempts: 2 };
  expect(submitBlock(ok)).toBeNull();
  expect(submitBlock({ ...ok, now: D(21) })).toBeNull(); // late is allowed
  expect(submitBlock({ ...ok, now: D(1, -1) })).toMatch(/not open/);
  expect(submitBlock({ ...ok, dates: { ...base, availableUntil: D(15) } })).toBeNull();
  expect(submitBlock({ ...ok, dates: { ...base, availableUntil: D(9) } })).toMatch(/closed/);
  expect(submitBlock({ ...ok, attemptsUsed: 2 })).toMatch(/attempts/);
  expect(submitBlock({ ...ok, attemptsUsed: 50, allowedAttempts: null })).toBeNull(); // unlimited
});
