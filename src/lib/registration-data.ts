// Term registration: register, drop, the catalogue and the admin's window. No permission checks here: the actions call authorize() first.
import { courseName, tagsOf } from "./course-name";
import { db } from "./db";
import { fmtShortDate } from "./format";
import { ADD_DROP_DAYS, changesOpen, NORMAL_LIMIT, registerError, type Attempt } from "./registration";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
const DAY = 86_400_000;
const DAY_NAMES = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// The term to register for: the first one whose add/drop days have not ended (the next term; the running one in its first 14 days).
export async function registrationTerm(today: Date) {
  return db.term.findFirst({ where: { startDate: { gt: new Date(today.getTime() - ADD_DROP_DAYS * DAY) } }, orderBy: { startDate: "asc" }, include: { registrationWindow: true } });
}

// What the student already holds: courses taken or registered (active only), credits this term, and overload trimesters used in other terms.
async function studentState(c: Tx | typeof db, userId: number, termId: number) {
  const profile = await c.studentProfile.findUnique({ where: { userId } });
  if (!profile) throw new Error("Only students can register.");
  const enrolled = await c.enrollment.findMany({
    where: { userId, role: "STUDENT", status: "ACTIVE" },
    include: { finalGrades: { orderBy: { id: "desc" }, take: 1 }, section: { select: { termId: true, courseId: true, course: { select: { credits: true } } } } },
  });
  const attempts: Attempt[] = enrolled.map((e) => ({ courseId: e.section.courseId, letter: e.finalGrades[0]?.letter ?? null }));
  const current = enrolled.filter((e) => e.section.termId === termId).reduce((n, e) => n + e.section.course.credits, 0);
  const overloadsElsewhere = await c.overloadUse.count({ where: { studentId: profile.id, termId: { not: termId } } });
  return { profile, attempts, current, overloadsElsewhere };
}

// One trimester above 16 credits is one overload use (R10.1); going back to 16 or less gives it back.
async function syncOverload(tx: Tx, profileId: number, userId: number, termId: number) {
  const held = await tx.enrollment.findMany({ where: { userId, role: "STUDENT", status: "ACTIVE", section: { termId } }, select: { section: { select: { course: { select: { credits: true } } } } } });
  const total = held.reduce((n, e) => n + e.section.course.credits, 0);
  if (total > NORMAL_LIMIT) await tx.overloadUse.upsert({ where: { studentId_termId: { studentId: profileId, termId } }, create: { studentId: profileId, termId }, update: {} });
  else await tx.overloadUse.deleteMany({ where: { studentId: profileId, termId } });
}

type Change = { userId: number; sectionId: number; today: Date; actorId: number; reason?: string };
// A student changing their own registration passes actorId = userId. Anyone else is the admin or a HOD: the window is waived, a reason is needed and the change goes in the change log.
const forOthers = (i: Change) => i.actorId !== i.userId;
const needReason = (i: Change) => {
  if (forOthers(i) && !i.reason?.trim()) throw new Error("Give a reason.");
};

export async function registerStudent(i: Change) {
  needReason(i);
  return db.$transaction(async (tx) => {
    if (!(await tx.user.findUniqueOrThrow({ where: { id: i.userId } })).active) throw new Error("That student was removed.");
    const section = await tx.section.findUniqueOrThrow({ where: { id: i.sectionId }, include: { course: { include: { prerequisites: { include: { requires: true } } } }, term: { include: { registrationWindow: true } } } });
    const st = await studentState(tx, i.userId, section.termId);
    const seatsTaken = await tx.enrollment.count({ where: { sectionId: i.sectionId, role: "STUDENT", status: "ACTIVE" } });
    const error = registerError({
      today: i.today, term: section.term, window: section.term.registrationWindow, ignoreWindow: forOthers(i),
      courseId: section.courseId, credits: section.course.credits, current: st.current, overloadsElsewhere: st.overloadsElsewhere,
      attempts: st.attempts, prereqs: section.course.prerequisites.map((p) => ({ id: p.requires.id, code: p.requires.code })), seatsTaken, seatLimit: section.seatLimit,
    });
    if (error) throw new Error(error);
    const old = await tx.enrollment.findUnique({ where: { userId_sectionId_role: { userId: i.userId, sectionId: i.sectionId, role: "STUDENT" } } });
    const e = old ? await tx.enrollment.update({ where: { id: old.id }, data: { status: "ACTIVE" } }) : await tx.enrollment.create({ data: { userId: i.userId, sectionId: i.sectionId, role: "STUDENT" } });
    await tx.enrollmentChange.create({ data: { enrollmentId: e.id, actorId: i.actorId, oldStatus: old?.status ?? null, newStatus: "ACTIVE", reason: i.reason?.trim() || null } });
    if (forOthers(i)) await tx.changeLog.create({ data: { actorId: i.actorId, recordType: "enrollment", targetUserId: i.userId, sectionId: i.sectionId, oldValue: old ? "Dropped" : null, newValue: "Added", reason: i.reason!.trim() } });
    await syncOverload(tx, st.profile.id, i.userId, section.termId);
    return e;
  });
}

export async function dropStudent(i: Change) {
  needReason(i);
  return db.$transaction(async (tx) => {
    const section = await tx.section.findUniqueOrThrow({ where: { id: i.sectionId }, include: { term: { include: { registrationWindow: true } } } });
    const e = await tx.enrollment.findUnique({ where: { userId_sectionId_role: { userId: i.userId, sectionId: i.sectionId, role: "STUDENT" } } });
    if (!e || e.status !== "ACTIVE") throw new Error("You are not registered in this section.");
    if (!forOthers(i)) {
      const w = changesOpen(i.today, section.term, section.term.registrationWindow);
      if (!w.open) throw new Error(w.why);
    }
    const profile = await tx.studentProfile.findUniqueOrThrow({ where: { userId: i.userId } });
    await tx.enrollment.update({ where: { id: e.id }, data: { status: "DROPPED" } });
    await tx.enrollmentChange.create({ data: { enrollmentId: e.id, actorId: i.actorId, oldStatus: "ACTIVE", newStatus: "DROPPED", reason: i.reason?.trim() || null } });
    if (forOthers(i)) await tx.changeLog.create({ data: { actorId: i.actorId, recordType: "enrollment", targetUserId: i.userId, sectionId: i.sectionId, oldValue: "Added", newValue: "Dropped", reason: i.reason!.trim() } });
    await syncOverload(tx, profile.id, i.userId, section.termId);
  });
}

// The admin sets when registration is open for a term.
export async function setWindow(i: { termId: number; opensAt: Date; closesAt: Date; actorId: number }) {
  if (Number.isNaN(i.opensAt.getTime()) || Number.isNaN(i.closesAt.getTime())) throw new Error("Pick both dates.");
  if (i.closesAt < i.opensAt) throw new Error("The window must open before it closes.");
  const old = await db.registrationWindow.findUnique({ where: { termId: i.termId } });
  const label = (w: { opensAt: Date; closesAt: Date }) => `${fmtShortDate(w.opensAt)} to ${fmtShortDate(w.closesAt)}`;
  await db.$transaction([
    db.registrationWindow.upsert({ where: { termId: i.termId }, create: { termId: i.termId, opensAt: i.opensAt, closesAt: i.closesAt }, update: { opensAt: i.opensAt, closesAt: i.closesAt } }),
    db.changeLog.create({ data: { actorId: i.actorId, recordType: "registration_window", oldValue: old ? label(old) : null, newValue: label(i) } }),
  ]);
}

// Every section of the registration term, with what registering would do for this student.
export async function catalogue(userId: number, today: Date) {
  const term = await registrationTerm(today);
  if (!term) return [];
  const st = await studentState(db, userId, term.id);
  const programs = await db.studentProgram.findMany({ where: { studentId: st.profile.id }, orderBy: { position: "asc" } });
  const sections = await db.section.findMany({
    where: { termId: term.id, published: true },
    include: { course: { include: { discipline: true, tags: { include: { program: true } }, prerequisites: { include: { requires: true } } } }, slots: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] }, term: true },
    orderBy: { code: "asc" },
  });
  const ids = sections.map((s) => s.id);
  const seats = new Map<number, number>();
  const mine = new Set<number>();
  const teachers = new Map<number, string>();
  for (let k = 0; k < ids.length; k += 500) { // SQLite allows 999 bound variables per query
    const chunk = ids.slice(k, k + 500);
    for (const g of await db.enrollment.groupBy({ by: ["sectionId"], where: { sectionId: { in: chunk }, role: "STUDENT", status: "ACTIVE" }, _count: { _all: true } })) seats.set(g.sectionId, g._count._all);
    for (const e of await db.enrollment.findMany({ where: { sectionId: { in: chunk }, OR: [{ userId, role: "STUDENT", status: "ACTIVE" }, { role: "TEACHER" }] }, include: { user: { select: { name: true } } } })) {
      if (e.role === "TEACHER") teachers.set(e.sectionId, e.user.name);
      else mine.add(e.sectionId);
    }
  }
  return sections.map((s) => {
    const prereqs = s.course.prerequisites.map((p) => ({ id: p.requires.id, code: p.requires.code }));
    const taken = seats.get(s.id) ?? 0;
    const registered = mine.has(s.id);
    const unmet = prereqs.filter((p) => !st.attempts.some((a) => a.courseId === p.id && a.letter !== null && a.letter !== "E"));
    const blocked = registered ? null : registerError({
      today, term: s.term, window: term.registrationWindow, courseId: s.courseId, credits: s.course.credits, current: st.current, overloadsElsewhere: st.overloadsElsewhere,
      attempts: st.attempts, prereqs, seatsTaken: taken, seatLimit: s.seatLimit,
    });
    const first = programs.map((p) => s.course.tags.find((t) => t.programId === p.programId)).find(Boolean);
    return {
      sectionId: s.id, courseId: s.courseId, code: s.course.code, label: `${s.course.code}(${s.letter})`, name: courseName(s.course, s.letter, tagsOf(s.course)), credits: s.course.credits,
      discipline: s.course.discipline?.name ?? "", disciplineCode: s.course.discipline?.code ?? "", core: s.course.code.startsWith("KCCS"), tag: first?.tag ?? null,
      teacher: teachers.get(s.id) ?? "", slots: s.slots.map((x) => ({ day: x.dayOfWeek, dayName: DAY_NAMES[x.dayOfWeek], start: x.startTime, end: x.endTime, room: x.room })),
      seatLimit: s.seatLimit, seatsLeft: Math.max(0, s.seatLimit - taken), registered, prereqs: prereqs.map((p) => p.code), prereqsMet: unmet.length === 0, blocked,
    };
  });
}

// What the student holds for the registration term, and whether changes are open.
export async function registrationState(userId: number, today: Date) {
  const term = await registrationTerm(today);
  if (!term) return null;
  const st = await studentState(db, userId, term.id);
  const w = changesOpen(today, term, term.registrationWindow);
  return { term, open: w.open, why: w.why, current: st.current, overloadsElsewhere: st.overloadsElsewhere };
}
