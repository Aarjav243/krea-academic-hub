import { notFound } from "next/navigation";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { rubricPoints } from "@/lib/rubrics";
import { listOutcomes } from "@/lib/outcomes-data";
import { toCriteria } from "@/lib/rubrics-data";

const withCriteria = { criteria: { orderBy: { position: "asc" as const } } };

// The rubric list is for staff. A student (or Student View) gets an empty, explained page.
export async function loadRubrics(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const isStaff = can(actor, "content.edit", target);
  const rows = isStaff ? await db.rubric.findMany({ where: { sectionId }, orderBy: { id: "desc" }, include: { ...withCriteria, assignments: { select: { id: true } }, _count: { select: { assessments: true } } } }) : [];
  return { sectionId, isStaff, items: rows.map((r) => ({ id: r.id, title: r.title, criteria: r.criteria.length, points: rubricPoints(toCriteria(r.criteria)), assignments: r.assignments.length, assessed: r._count.assessments })) };
}

export async function loadRubric(sectionId: number, id: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  if (!can(actor, "content.edit", target)) notFound();
  const r = await db.rubric.findFirst({ where: { id, sectionId }, include: { ...withCriteria, assignments: { select: { id: true, title: true }, orderBy: { id: "asc" } }, _count: { select: { assessments: true } } } });
  if (!r) notFound();
  const criteria = toCriteria(r.criteria);
  const outcomes = Object.fromEntries((await listOutcomes(sectionId)).map((o) => [o.id, o.title]));
  return { sectionId, id: r.id, title: r.title, criteria, outcomes, points: rubricPoints(criteria), assignments: r.assignments, assessed: r._count.assessments };
}

export async function loadRubricForm(sectionId: number, id: number | null) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  if (!can(actor, "content.edit", target)) notFound();
  const r = id ? await db.rubric.findFirst({ where: { id, sectionId }, include: withCriteria }) : null;
  if (id && !r) notFound();
  return { sectionId, id, outcomes: (await listOutcomes(sectionId)).map((o) => ({ id: o.id, title: o.title })), value: r ? { title: r.title, criteria: toCriteria(r.criteria) } : null };
}
