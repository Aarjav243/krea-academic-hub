// The rules in prd.md section 5. Pure: no database. Callers load the Actor and build the Target.
// Anything not clearly allowed is refused.

export type EnrollmentRole = "STUDENT" | "TA" | "TEACHER";

export type Actor = {
  id: number;
  isStudent: boolean; // has a student profile (can apply for leave, register, give feedback)
  siteRoles: { kind: "ADMIN" | "HOD"; disciplineId: number | null }[];
  enrollments: { sectionId: number; role: EnrollmentRole }[]; // active only
  preview?: number; // Student View: the section being previewed (see student-view.ts)
};

// sectionId + disciplineId of the thing being touched. For a section, callers pass both.
export type Target = {
  sectionId?: number;
  disciplineId?: number;
  studentId?: number; // whose records
  finalGradesSubmitted?: boolean;
};

export type Action =
  | "course.view"
  | "files.own"
  | "calendar.own"
  | "inbox.use"
  | "account.own"
  | "tool.use"
  | "announcement.global"
  | "submission.submit"
  | "content.edit"
  | "grade.write"
  | "attendance.mark"
  | "attendance.rule.set"
  | "finalgrade.set"
  | "leave.decide"
  | "leave.apply"
  | "register"
  | "feedback.submit"
  | "records.read"
  | "enrollment.manage"
  | "user.manage"
  | "registration.window"
  | "course.create"
  | "term.create"
  | "discipline.create"
  | "report.view"
  | "changelog.view"
  | "feedback.results.view"
  | "feedback.manage"
  | "demo.reset"
  | "demo.clock"
  | "admin.view";

// While previewing as a student, nothing may be changed: only looking.
const PREVIEW_OK: Action[] = ["course.view", "records.read", "files.own"];

export function can(actor: Actor | null, action: Action, t: Target): boolean {
  if (!actor) return false;
  if (actor.preview != null && !PREVIEW_OK.includes(action)) return false;

  const isAdmin = actor.siteRoles.some((r) => r.kind === "ADMIN");
  const isHod = actor.siteRoles.some((r) => r.kind === "HOD");
  const hodOfTarget =
    t.disciplineId != null && actor.siteRoles.some((r) => r.kind === "HOD" && r.disciplineId === t.disciplineId);
  const inSection = (...roles: EnrollmentRole[]) =>
    t.sectionId != null && actor.enrollments.some((e) => e.sectionId === t.sectionId && roles.includes(e.role));
  const staffAnywhere = (...roles: EnrollmentRole[]) => actor.enrollments.some((e) => roles.includes(e.role));
  const noScope = t.sectionId == null && t.disciplineId == null;

  switch (action) {
    case "course.view":
      return isAdmin || hodOfTarget || inSection("STUDENT", "TA", "TEACHER");
    case "files.own":
    case "calendar.own":
    case "inbox.use":
    case "account.own":
      return true; // anyone signed in has their own Files, calendar events, Inbox and Account pages (not while previewing as a student)
    case "tool.use":
      return inSection("STUDENT", "TA", "TEACHER"); // chat, notebook, collaborations: members of the course only (admin may look, not join in)
    case "submission.submit":
      return inSection("STUDENT") && t.studentId === actor.id;
    case "content.edit":
    case "grade.write":
    case "attendance.mark":
    case "finalgrade.set":
      return isAdmin || inSection("TA", "TEACHER");
    case "attendance.rule.set":
    case "leave.decide":
      return isAdmin || inSection("TEACHER");
    case "leave.apply":
    case "register":
      return actor.isStudent;
    case "feedback.submit":
      return t.sectionId == null ? actor.isStudent : inSection("STUDENT");
    case "records.read":
      // Own records always; someone else's only for staff of that section/discipline. Never a student.
      return t.studentId === actor.id || isAdmin || hodOfTarget || inSection("TA", "TEACHER");
    case "enrollment.manage":
    case "course.create":
      return isAdmin || hodOfTarget;
    case "user.manage":
    case "term.create":
    case "registration.window":
    case "discipline.create":
    case "feedback.manage":
    case "announcement.global":
    case "demo.reset":
    case "demo.clock":
      return isAdmin;
    case "report.view":
      // No target = "any staff may open the page"; the loader then limits the rows to their scope.
      return isAdmin || hodOfTarget || inSection("TA", "TEACHER") || (noScope && (isHod || staffAnywhere("TA", "TEACHER")));
    case "changelog.view":
      return isAdmin || hodOfTarget || inSection("TEACHER") || (noScope && (isHod || staffAnywhere("TEACHER")));
    case "feedback.results.view":
      return isAdmin || hodOfTarget || (inSection("TEACHER") && t.finalGradesSubmitted === true);
    case "admin.view":
      return isAdmin || isHod;
  }
}
