import { expect, test } from "vitest";
import { checkGroup, filterPeople, parseMembers, sortPeople, type Person } from "./people";

const people: Person[] = [
  { id: 3, name: "Zoya Khan", role: "STUDENT", email: "z@t.test" },
  { id: 1, name: "Dr. Menon", role: "TEACHER", email: "m@t.test" },
  { id: 2, name: "Kavya Nair", role: "TA", email: "k@t.test" },
  { id: 4, name: "Asha Rao", role: "STUDENT", email: "a@t.test" },
];

test("people are sorted teachers, then TAs, then students, each by name", () => {
  expect(sortPeople(people).map((p) => p.id)).toEqual([1, 2, 4, 3]);
});

test("search looks at the name only, and the role filter keeps one role", () => {
  expect(filterPeople(people, "kav", "all").map((p) => p.id)).toEqual([2]);
  expect(filterPeople(people, "", "STUDENT").map((p) => p.id)).toEqual([3, 4]);
  expect(filterPeople(people, "ASHA", "STUDENT").map((p) => p.id)).toEqual([4]);
  expect(filterPeople(people, "z@t.test", "all")).toEqual([]);
});

test("a members list is read from a comma list, ignoring junk", () => {
  expect(parseMembers("3,4, 5,,x")).toEqual([3, 4, 5]);
  expect(parseMembers("")).toEqual([]);
});

const students = new Set([3, 4, 5]);
const others = [{ id: 10, name: "Team A", memberIds: [3] }];

test("a group needs a name that no other group in the course has", () => {
  expect(() => checkGroup({ name: "  ", memberIds: [], others, students })).toThrow("name");
  expect(() => checkGroup({ name: "team a", memberIds: [], others, students })).toThrow("already");
  expect(() => checkGroup({ id: 10, name: "Team A", memberIds: [3], others, students })).not.toThrow(); // renaming itself is fine
});

test("only students of the course can be members, and one student sits in one group", () => {
  expect(() => checkGroup({ name: "B", memberIds: [99], others, students })).toThrow("students of this course");
  expect(() => checkGroup({ name: "B", memberIds: [3], others, students })).toThrow("one group");
  expect(() => checkGroup({ name: "B", memberIds: [4, 5], others, students })).not.toThrow();
  expect(() => checkGroup({ name: "B", memberIds: [4, 4], others, students })).not.toThrow(); // a repeat is just dropped
});
