import type { Prisma } from "@/generated/prisma/client";
import { adminWho } from "@/lib/admin";
import { leaveStatus } from "@/lib/attendance";
import { authorize, ForbiddenError } from "@/lib/authorize";
import { courseName, tagsOf } from "@/lib/course-name";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { fmtShortDate, isoDay } from "@/lib/format";
import { can, type Actor } from "@/lib/permissions";
import { loadBelow75WithLeave, sectionScope } from "./reports";

const PAGE = 25;
const hodDisciplines = (a: Actor) => a.siteRoles.flatMap((r) => (r.kind === "HOD" && r.disciplineId != null ? [r.disciplineId] : []));

// Admin sees everyone. A HOD sees students of a program of their discipline and anyone enrolled in a course of their discipline.
function userScope(a: Actor): Prisma.UserWhereInput {
  if (adminWho(a) === "admin") return {};
  const ds = hodDisciplines(a);
  return { OR: [{ profile: { programs: { some: { program: { disciplineId: { in: ds } } } } } }, { enrollments: { some: { section: { course: { disciplineId: { in: ds } } } } } }] };
}

// The admin's front page: how many people and courses, who is below 75%, leave waiting, and final grades done or pending per section (this term).
export async function loadAdminHome() {
  const actor = await authorize("admin.view");
  const today = await getToday();
  const who = adminWho(actor);
  const term = { startDate: { lte: today }, endDate: { gte: today } };
  const sections = await db.section.findMany({ where: { AND: [sectionScope(actor, false), { term }] }, include: { course: { include: { discipline: true, tags: { include: { program: true } } } } }, orderBy: { code: "asc" } });
  const ids = sections.map((s) => s.id);
  const enrolments = (await db.enrollment.findMany({ where: { sectionId: { in: ids }, status: "ACTIVE" }, select: { id: true, userId: true, sectionId: true, role: true, _count: { select: { finalGrades: true } } } }));
  const people = (role: string) => new Set(enrolments.filter((e) => e.role === role).map((e) => e.userId)).size;

  const grades = sections.map((s) => {
    const students = enrolments.filter((e) => e.sectionId === s.id && e.role === "STUDENT");
    const graded = students.filter((e) => e._count.finalGrades > 0).length;
    return { sectionId: s.id, name: courseName(s.course, s.letter, tagsOf(s.course)), students: students.length, graded, state: students.length === 0 ? "No students" : graded === students.length ? "Submitted" : graded === 0 ? "Pending" : "Partly" };
  });

  const { leaves, ...below } = await loadBelow75WithLeave({});
  const byDiscipline = [...below.rows.reduce((m, r) => m.set(r.discipline || "Core", [...(m.get(r.discipline || "Core") ?? []), r.studentId]), new Map<string, number[]>())]
    .map(([name, list]) => ({ name, pairs: list.length, students: new Set(list).size }))
    .sort((x, y) => y.students - x.students);

  let pendingLeave: number | null = null;
  if (who === "admin") {
    const t = await db.term.findFirst({ where: term });
    const reqs = await db.leaveRequest.findMany({ where: t ? { toDate: { gte: t.startDate } } : {}, include: { approvals: true } });
    // The attendance load above judged every leave that touches a held class; one that touches none is rebuilt from its approvals (see stateOf).
    const known = new Map(leaves.map((l) => [l.id, l.status]));
    pendingLeave = reqs.filter((r) => (known.get(r.id) ?? leaveStatus(r.approvals, [])) === "PENDING").length;
  }
  return {
    who, today: fmtShortDate(today),
    counts: { students: people("STUDENT"), professors: people("TEACHER"), tas: people("TA"), courses: new Set(sections.map((s) => s.courseId)).size, sections: sections.length, everyone: who === "admin" ? await db.user.count({ where: { active: true } }) : null },
    byDiscipline, pendingLeave, grades,
    gradeTotals: { submitted: grades.filter((g) => g.state === "Submitted").length, partly: grades.filter((g) => g.state === "Partly").length, pending: grades.filter((g) => g.state === "Pending").length },
  };
}

export type UserFilter = { q?: string; role?: string; page?: number };

export async function loadUsers(f: UserFilter) {
  const actor = await authorize("admin.view");
  const and: Prisma.UserWhereInput[] = [userScope(actor)];
  const q = f.q?.trim();
  if (q) and.push({ OR: [{ name: { contains: q } }, { email: { contains: q } }, { profile: { rollNo: { contains: q } } }] });
  if (f.role === "student") and.push({ profile: { isNot: null } });
  if (f.role === "professor") and.push({ enrollments: { some: { role: "TEACHER", status: "ACTIVE" } } });
  if (f.role === "ta") and.push({ enrollments: { some: { role: "TA", status: "ACTIVE" } } });
  if (f.role === "hod") and.push({ siteRoles: { some: { kind: "HOD" } } });
  if (f.role === "admin") and.push({ siteRoles: { some: { kind: "ADMIN" } } });
  if (f.role === "removed") and.push({ active: false });
  const where: Prisma.UserWhereInput = { AND: and };
  const total = await db.user.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const page = Math.min(Math.max(1, f.page ?? 1), pages);
  const users = await db.user.findMany({
    where, orderBy: { name: "asc" }, skip: (page - 1) * PAGE, take: PAGE,
    include: { profile: true, siteRoles: { include: { discipline: true } }, enrollments: { where: { status: "ACTIVE" }, select: { role: true } } },
  });
  const programs = await db.program.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }] });
  return {
    who: adminWho(actor), canAdd: can(actor, "user.manage", {}), total, page, pages, filters: { q: q ?? "", role: f.role ?? "" },
    rows: users.map((u) => ({
      id: u.id, name: u.name, email: u.email, rollNo: u.profile?.rollNo ?? "", active: u.active,
      roles: [
        ...(u.profile ? ["Student"] : []),
        ...(u.enrollments.some((e) => e.role === "TEACHER") ? ["Professor"] : []),
        ...(u.enrollments.some((e) => e.role === "TA") ? ["TA"] : []),
        ...u.siteRoles.map((r) => (r.kind === "ADMIN" ? "Admin" : `HOD ${r.discipline?.name ?? ""}`)),
      ],
    })),
    programs: programs.map((p) => ({ id: p.id, label: `${p.name} (${p.kind.toLowerCase()})` })),
  };
}

// One person: their courses (this term and later), who may change them, and the sections the viewer may enrol them in.
export async function loadUser(id: number) {
  const actor = await authorize("admin.view");
  const today = await getToday();
  const u = await db.user.findFirst({ where: { AND: [{ id }, userScope(actor)] }, include: { profile: true, siteRoles: { include: { discipline: true } } } });
  if (!u) throw new ForbiddenError("Not allowed: that person is outside your discipline");
  const held = await db.enrollment.findMany({
    where: { userId: id, status: "ACTIVE", section: { term: { endDate: { gte: today } } } },
    include: { section: { include: { term: true, course: { include: { tags: { include: { program: true } } } } } } },
    orderBy: { section: { code: "asc" } },
  });
  const past = await db.enrollment.count({ where: { userId: id, section: { term: { endDate: { lt: today } } } } });
  const open = await db.section.findMany({ where: { AND: [{ term: { endDate: { gte: today } } }, sectionScope(actor, false)] }, select: { code: true }, orderBy: { code: "asc" } });
  const label = (r: string) => (r === "TEACHER" ? "Professor" : r === "TA" ? "TA" : "Student");
  return {
    who: adminWho(actor),
    person: { id: u.id, name: u.name, email: u.email, rollNo: u.profile?.rollNo ?? "", isStudent: u.profile !== null, active: u.active, roles: u.siteRoles.map((r) => (r.kind === "ADMIN" ? "Admin" : `HOD ${r.discipline?.name ?? ""}`)) },
    canRemove: can(actor, "user.manage", {}) && u.id !== actor.id,
    held: held.map((e) => ({
      id: e.id, role: label(e.role), term: e.section.term.name, name: courseName(e.section.course, e.section.letter, tagsOf(e.section.course)), code: e.section.code,
      canChange: can(actor, "enrollment.manage", { disciplineId: e.section.course.disciplineId ?? undefined }),
    })),
    past, sections: open.map((s) => s.code),
  };
}

export type CourseFilter = { q?: string; discipline?: string; page?: number };

export async function loadCourses(f: CourseFilter) {
  const actor = await authorize("admin.view");
  const today = await getToday();
  const ds = hodDisciplines(actor);
  const isAdmin = adminWho(actor) === "admin";
  const and: Prisma.CourseWhereInput[] = isAdmin ? [] : [{ disciplineId: { in: ds } }];
  const q = f.q?.trim();
  if (q) and.push({ OR: [{ code: { contains: q.toUpperCase() } }, { title: { contains: q } }] });
  if (f.discipline) and.push({ discipline: { code: f.discipline } });
  const where: Prisma.CourseWhereInput = { AND: and };
  const total = await db.course.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const page = Math.min(Math.max(1, f.page ?? 1), pages);
  const courses = await db.course.findMany({
    where, orderBy: { code: "asc" }, skip: (page - 1) * PAGE, take: PAGE,
    include: { discipline: true, tags: { include: { program: true } }, prerequisites: { include: { requires: true } }, _count: { select: { sections: true } } },
  });
  const disciplines = await db.discipline.findMany({ where: isAdmin ? {} : { id: { in: ds } }, include: { programs: true }, orderBy: { name: "asc" } });
  const terms = await db.term.findMany({ where: { endDate: { gte: today } }, orderBy: { startDate: "asc" } });
  return {
    who: adminWho(actor), total, page, pages, filters: { q: q ?? "", discipline: f.discipline ?? "" },
    rows: courses.map((c) => ({
      id: c.id, code: c.code, crossCode: c.crossCode ?? "", title: c.title, credits: c.credits, discipline: c.discipline?.name ?? "Core (KCCS)", sections: c._count.sections,
      tags: c.tags.map((t) => `${t.program.name} (${t.program.kind.toLowerCase()}): ${t.tag}`).join(", "), prereqs: c.prerequisites.map((p) => p.requires.code).join(", "),
    })),
    canCreateCore: isAdmin,
    disciplines: disciplines.map((d) => ({ id: d.id, code: d.code, name: d.name, programs: d.programs.map((p) => ({ id: p.id, label: `${p.name} (${p.kind.toLowerCase()})` })) })),
    terms: terms.map((t) => ({ id: t.id, name: t.name })),
  };
}

// Terms and disciplines (admin only).
export async function loadTerms() {
  await authorize("term.create");
  const terms = await db.term.findMany({ orderBy: { startDate: "desc" }, include: { registrationWindow: true, _count: { select: { sections: true } } } });
  const disciplines = await db.discipline.findMany({ orderBy: { name: "asc" }, include: { siteRoles: { where: { kind: "HOD" }, include: { user: { select: { name: true } } } }, _count: { select: { courses: true } } } });
  return {
    terms: terms.map((t) => ({ id: t.id, name: t.name, start: isoDay(t.startDate), end: isoDay(t.endDate), dates: `${fmtShortDate(t.startDate)} to ${fmtShortDate(t.endDate)}`, sections: t._count.sections, window: t.registrationWindow ? `${fmtShortDate(t.registrationWindow.opensAt)} to ${fmtShortDate(t.registrationWindow.closesAt)}` : "not set" })),
    disciplines: disciplines.map((d) => ({ id: d.id, code: d.code, name: d.name, hod: d.siteRoles.map((r) => r.user.name).join(", ") || "none yet", courses: d._count.courses })),
  };
}
