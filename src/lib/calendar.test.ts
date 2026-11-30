import { expect, test } from "vitest";
import { dayKey, layoutDay, shiftAnchor, toIcs, validateEvent, viewRange, type CalItem } from "./calendar";

const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(Date.UTC(y, m - 1, day, h, min));

test("month view shows whole weeks, Sunday first (Aug 2026 starts on a Saturday and ends on a Monday)", () => {
  const r = viewRange("month", d(2026, 8, 26));
  expect(r.start).toEqual(d(2026, 7, 26));
  expect(r.end).toEqual(d(2026, 9, 6));
});

test("week view runs Sunday to Saturday; agenda shows 30 days from the chosen day", () => {
  expect(viewRange("week", d(2026, 8, 26))).toEqual({ start: d(2026, 8, 23), end: d(2026, 8, 30) });
  expect(viewRange("agenda", d(2026, 8, 26))).toEqual({ start: d(2026, 8, 26), end: d(2026, 9, 25) });
});

test("next and previous: a month keeps the day when it can, and never skips a month", () => {
  expect(shiftAnchor("month", d(2026, 8, 26), 1)).toEqual(d(2026, 9, 26));
  expect(shiftAnchor("month", d(2026, 1, 31), 1)).toEqual(d(2026, 2, 28));
  expect(shiftAnchor("month", d(2026, 3, 31), -1)).toEqual(d(2026, 2, 28));
  expect(shiftAnchor("week", d(2026, 8, 26), -1)).toEqual(d(2026, 8, 19));
  expect(shiftAnchor("agenda", d(2026, 8, 26), 1)).toEqual(d(2026, 9, 25));
});

test("an event needs a title and must not end before it starts", () => {
  expect(validateEvent({ title: "  ", startsAt: d(2026, 8, 26, 9), endsAt: null })).toMatch(/title/i);
  expect(validateEvent({ title: "Review", startsAt: d(2026, 8, 26, 9), endsAt: d(2026, 8, 26, 8) })).toMatch(/after/i);
  expect(validateEvent({ title: "Review", startsAt: d(2026, 8, 26, 9), endsAt: d(2026, 8, 26, 9) })).toMatch(/after/i);
  expect(validateEvent({ title: "Review", startsAt: d(2026, 8, 26, 9), endsAt: null })).toBeNull();
  expect(validateEvent({ title: "Review", startsAt: d(2026, 8, 26, 9), endsAt: d(2026, 8, 26, 10) })).toBeNull();
});

test("hourly grid: an item gets its minutes from the day start, a 30-minute minimum, and overlapping items share the width", () => {
  const mk = (key: string, start: Date, end: Date | null, kind: CalItem["kind"] = "class"): CalItem => ({ key, kind, sectionId: 1, title: key, startsAt: start, endsAt: end });
  const placed = layoutDay([
    mk("a", d(2026, 8, 26, 9), d(2026, 8, 26, 10, 30)),
    mk("b", d(2026, 8, 26, 10), d(2026, 8, 26, 11)), // overlaps a
    mk("c", d(2026, 8, 26, 12), null), // no end: 30 minutes
    mk("due", d(2026, 8, 26, 12, 15), null, "assignment"), // overlaps c
    mk("d", d(2026, 8, 26, 10, 30), d(2026, 8, 26, 11, 30)), // starts when a ends: reuses a's column
  ]);
  const by = Object.fromEntries(placed.map((p) => [p.item.key, p]));
  expect(by.a).toMatchObject({ top: 540, height: 90, col: 0, cols: 2 });
  expect(by.b).toMatchObject({ top: 600, height: 60, col: 1, cols: 2 });
  expect(by.d).toMatchObject({ col: 0, cols: 2 });
  expect(by.c).toMatchObject({ top: 720, height: 30, col: 0, cols: 2 });
  expect(by.due).toMatchObject({ col: 1, cols: 2 });
});

test("dayKey is the UTC day", () => {
  expect(dayKey(d(2026, 8, 26, 23, 59))).toBe("2026-08-26");
});

test("the calendar feed is a valid .ics: one VEVENT per dated item, commas and line breaks escaped, undated items left out", () => {
  const items: CalItem[] = [
    { key: "class-1", kind: "class", sectionId: 1, title: "DATA202, section A", startsAt: d(2026, 8, 26, 9), endsAt: d(2026, 8, 26, 10, 30), location: "NAB-2A", link: "/courses/1" },
    { key: "assignment-2", kind: "assignment", sectionId: 1, title: "Assignment 3\nbring laptop", startsAt: d(2026, 8, 29, 17), endsAt: null, link: "/courses/1/assignments/2" },
    { key: "assignment-3", kind: "assignment", sectionId: 1, title: "No date", startsAt: null, endsAt: null, link: "/courses/1/assignments/3" },
  ];
  const ics = toIcs(items, d(2026, 8, 26, 12));
  expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(ics).toContain("DTSTART:20260826T090000Z");
  expect(ics).toContain("DTEND:20260826T103000Z");
  expect(ics).toContain("SUMMARY:DATA202\\, section A");
  expect(ics).toContain("SUMMARY:Assignment 3\\nbring laptop");
  expect(ics).not.toContain("No date");
});
