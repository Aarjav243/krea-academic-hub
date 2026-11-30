import { describe, expect, test } from "vitest";
import { can, type Action, type Actor, type Target } from "./permissions";

const DS = 1;
const ECON = 2;
const SEC1 = 1; // DATA202 A (Data Science)
const SEC2 = 2; // ECON204 A (Economics)

const actor = (id: number, p: Partial<Actor> = {}): Actor => ({
  id, isStudent: false, siteRoles: [], enrollments: [], ...p,
});

const actors = {
  student: actor(1, { isStudent: true, enrollments: [{ sectionId: SEC1, role: "STUDENT" }] }),
  otherStudent: actor(2, { isStudent: true, enrollments: [{ sectionId: SEC2, role: "STUDENT" }] }),
  ta: actor(3, { enrollments: [{ sectionId: SEC1, role: "TA" }] }),
  teacher: actor(4, { enrollments: [{ sectionId: SEC1, role: "TEACHER" }] }),
  otherTeacher: actor(5, { enrollments: [{ sectionId: SEC2, role: "TEACHER" }] }),
  hod: actor(6, { siteRoles: [{ kind: "HOD", disciplineId: DS }] }),
  econHod: actor(7, { siteRoles: [{ kind: "HOD", disciplineId: ECON }] }),
  admin: actor(8, { siteRoles: [{ kind: "ADMIN", disciplineId: null }] }),
  // A PhD student: student in SEC1, TA in SEC2. Roles come from enrolments (prd.md section 5).
  phd: actor(9, { isStudent: true, enrollments: [{ sectionId: SEC1, role: "STUDENT" }, { sectionId: SEC2, role: "TA" }] }),
};
type Name = keyof typeof actors;

const sec1: Target = { sectionId: SEC1, disciplineId: DS };

// action + target -> exactly who may do it. Anyone not listed must be refused.
const table: [Action, Target, Name[]][] = [
  ["course.view", sec1, ["student", "phd", "ta", "teacher", "hod", "admin"]],
  ["files.own", {}, ["student", "otherStudent", "ta", "teacher", "otherTeacher", "hod", "econHod", "admin", "phd"]],
  ["calendar.own", {}, ["student", "otherStudent", "ta", "teacher", "otherTeacher", "hod", "econHod", "admin", "phd"]],
  ["inbox.use", {}, ["student", "otherStudent", "ta", "teacher", "otherTeacher", "hod", "econHod", "admin", "phd"]],
  ["account.own", {}, ["student", "otherStudent", "ta", "teacher", "otherTeacher", "hod", "econHod", "admin", "phd"]],
  ["tool.use", sec1, ["student", "phd", "ta", "teacher"]],
  ["announcement.global", {}, ["admin"]],
  ["registration.window", {}, ["admin"]],
  ["content.edit", sec1, ["ta", "teacher", "admin"]],
  ["grade.write", sec1, ["ta", "teacher", "admin"]],
  ["attendance.mark", sec1, ["ta", "teacher", "admin"]],
  ["attendance.rule.set", sec1, ["teacher", "admin"]],
  ["finalgrade.set", sec1, ["ta", "teacher", "admin"]],
  ["leave.decide", sec1, ["teacher", "admin"]],
  ["leave.apply", {}, ["student", "otherStudent", "phd"]],
  ["register", {}, ["student", "otherStudent", "phd"]],
  ["feedback.submit", sec1, ["student", "phd"]],
  ["enrollment.manage", { disciplineId: DS }, ["hod", "admin"]],
  ["course.create", { disciplineId: DS }, ["hod", "admin"]],
  ["user.manage", {}, ["admin"]],
  ["term.create", {}, ["admin"]],
  ["discipline.create", {}, ["admin"]],
  ["report.view", sec1, ["ta", "teacher", "hod", "admin"]],
  ["changelog.view", sec1, ["teacher", "hod", "admin"]],
  ["feedback.results.view", { ...sec1, finalGradesSubmitted: true }, ["teacher", "hod", "admin"]],
  ["feedback.results.view", { ...sec1, finalGradesSubmitted: false }, ["hod", "admin"]],
  ["feedback.manage", {}, ["admin"]],
  ["demo.reset", {}, ["admin"]],
  ["demo.clock", {}, ["admin"]],
  ["admin.view", {}, ["hod", "econHod", "admin"]],
  // Another student's grades and attendance: never for a student (own sections/courses for staff).
  ["records.read", { ...sec1, studentId: actors.student.id }, ["student", "ta", "teacher", "hod", "admin"]],
  ["records.read", { ...sec1, studentId: actors.phd.id }, ["phd", "ta", "teacher", "hod", "admin"]],
  // Submitting is only ever for yourself.
  ["submission.submit", { sectionId: SEC1, studentId: actors.student.id }, ["student"]],
];

describe("can() matches prd.md section 5", () => {
  for (const [action, target, allowed] of table) {
    test(`${action} ${JSON.stringify(target)}`, () => {
      const got = (Object.keys(actors) as Name[]).filter((n) => can(actors[n], action, target));
      expect(got.sort()).toEqual([...allowed].sort());
    });
  }
});

describe("the rules that must never break", () => {
  test("a student cannot read another student's grades or attendance, even in the same section", () => {
    const t = { ...sec1, studentId: actors.student.id };
    expect(can(actors.phd, "records.read", t)).toBe(false);
    expect(can(actors.otherStudent, "records.read", t)).toBe(false);
  });

  test("a student can read their own records", () => {
    expect(can(actors.student, "records.read", { sectionId: SEC1, studentId: actors.student.id })).toBe(true);
  });

  test("HOD cannot open another discipline", () => {
    const econ: Target = { sectionId: SEC2, disciplineId: ECON };
    expect(can(actors.hod, "course.view", econ)).toBe(false);
    expect(can(actors.hod, "report.view", econ)).toBe(false);
    expect(can(actors.hod, "records.read", { ...econ, studentId: 2 })).toBe(false);
    expect(can(actors.hod, "enrollment.manage", { disciplineId: ECON })).toBe(false);
    expect(can(actors.econHod, "course.view", econ)).toBe(true);
  });

  test("HOD cannot change grades, attendance or leave", () => {
    for (const a of ["grade.write", "attendance.mark", "finalgrade.set", "leave.decide", "content.edit"] as const) {
      expect(can(actors.hod, a, sec1)).toBe(false);
    }
  });

  test("a TA in one course is only a student in another", () => {
    expect(can(actors.phd, "grade.write", { sectionId: SEC2, disciplineId: ECON })).toBe(true);
    expect(can(actors.phd, "grade.write", sec1)).toBe(false);
  });

  test("submit for someone else is refused", () => {
    expect(can(actors.student, "submission.submit", { sectionId: SEC1, studentId: 99 })).toBe(false);
  });

  test("staff actions with no section are refused, except for admin", () => {
    expect(can(actors.teacher, "grade.write", {})).toBe(false);
    expect(can(actors.hod, "course.view", {})).toBe(false);
    expect(can(actors.admin, "grade.write", {})).toBe(true);
  });

  test("report.view with no target lets any staff in; loaders then scope the rows", () => {
    expect(can(actors.teacher, "report.view", {})).toBe(true);
    expect(can(actors.student, "report.view", {})).toBe(false);
  });

  test("no user means no access", () => {
    expect(can(null, "course.view", sec1)).toBe(false);
  });
});
