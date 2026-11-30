import { expect, test } from "vitest";
import { canAttach, driveLabel } from "./drive";

test("a student may attach their own Drive file, or one a teacher shared with this course; nothing else", () => {
  expect(canAttach({ ownerId: 5, sectionId: null }, 5, 10)).toBe(true); // my own
  expect(canAttach({ ownerId: 9, sectionId: 10 }, 5, 10)).toBe(true); // shared with this course
  expect(canAttach({ ownerId: 9, sectionId: null }, 5, 10)).toBe(false); // someone else's own file
  expect(canAttach({ ownerId: 9, sectionId: 11 }, 5, 10)).toBe(false); // shared with another course
});

test("a Drive file kind has a plain label", () => {
  expect(driveLabel("doc")).toBe("Google Doc");
  expect(driveLabel("sheet")).toBe("Google Sheet");
  expect(driveLabel("slides")).toBe("Google Slides");
  expect(driveLabel("pdf")).toBe("PDF");
  expect(driveLabel("other")).toBe("File");
});
