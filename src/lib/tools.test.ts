import { expect, test } from "vitest";
import { validateChat, validateCollab } from "./tools";

test("a collaboration needs a short title", () => {
  expect(validateCollab({ title: "  " })).toBe("Give the collaboration a title.");
  expect(validateCollab({ title: "x".repeat(121) })).toBe("A title can be 120 letters at most.");
  expect(validateCollab({ title: "Group project notes" })).toBeNull();
});

test("a chat message is plain text, not empty, and at most 1000 letters", () => {
  expect(validateChat("   ")).toBe("Type a message first.");
  expect(validateChat("x".repeat(1001))).toBe("A message can be 1000 letters at most.");
  expect(validateChat(" hello ")).toBeNull();
});
