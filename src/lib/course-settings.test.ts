import { expect, test } from "vitest";
import { checkCrossList, navFromForm, parseSettings } from "./course-settings";
import { courseMenu, MENU } from "./course-menu";

const keys = MENU.map(([k]) => k);

test("a saved navigation keeps the order and the hidden items, and Home and Settings stay", () => {
  const order = ["people", ...keys.filter((k) => k !== "people")];
  const nav = navFromForm(order, ["chat", "quizzes"]);
  expect(nav.navHidden).toBe("chat,quizzes");
  const menu = courseMenu(nav.navHidden, nav.navOrder, false).map((m) => m.key);
  expect(menu[0]).toBe("people");
  expect(menu).not.toContain("chat");
  expect(() => navFromForm(order, ["home"])).toThrow("Home");
  expect(() => navFromForm(order, ["settings"])).toThrow("Settings");
});

test("a navigation with an unknown, repeated or missing item is refused", () => {
  expect(() => navFromForm([...keys, "bogus"], [])).toThrow("unknown");
  expect(() => navFromForm([...keys, "people"], [])).toThrow("once");
  expect(() => navFromForm(keys.slice(1), [])).toThrow("every");
  expect(() => navFromForm(keys, ["bogus"])).toThrow("unknown");
});

test("the menu hides Settings from students even if the order is odd", () => {
  expect(courseMenu("", "", false).map((m) => m.key)).not.toContain("settings");
  expect(courseMenu("", "", true).map((m) => m.key)).toContain("settings");
});

test("settings read back with defaults, whatever junk was stored", () => {
  expect(parseSettings("{}").timeZone).toBe("Asia/Kolkata");
  expect(parseSettings("not json").visibility).toBe("course");
  expect(parseSettings('{"visibility":"weird","crossList":"x","features":{"a":1}}')).toMatchObject({ visibility: "course", crossList: [], features: {} });
  expect(parseSettings('{"crossList":["A_1"],"features":{"peer-review":true}}')).toMatchObject({ crossList: ["A_1"], features: { "peer-review": true } });
});

test("a cross-list has no repeats, not the course itself, and at most five", () => {
  expect(checkCrossList("A_1", [" B_1 ", "B_1", "C_1"])).toEqual(["B_1", "C_1"]);
  expect(() => checkCrossList("A_1", ["A_1"])).toThrow("itself");
  expect(() => checkCrossList("A_1", ["1", "2", "3", "4", "5", "6"])).toThrow("five");
});
