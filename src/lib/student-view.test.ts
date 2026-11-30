import { expect, test } from "vitest";
import { can, type Actor } from "./permissions";
import { studentViewActor } from "./student-view";

const teacher: Actor = { id: 1, isStudent: false, siteRoles: [{ kind: "ADMIN", disciplineId: null }], enrollments: [{ sectionId: 5, role: "TEACHER" }, { sectionId: 6, role: "TEACHER" }] };
const T5 = { sectionId: 5 };

test("a teacher of the course can preview it as a student; nobody else can", () => {
  expect(studentViewActor(teacher, 5)?.preview).toBe(5);
  expect(studentViewActor(teacher, 7)).toBeNull(); // not their course
  expect(studentViewActor({ ...teacher, enrollments: [{ sectionId: 5, role: "STUDENT" }] }, 5)).toBeNull();
});

test("in Student View the person can look but not change anything, and has no admin power", () => {
  const v = studentViewActor(teacher, 5)!;
  expect(can(v, "course.view", T5)).toBe(true);
  expect(can(v, "content.edit", T5)).toBe(false);
  expect(can(v, "grade.write", T5)).toBe(false);
  expect(can(v, "submission.submit", { ...T5, studentId: 1 })).toBe(false); // would write as the teacher
  expect(can(v, "admin.view", {})).toBe(false);
  expect(can(v, "demo.reset", {})).toBe(false);
  expect(can(v, "inbox.use", {})).toBe(false); // no messages or calendar events sent as the teacher
  expect(can(v, "calendar.own", {})).toBe(false);
  expect(can(v, "account.own", {})).toBe(false);
  expect(can(v, "tool.use", T5)).toBe(false); // no chat, notes or shared documents as the teacher
  expect(can(teacher, "content.edit", T5)).toBe(true); // the real teacher is untouched
});

test("other courses of the teacher stay visible but read-only while previewing", () => {
  const v = studentViewActor(teacher, 5)!;
  expect(can(v, "course.view", { sectionId: 6 })).toBe(true);
  expect(can(v, "content.edit", { sectionId: 6 })).toBe(false);
});
