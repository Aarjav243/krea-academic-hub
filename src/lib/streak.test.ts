import { describe, expect, it } from "vitest";
import { streakDays } from "./streak";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("streakDays", () => {
  it("counts from the term start when nothing was missed", () => {
    expect(streakDays([], d("2026-07-06"), new Date("2026-08-26T10:00:00Z"))).toBe(51);
  });
  it("counts from the day after the last missed due date", () => {
    expect(streakDays([new Date("2026-07-18T23:59:00Z"), new Date("2026-08-20T23:59:00Z")], d("2026-07-06"), new Date("2026-08-26T10:00:00Z"))).toBe(6);
  });
  it("is 0 when something was missed today", () => {
    expect(streakDays([new Date("2026-08-26T08:00:00Z")], d("2026-07-06"), new Date("2026-08-26T10:00:00Z"))).toBe(0);
  });
});
