import { expect, test } from "vitest";
import { announcementState, matchesSearch, plainText, validateAnnouncement } from "./announcements";

const now = new Date(Date.UTC(2026, 7, 26, 12));
const h = (n: number) => new Date(now.getTime() + n * 3_600_000);

test("an announcement is scheduled until its post time, live after, and closed once its available-until passes", () => {
  expect(announcementState({ postAt: h(1), availableUntil: null }, now)).toBe("scheduled");
  expect(announcementState({ postAt: h(-1), availableUntil: null }, now)).toBe("live");
  expect(announcementState({ postAt: h(-1), availableUntil: h(1) }, now)).toBe("live");
  expect(announcementState({ postAt: h(-2), availableUntil: h(-1) }, now)).toBe("closed");
  expect(announcementState({ postAt: now, availableUntil: null }, now)).toBe("live"); // posting at exactly now counts
});

test("a title is required and the available-until date must come after the post date", () => {
  expect(validateAnnouncement({ title: "  ", postAt: now, availableUntil: null })).toMatch(/title/i);
  expect(validateAnnouncement({ title: "Hi", postAt: now, availableUntil: h(-1) })).toMatch(/after/i);
  expect(validateAnnouncement({ title: "Hi", postAt: now, availableUntil: now })).toMatch(/after/i);
  expect(validateAnnouncement({ title: "Hi", postAt: now, availableUntil: h(1) })).toBeNull();
  expect(validateAnnouncement({ title: "Hi", postAt: now, availableUntil: null })).toBeNull();
});

test("search looks in the title, the text of the body (not its tags) and the author", () => {
  const a = { title: "Midterm room", bodyHtml: "<p>Bring a <strong>calculator</strong></p>", author: "Arjun Rao" };
  expect(plainText(a.bodyHtml)).toBe("Bring a calculator");
  expect(matchesSearch(a, "MIDTERM")).toBe(true);
  expect(matchesSearch(a, "calculator")).toBe(true);
  expect(matchesSearch(a, "arjun")).toBe(true);
  expect(matchesSearch(a, "strong")).toBe(false);
  expect(matchesSearch(a, "  ")).toBe(true);
});
