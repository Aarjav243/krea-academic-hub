import { expect, test } from "vitest";
import { canEditPage, homeTarget, pageSlug, pageVisible } from "./pages";

const now = new Date(Date.UTC(2026, 7, 26, 12));

test("a slug is made from the title, never clashes with a taken one or with the reserved words", () => {
  expect(pageSlug("Week 1: Reading list!", [])).toBe("week-1-reading-list");
  expect(pageSlug("Week 1: Reading list!", ["week-1-reading-list"])).toBe("week-1-reading-list-2");
  expect(pageSlug("New", [])).toBe("new-2");
  expect(pageSlug("Front page", [])).toBe("front-page"); // the reserved word is front_page, with an underscore
  expect(pageSlug("???", [])).toBe("page");
});

test("a student sees a page only when it is published and its publish-at date has come", () => {
  expect(pageVisible({ published: true, publishAt: null }, now)).toBe(true);
  expect(pageVisible({ published: false, publishAt: null }, now)).toBe(false);
  expect(pageVisible({ published: true, publishAt: new Date(now.getTime() + 1) }, now)).toBe(false);
  expect(pageVisible({ published: true, publishAt: new Date(now.getTime() - 1) }, now)).toBe(true);
});

test("who may edit: teachers-only pages by staff, students pages by any member, anyone by any member", () => {
  expect(canEditPage("teachers", true)).toBe(true);
  expect(canEditPage("teachers", false)).toBe(false);
  expect(canEditPage("students", false)).toBe(true);
  expect(canEditPage("anyone", false)).toBe(true);
  expect(canEditPage("nonsense", false)).toBe(false);
});

test("the home page falls back to the activity stream when its target is missing", () => {
  expect(homeTarget("modules", false)).toBe("modules");
  expect(homeTarget("front", true)).toBe("front");
  expect(homeTarget("front", false)).toBe("activity");
  expect(homeTarget("junk", true)).toBe("activity");
});
