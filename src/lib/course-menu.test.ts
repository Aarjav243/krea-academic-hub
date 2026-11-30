import { expect, test } from "vitest";
import { courseMenu } from "./course-menu";

test("students do not see hidden items, teachers see them marked", () => {
  const student = courseMenu("outcomes,chat", "", false).map((m) => m.key);
  expect(student).not.toContain("outcomes");
  expect(student).not.toContain("chat");
  const teacher = courseMenu("outcomes,chat", "", true);
  expect(teacher.find((m) => m.key === "outcomes")?.hidden).toBe(true);
  expect(teacher.find((m) => m.key === "grades")?.hidden).toBe(false);
});

test("Home cannot be hidden, and a saved order comes first", () => {
  expect(courseMenu("home", "", false)[0].key).toBe("home");
  expect(courseMenu("", "people,grades", false).slice(0, 3).map((m) => m.key)).toEqual(["people", "grades", "home"]);
});
