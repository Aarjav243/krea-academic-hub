import { expect, test } from "vitest";
import { classesOn, clashingIds, weekDays, type Entry } from "./timetable";

const D = (m: number, d: number) => new Date(Date.UTC(2026, m - 1, d));
const e = (id: number, dayOfWeek: number, startTime: string, endTime: string, term = { start: D(8, 3), end: D(10, 30) }): Entry =>
  ({ id, sectionId: id, code: `C${id}`, name: `Course ${id}`, dayOfWeek, startTime, endTime, room: "NAB-2A", teacher: "Prof", term });

test("a week is Monday to Friday around any date, even a Sunday", () => {
  expect(weekDays(D(8, 26)).map((d) => d.getUTCDate())).toEqual([24, 25, 26, 27, 28]); // Wed 26 Aug
  expect(weekDays(D(8, 30)).map((d) => d.getUTCDate())).toEqual([24, 25, 26, 27, 28]); // Sunday belongs to the week before
  expect(weekDays(D(8, 31))[0]).toEqual(D(8, 31)); // Monday starts a new week
});

test("classes on a date are the matching weekday, sorted by start, and only inside the section's term", () => {
  const list = [e(1, 3, "14:00", "15:30"), e(2, 3, "09:00", "10:30"), e(3, 4, "09:00", "10:30"), e(4, 3, "09:00", "10:30", { start: D(1, 5), end: D(3, 30) })];
  expect(classesOn(list, D(8, 26)).map((x) => x.id)).toEqual([2, 1]); // Wednesday; 4 is a past term
  expect(classesOn(list, D(8, 29))).toEqual([]); // Saturday
});

test("classes that overlap on the same day clash; back to back does not", () => {
  const list = [e(1, 1, "09:00", "10:30"), e(2, 1, "10:00", "11:00"), e(3, 1, "11:00", "12:00"), e(4, 2, "09:00", "10:30")];
  expect([...clashingIds(list)].sort()).toEqual([1, 2]); // 3 starts when 2 ends; 4 is another day
});
