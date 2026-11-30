import { notFound } from "next/navigation";
import { demoNow } from "@/lib/assignment";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { moduleStates, type ItemType } from "@/lib/modules";
import { factsFor, markViewed, resolve, toP } from "@/lib/modules-data";
import { can } from "@/lib/permissions";

const ids = (s: string) => s.split(",").filter(Boolean).map(Number);

// The Modules tab. A student sees their own progress and locks; staff see everything plus the lists they pick from when adding items.
export async function loadModules(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const canEdit = can(actor, "content.edit", target);
  const now = demoNow(await getToday());
  const modules = await resolve(sectionId, !canEdit);
  const states = canEdit ? null : moduleStates(modules.map(toP), (await factsFor([actor.id], modules.flatMap((m) => m.items)))(actor.id), now);

  const out = {
    sectionId, canEdit, canViewProgress: can(actor, "report.view", target), now,
    modules: modules.map((m) => {
      const st = states?.get(m.id);
      return {
        id: m.id, name: m.name, published: m.published, unlockAt: m.unlockAt, requireSequential: m.requireSequential, prereqIds: ids(m.prereqIds),
        state: st?.state ?? null, reason: st?.reason ?? null,
        items: m.items.map((i) => ({
          id: i.id, type: i.type as ItemType, title: i.title, indent: i.indent, published: i.published, requirement: i.requirement, url: i.url,
          points: i.points, dueAt: i.dueAt, done: st?.items.get(i.id)?.done ?? false, locked: st?.items.get(i.id)?.locked ?? false,
        })),
      };
    }),
    picks: null as null | { assignment: Pick[]; quiz: Pick[]; page: Pick[]; discussion: Pick[]; staff: Pick[]; targets: { sectionId: number; label: string; modules: Pick[] }[] },
  };
  if (!canEdit) return out;

  const [assignment, quiz, page, discussion, staff] = await Promise.all([
    db.assignment.findMany({ where: { sectionId }, select: { id: true, title: true }, orderBy: { title: "asc" } }),
    db.quiz.findMany({ where: { sectionId }, select: { id: true, title: true }, orderBy: { title: "asc" } }),
    db.page.findMany({ where: { sectionId }, select: { id: true, title: true }, orderBy: { title: "asc" } }),
    db.discussion.findMany({ where: { sectionId }, select: { id: true, title: true }, orderBy: { title: "asc" } }),
    db.enrollment.findMany({ where: { sectionId, role: { in: ["TEACHER", "TA"] }, status: "ACTIVE", userId: { not: actor.id } }, include: { user: { select: { id: true, name: true } } } }),
  ]);
  // "Copy To": the courses this person teaches in the same term (and this one, even for an admin who teaches none).
  const here = await db.section.findUniqueOrThrow({ where: { id: sectionId }, select: { termId: true } });
  const mine = actor.enrollments.filter((e) => e.role !== "STUDENT").map((e) => e.sectionId);
  const sections = await db.section.findMany({
    where: { termId: here.termId, id: { in: [...new Set([...mine, sectionId])] } }, orderBy: { code: "asc" },
    include: { course: { select: { code: true } }, modules: { select: { id: true, name: true }, orderBy: { position: "asc" } } },
  });
  out.picks = {
    assignment, quiz, page, discussion,
    staff: staff.map((s) => ({ id: s.user.id, title: s.user.name })),
    targets: sections.map((s) => ({ sectionId: s.id, label: `${s.course.code} ${s.letter}`, modules: s.modules.map((m) => ({ id: m.id, title: m.name })) })),
  };
  return out;
}
type Pick = { id: number; title: string };

// Where clicking a module item leads. A student's click is recorded as "viewed"; a locked item sends them back to the list instead.
// An unpublished item is a 404 for a student, so the item list in the page is not the only thing hiding it.
export async function openModuleItem(sectionId: number, itemId: number): Promise<{ to: string } | null> {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const staff = can(actor, "content.edit", target);
  const base = `/courses/${sectionId}`;
  const item = await db.moduleItem.findFirst({ where: { id: itemId, module: { sectionId } }, include: { module: { include: { section: true } } } });
  if (!item || (!staff && (!item.published || !item.module.published))) return null;
  if (!staff && !item.module.section.published && actor.preview == null) return null; // same rule as loadCourse: students cannot reach an unpublished course

  if (!staff) {
    const now = demoNow(await getToday());
    const modules = await resolve(sectionId, true);
    const facts = (await factsFor([actor.id], modules.flatMap((m) => m.items)))(actor.id);
    if (moduleStates(modules.map(toP), facts, now).get(item.moduleId)?.items.get(itemId)?.locked) return { to: `${base}/modules?locked=${itemId}` };
    await markViewed(itemId, actor.id, now);
  }
  const ref = item.refId;
  switch (item.type) {
    case "assignment": return { to: `${base}/assignments/${ref}` };
    case "quiz": return { to: `${base}/quizzes/${ref}` };
    case "discussion": return { to: `${base}/discussions/${ref}` };
    case "file": return { to: `/files/${ref}` };
    case "page": return { to: `${base}/pages/${(await db.page.findUnique({ where: { id: ref ?? 0 }, select: { slug: true } }))?.slug ?? ""}` };
    case "link": return /^https?:\/\//i.test(item.url ?? "") ? { to: item.url! } : null;
    default: return { to: `${base}/modules` };
  }
}

// View Progress: every student against every module (staff, an HOD for their discipline).
export async function loadModuleProgress(sectionId: number) {
  const target = await sectionTarget(sectionId);
  await authorize("report.view", target);
  const now = demoNow(await getToday());
  const modules = (await resolve(sectionId, true)).filter((m) => m.published);
  const students = await db.enrollment.findMany({
    where: { sectionId, role: "STUDENT", status: "ACTIVE" },
    include: { user: { select: { id: true, name: true, profile: { select: { rollNo: true } } } } },
  });
  if (!modules.length && !students.length) notFound();
  const facts = await factsFor(students.map((s) => s.userId), modules.flatMap((m) => m.items));
  const rows = students.map((s) => {
    const st = moduleStates(modules.map(toP), facts(s.userId), now);
    return {
      id: s.userId, name: s.user.name, roll: s.user.profile?.rollNo ?? "",
      cells: modules.map((m) => {
        const x = st.get(m.id)!;
        const req = [...x.items.values()].filter((i) => i.required);
        return { state: x.state, done: req.filter((i) => i.done).length, total: req.length };
      }),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return { sectionId, modules: modules.map((m) => ({ id: m.id, name: m.name })), rows };
}
