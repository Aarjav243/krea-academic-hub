// Admin and HOD screens: add and remove people, put staff in sections, create courses, terms and disciplines.
// No permission checks here: the actions call authorize() first. Every change adds a ChangeLog row; nothing is deleted.
import { checkCourse, checkDiscipline, checkNewUser, checkTerm, emailFor, nextRoll, sectionCode, type NewUserRole } from "./admin";
import { hashPassword } from "./credentials";
import { db } from "./db";
import { DEMO_PASSWORD } from "./demo-accounts";

const need = (reason: string) => {
  if (!reason.trim()) throw new Error("Give a reason.");
  return reason.trim();
};
const LABEL: Record<NewUserRole, string> = { STUDENT: "student", TEACHER: "professor", TA: "TA" };

type NewUser = { name: string; email?: string; role: NewUserRole; batchYear?: number; degreeYears?: number; programIds?: number[]; actorId: number };

// The new person gets the shared demo password. A student also gets the next roll number of the batch and their programs (the first one wins when a course fits two).
export async function addUser(i: NewUser) {
  const name = i.name.trim();
  const typed = i.email?.trim().toLowerCase();
  const email = typed || emailFor(name, new Set((await db.user.findMany({ where: { email: { endsWith: "@demo.krea-hub.test" } }, select: { email: true } })).map((u) => u.email)));
  const bad = checkNewUser({ name, email, role: i.role });
  if (bad) throw new Error(bad);
  if (await db.user.findUnique({ where: { email } })) throw new Error("That email is already used.");
  if (i.role === "STUDENT" && (!i.batchYear || !i.degreeYears)) throw new Error("A student needs a batch year and a degree length (3 or 4 years).");
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  return db.$transaction(async (tx) => {
    const u = await tx.user.create({ data: { email, name, passwordHash } });
    let what = LABEL[i.role];
    if (i.role === "STUDENT") {
      const rolls = (await tx.studentProfile.findMany({ where: { batchYear: i.batchYear }, select: { rollNo: true } })).map((p) => p.rollNo);
      const rollNo = nextRoll(i.batchYear!, rolls);
      await tx.studentProfile.create({ data: { userId: u.id, rollNo, batchYear: i.batchYear!, degreeYears: i.degreeYears!, programs: { create: (i.programIds ?? []).map((programId, position) => ({ programId, position })) } } });
      what += ` ${rollNo}`;
    }
    await tx.changeLog.create({ data: { actorId: i.actorId, recordType: "user", targetUserId: u.id, newValue: `Added ${what}` } });
    return u;
  });
}

// "Removing" switches the person off: no login, active enrolments dropped (each with a history row). Grades and attendance stay.
export async function removeUser(i: { userId: number; actorId: number; reason: string }) {
  const reason = need(i.reason);
  if (i.userId === i.actorId) throw new Error("You cannot remove yourself.");
  return db.$transaction(async (tx) => {
    const u = await tx.user.findUniqueOrThrow({ where: { id: i.userId }, include: { siteRoles: true } });
    if (!u.active) throw new Error("That person is already removed.");
    if (u.siteRoles.some((r) => r.kind === "ADMIN") && (await tx.user.count({ where: { active: true, siteRoles: { some: { kind: "ADMIN" } } } })) < 2) throw new Error("You cannot remove the last admin.");
    const held = await tx.enrollment.findMany({ where: { userId: i.userId, status: "ACTIVE" }, select: { id: true } });
    await tx.enrollment.updateMany({ where: { id: { in: held.map((e) => e.id) } }, data: { status: "DROPPED" } });
    await tx.enrollmentChange.createMany({ data: held.map((e) => ({ enrollmentId: e.id, actorId: i.actorId, oldStatus: "ACTIVE", newStatus: "DROPPED", reason })) });
    await tx.user.update({ where: { id: i.userId }, data: { active: false } });
    await tx.changeLog.create({ data: { actorId: i.actorId, recordType: "user", targetUserId: i.userId, oldValue: "Active", newValue: "Removed", reason } });
  });
}

// Switches the login back on. Dropped courses stay dropped: enrol them again by hand.
export async function restoreUser(i: { userId: number; actorId: number; reason: string }) {
  const reason = need(i.reason);
  const u = await db.user.findUniqueOrThrow({ where: { id: i.userId } });
  if (u.active) throw new Error("That person is not removed.");
  await db.$transaction([
    db.user.update({ where: { id: i.userId }, data: { active: true } }),
    db.changeLog.create({ data: { actorId: i.actorId, recordType: "user", targetUserId: i.userId, oldValue: "Removed", newValue: "Active", reason } }),
  ]);
}

type Staff = { userId: number; sectionId: number; role: "TA" | "TEACHER"; actorId: number; reason: string };
const checkStaffRole = (role: string) => {
  if (role !== "TA" && role !== "TEACHER") throw new Error("Pick TA or professor as the role.");
};
const roleLabel = (role: string) => (role === "TA" ? "TA" : "professor");

// Students go through registration-data (credits, seats, prerequisites). Staff are simply added to the section.
export async function enrollStaff(i: Staff) {
  checkStaffRole(i.role);
  const reason = need(i.reason);
  return db.$transaction(async (tx) => {
    const u = await tx.user.findUniqueOrThrow({ where: { id: i.userId } });
    if (!u.active) throw new Error("That person was removed. Restore them first.");
    const old = await tx.enrollment.findUnique({ where: { userId_sectionId_role: { userId: i.userId, sectionId: i.sectionId, role: i.role } } });
    if (old?.status === "ACTIVE") throw new Error(`${u.name} is already ${roleLabel(i.role) === "TA" ? "a TA" : "a professor"} in this section.`);
    const e = old ? await tx.enrollment.update({ where: { id: old.id }, data: { status: "ACTIVE" } }) : await tx.enrollment.create({ data: { userId: i.userId, sectionId: i.sectionId, role: i.role } });
    await tx.enrollmentChange.create({ data: { enrollmentId: e.id, actorId: i.actorId, oldStatus: old?.status ?? null, newStatus: "ACTIVE", reason } });
    await tx.changeLog.create({ data: { actorId: i.actorId, recordType: "enrollment", targetUserId: i.userId, sectionId: i.sectionId, oldValue: old ? "Dropped" : null, newValue: `Added as ${roleLabel(i.role)}`, reason } });
  });
}

export async function removeStaff(i: Staff) {
  checkStaffRole(i.role);
  const reason = need(i.reason);
  return db.$transaction(async (tx) => {
    const e = await tx.enrollment.findUnique({ where: { userId_sectionId_role: { userId: i.userId, sectionId: i.sectionId, role: i.role } } });
    if (!e || e.status !== "ACTIVE") throw new Error("That person is not in this section.");
    await tx.enrollment.update({ where: { id: e.id }, data: { status: "DROPPED" } });
    await tx.enrollmentChange.create({ data: { enrollmentId: e.id, actorId: i.actorId, oldStatus: "ACTIVE", newStatus: "DROPPED", reason } });
    await tx.changeLog.create({ data: { actorId: i.actorId, recordType: "enrollment", targetUserId: i.userId, sectionId: i.sectionId, oldValue: "Added", newValue: `Dropped as ${roleLabel(i.role)}`, reason } });
  });
}

type NewCourse = {
  code: string; title: string; credits: number; seatLimit: number; disciplineId: number | null; crossCode: string | null;
  tags: { programId: number; tag: "R" | "E" }[]; prereqCodes: string[];
  sections: { termId: number; batch: number; trimester: number; count: number } | null; actorId: number;
};

// A course, its R/E tags, its prerequisites and (optionally) its first sections, all in one go: either everything is saved or nothing.
export async function createCourse(i: NewCourse) {
  const bad = checkCourse(i);
  if (bad) throw new Error(bad);
  if (i.crossCode && !/^[A-Z]{3,5}\d{3}$/.test(i.crossCode)) throw new Error("The cross-listed code is capital letters and three digits, like COMP213.");
  if (await db.course.findUnique({ where: { code: i.code } })) throw new Error(`The course ${i.code} already exists.`);
  const prereqCodes = [...new Set(i.prereqCodes.map((c) => c.trim().toUpperCase()).filter(Boolean))];
  const found = await db.course.findMany({ where: { code: { in: prereqCodes } }, select: { id: true, code: true } });
  const missing = prereqCodes.filter((c) => !found.some((f) => f.code === c));
  if (missing.length) throw new Error(`No course has the code ${missing.join(", ")}.`);
  const programs = await db.program.findMany({ where: { id: { in: i.tags.map((t) => t.programId) } } });
  if (programs.length !== new Set(i.tags.map((t) => t.programId)).size || programs.some((p) => p.disciplineId !== null && p.disciplineId !== i.disciplineId)) throw new Error("A program does not belong to this discipline.");
  const s = i.sections;
  if (s && (!Number.isInteger(s.count) || s.count < 1 || s.count > 6)) throw new Error("Make 1 to 6 sections.");
  if (s && (!Number.isInteger(s.batch) || !Number.isInteger(s.trimester))) throw new Error("Give the batch year and trimester number.");
  return db.$transaction(async (tx) => {
    const c = await tx.course.create({
      data: {
        code: i.code, title: i.title.trim(), credits: i.credits, crossCode: i.crossCode || null, disciplineId: i.disciplineId,
        tags: { create: i.tags.map((t) => ({ programId: t.programId, tag: t.tag })) },
        prerequisites: { create: found.map((f) => ({ requiresId: f.id })) },
      },
    });
    if (s) {
      for (let n = 0; n < s.count; n++) {
        const letter = String.fromCharCode(65 + n);
        await tx.section.create({ data: { courseId: c.id, termId: s.termId, code: sectionCode(c.code, s.batch, s.trimester, letter), letter, seatLimit: i.seatLimit } });
      }
    }
    await tx.changeLog.create({ data: { actorId: i.actorId, recordType: "course", newValue: `Created ${c.code} ${c.title}${s ? `, ${s.count} section${s.count > 1 ? "s" : ""}` : ""}` } });
    return c;
  });
}

export async function createTerm(i: { name: string; start: Date; end: Date; actorId: number }) {
  const others = (await db.term.findMany({ select: { startDate: true, endDate: true } })).map((t) => ({ start: t.startDate, end: t.endDate }));
  const bad = checkTerm(i, others);
  if (bad) throw new Error(bad);
  const name = i.name.trim();
  if (await db.term.findUnique({ where: { name } })) throw new Error("A term with that name already exists.");
  return db.$transaction(async (tx) => {
    const t = await tx.term.create({ data: { name, startDate: i.start, endDate: i.end } });
    await tx.changeLog.create({ data: { actorId: i.actorId, recordType: "term", newValue: `Created ${name}` } });
    return t;
  });
}

// New name and dates for a term. The same rules as creating (its own dates do not count as an overlap), and no held class may fall outside the new dates.
export async function editTerm(i: { id: number; name: string; start: Date; end: Date; actorId: number }) {
  const old = await db.term.findUniqueOrThrow({ where: { id: i.id } });
  const others = (await db.term.findMany({ where: { id: { not: i.id } }, select: { startDate: true, endDate: true } })).map((t) => ({ start: t.startDate, end: t.endDate }));
  const bad = checkTerm(i, others);
  if (bad) throw new Error(bad);
  const name = i.name.trim();
  if (await db.term.findFirst({ where: { name, id: { not: i.id } } })) throw new Error("A term with that name already exists.");
  if (await db.classSession.findFirst({ where: { section: { termId: i.id }, OR: [{ date: { lt: i.start } }, { date: { gt: i.end } }] } })) throw new Error("A class is already held outside these dates.");
  const range = (a: Date, b: Date) => `${a.toISOString().slice(0, 10)} to ${b.toISOString().slice(0, 10)}`;
  await db.$transaction([
    db.term.update({ where: { id: i.id }, data: { name, startDate: i.start, endDate: i.end } }),
    db.changeLog.create({ data: { actorId: i.actorId, recordType: "term", oldValue: `${old.name}, ${range(old.startDate, old.endDate)}`, newValue: `${name}, ${range(i.start, i.end)}` } }),
  ]);
}

// Renames a discipline and its programs (they carry its name). The code stays: courses and filters use it.
export async function editDiscipline(i: { id: number; name: string; actorId: number }) {
  const old = await db.discipline.findUniqueOrThrow({ where: { id: i.id } });
  const bad = checkDiscipline({ code: old.code, name: i.name });
  if (bad) throw new Error(bad);
  const name = i.name.trim();
  if (await db.discipline.findFirst({ where: { name, id: { not: i.id } } })) throw new Error("A discipline with that name already exists.");
  await db.$transaction([
    db.discipline.update({ where: { id: i.id }, data: { name } }),
    db.program.updateMany({ where: { disciplineId: i.id, name: old.name }, data: { name } }),
    db.changeLog.create({ data: { actorId: i.actorId, recordType: "discipline", oldValue: old.name, newValue: name } }),
  ]);
}

// A new discipline also gets its Major and Minor programs, so courses can be tagged for them. It has no HOD until someone is given that role.
export async function createDiscipline(i: { code: string; name: string; actorId: number }) {
  const bad = checkDiscipline(i);
  if (bad) throw new Error(bad);
  const name = i.name.trim();
  if (await db.discipline.findFirst({ where: { OR: [{ code: i.code }, { name }] } })) throw new Error("A discipline with that code or name already exists.");
  return db.$transaction(async (tx) => {
    const d = await tx.discipline.create({ data: { code: i.code, name } });
    await tx.program.createMany({ data: [{ name, kind: "MAJOR", disciplineId: d.id }, { name, kind: "MINOR", disciplineId: d.id }] });
    await tx.changeLog.create({ data: { actorId: i.actorId, recordType: "discipline", newValue: `Created ${i.code} ${name}` } });
    return d;
  });
}
