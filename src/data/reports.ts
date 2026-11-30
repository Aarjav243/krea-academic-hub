import type { Prisma } from "@/generated/prisma/client";
import { adminWho } from "@/lib/admin";
import { authorize, sectionTarget } from "@/lib/authorize";
import { loadAttendance } from "@/lib/attendance-data";
import { courseName, tagsOf } from "@/lib/course-name";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { can, type Actor } from "@/lib/permissions";

// Which sections this person's reports cover: admin all, HOD their discipline, staff their own sections.
export function sectionScope(actor: Actor, teachersOnly: boolean): Prisma.SectionWhereInput {
  if (actor.siteRoles.some((r) => r.kind === "ADMIN")) return {};
  const ors: Prisma.SectionWhereInput[] = [];
  const disciplines = actor.siteRoles.flatMap((r) => (r.kind === "HOD" && r.disciplineId != null ? [r.disciplineId] : []));
  if (disciplines.length) ors.push({ course: { disciplineId: { in: disciplines } } });
  const own = actor.enrollments.filter((e) => e.role === "TEACHER" || (!teachersOnly && e.role === "TA")).map((e) => e.sectionId);
  if (own.length) ors.push({ id: { in: own } });
  return ors.length ? { OR: ors } : { id: -1 };
}

// The Leave requests tab: admin, or a teacher of some course.
const canSeeLeave = (a: Actor) => a.siteRoles.some((r) => r.kind === "ADMIN") || a.enrollments.some((e) => e.role === "TEACHER");

const sectionInclude = { course: { include: { discipline: true, tags: { include: { program: true } } } }, term: true } as const;

// "Students below 75%": one row per student per current-term course where attendance is under 75.
export async function loadBelow75(filter: { discipline?: string; sectionId?: number }) {
  const page: Partial<Awaited<ReturnType<typeof below75>>> = await below75(await authorize("report.view"), filter);
  delete page.leaves;
  return page as Omit<Awaited<ReturnType<typeof below75>>, "leaves">;
}

// Same, plus the leave states worked out on the way, so the admin front page does not load attendance twice.
export async function loadBelow75WithLeave(filter: { discipline?: string; sectionId?: number }) {
  return below75(await authorize("report.view"), filter);
}

async function below75(actor: Actor, filter: { discipline?: string; sectionId?: number }) {
  const today = await getToday();
  const current: Prisma.SectionWhereInput = { AND: [sectionScope(actor, false), { term: { startDate: { lte: today }, endDate: { gte: today } } }] };
  const where: Prisma.SectionWhereInput = { AND: [current] };

  // A filter the person may not use is refused, not quietly ignored.
  if (filter.discipline) {
    const d = await db.discipline.findUnique({ where: { code: filter.discipline } });
    await authorize("report.view", { disciplineId: d?.id ?? -1 });
    (where.AND as Prisma.SectionWhereInput[]).push({ course: { disciplineId: d?.id ?? -1 } });
  }
  if (filter.sectionId) {
    await authorize("report.view", await sectionTarget(filter.sectionId));
    (where.AND as Prisma.SectionWhereInput[]).push({ id: filter.sectionId });
  }

  const all = await db.section.findMany({ where: current, include: sectionInclude });
  const sections = await db.section.findMany({ where, include: sectionInclude, orderBy: { code: "asc" } });
  const { sections: att, leaves } = await loadAttendance(sections.map((s) => s.id), today);

  const ids = new Set<number>();
  const found = sections.flatMap((s) => [...(att.get(s.id)?.byStudent ?? [])].map(([studentId, a]) => ({ s, studentId, a })));
  for (const f of found) if (!f.a.stats.eligible) ids.add(f.studentId);
  const users = await db.user.findMany({ where: { id: { in: [...ids] } }, select: { id: true, name: true, profile: { select: { rollNo: true } } } });
  const who = new Map(users.map((u) => [u.id, u]));

  const label = (s: (typeof sections)[number]) => courseName(s.course, s.letter, tagsOf(s.course));
  const rows = found
    .filter((f) => !f.a.stats.eligible)
    .map(({ s, studentId, a }) => ({
      key: `${s.id}:${studentId}`, studentId, sectionId: s.id, name: who.get(studentId)!.name, rollNo: who.get(studentId)!.profile?.rollNo ?? "",
      course: s.course.code, section: s.letter, discipline: s.course.discipline?.name ?? "", pct: a.stats.pct!, attended: a.stats.present + a.stats.leave, held: a.stats.held,
    }))
    .sort((x, y) => x.pct - y.pct);
  const summary = sections.map((s) => {
    const list = [...(att.get(s.id)?.byStudent.values() ?? [])];
    const pcts = list.flatMap((a) => (a.stats.pct === null ? [] : [a.stats.pct]));
    return {
      sectionId: s.id, name: label(s), students: list.length, held: att.get(s.id)?.sessions.length ?? 0,
      average: pcts.length ? Math.round((pcts.reduce((x, y) => x + y, 0) / pcts.length) * 10) / 10 : null, below: list.filter((a) => !a.stats.eligible).length,
    };
  });

  // Choices for the filters: only what this person may use.
  const isWide = actor.siteRoles.length > 0;
  const disciplines = isWide ? [...new Map(all.filter((s) => s.course.discipline).map((s) => [s.course.discipline!.code, s.course.discipline!.name])).entries()].sort() : [];
  return {
    leaves, rows, summary, canFilterByDiscipline: isWide, canSeeChangeLog: can(actor, "changelog.view", {}), canSeeLeave: canSeeLeave(actor), who: adminWho(actor),
    disciplines: disciplines.map(([code, name]) => ({ code, name })),
    sections: all.map((s) => ({ id: s.id, name: label(s) })).sort((a, b) => a.name.localeCompare(b.name)),
    selected: { discipline: filter.discipline ?? "", sectionId: filter.sectionId ?? null },
  };
}

const PAGE = 25;
export type ChangeLogFilter = { person?: string; course?: string; type?: string; from?: string; to?: string; page?: number };

// The change log, newest first. Admin sees everything, an HOD their discipline, a professor their own sections.
export async function loadChangeLog(f: ChangeLogFilter) {
  const actor = await authorize("changelog.view");
  const scope = sectionScope(actor, true);
  const isAdmin = actor.siteRoles.some((r) => r.kind === "ADMIN");
  const scoped = isAdmin ? null : (await db.section.findMany({ where: scope, select: { id: true } })).map((s) => s.id);

  const and: Prisma.ChangeLogWhereInput[] = [];
  if (scoped) and.push({ sectionId: { in: scoped } });
  if (f.course) {
    const sec = await db.section.findMany({ where: { course: { code: f.course.trim().toUpperCase() } }, select: { id: true } });
    and.push({ sectionId: { in: sec.map((s) => s.id) } });
  }
  if (f.type) and.push({ recordType: f.type });
  if (f.from) and.push({ createdAt: { gte: new Date(`${f.from}T00:00:00Z`) } });
  if (f.to) and.push({ createdAt: { lt: new Date(Date.parse(`${f.to}T00:00:00Z`) + 86_400_000) } });
  if (f.person?.trim()) {
    const people = await db.user.findMany({ where: { name: { contains: f.person.trim() } }, select: { id: true } });
    const ids = people.map((p) => p.id);
    and.push({ OR: [{ actorId: { in: ids } }, { targetUserId: { in: ids } }] });
  }
  const where: Prisma.ChangeLogWhereInput = { AND: and };
  const total = await db.changeLog.count({ where });
  const page = Math.min(Math.max(1, f.page ?? 1), Math.max(1, Math.ceil(total / PAGE)));
  const logs = await db.changeLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE, take: PAGE });

  const userIds = [...new Set(logs.flatMap((l) => [l.actorId, ...(l.targetUserId ? [l.targetUserId] : [])]))];
  const sectionIds = [...new Set(logs.flatMap((l) => (l.sectionId ? [l.sectionId] : [])))];
  const users = new Map((await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const secs = new Map((await db.section.findMany({ where: { id: { in: sectionIds } }, include: { course: true } })).map((s) => [s.id, `${s.course.code} ${s.letter}`]));
  const types = (await db.changeLog.findMany({ distinct: ["recordType"], select: { recordType: true } })).map((t) => t.recordType).sort();

  return {
    rows: logs.map((l) => ({
      id: l.id, when: fmtDateTime(l.createdAt), who: users.get(l.actorId) ?? "Unknown", student: l.targetUserId ? users.get(l.targetUserId) ?? "" : "",
      course: l.sectionId ? secs.get(l.sectionId) ?? "" : "", type: l.recordType, from: l.oldValue ?? "", to: l.newValue, reason: l.reason ?? "",
    })),
    total, page, pages: Math.max(1, Math.ceil(total / PAGE)), types, canSeeLeave: canSeeLeave(actor), who: adminWho(actor),
  };
}
