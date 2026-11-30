import { expect, test } from "vitest";
import { courseName } from "./course-name";

test("cross-listed course with two tags", () => {
  const c = { code: "DATA206", crossCode: "COMP213", title: "Data Management", credits: 4 };
  expect(courseName(c, "B", ["R", "E"])).toBe("DATA206|COMP213(B) - Data Management (4-Credits) (R|E)");
});

test("plain course, and a core course with no tags", () => {
  expect(courseName({ code: "DATA202", crossCode: null, title: "Applied Machine Learning", credits: 4 }, "A", ["R"])).toBe("DATA202(A) - Applied Machine Learning (4-Credits) (R)");
  expect(courseName({ code: "KCCS101", crossCode: null, title: "Academic Writing", credits: 3 }, "C", [])).toBe("KCCS101(C) - Academic Writing (3-Credits)");
});
