import { expect, test } from "vitest";
import { classState, validateLive } from "./live";

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 7, 26, h, m));

test("a live class needs a title, a start time and 15 to 240 minutes", () => {
  expect(validateLive({ title: "Doubt session", startsAt: at(10), minutes: 60 })).toBeNull();
  expect(validateLive({ title: "  ", startsAt: at(10), minutes: 60 })).toBe("Give the class a title.");
  expect(validateLive({ title: "x".repeat(121), startsAt: at(10), minutes: 60 })).toBe("A title can be 120 letters at most.");
  expect(validateLive({ title: "A", startsAt: null, minutes: 60 })).toBe("Pick a start date and time.");
  expect(validateLive({ title: "A", startsAt: at(10), minutes: 10 })).toBe("A class lasts 15 to 240 minutes.");
  expect(validateLive({ title: "A", startsAt: at(10), minutes: 241 })).toBe("A class lasts 15 to 240 minutes.");
  expect(validateLive({ title: "A", startsAt: at(10), minutes: 45.5 })).toBe("A class lasts 15 to 240 minutes.");
});

test("a class is upcoming, live or over", () => {
  expect(classState(at(10), 60, at(9, 59))).toBe("upcoming");
  expect(classState(at(10), 60, at(10))).toBe("live");
  expect(classState(at(10), 60, at(10, 59))).toBe("live");
  expect(classState(at(10), 60, at(11))).toBe("over");
});
