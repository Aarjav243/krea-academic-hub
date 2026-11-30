import { db } from "./db";
import { validateOutcome, type OutcomeInput } from "./outcomes";

// The course's outcomes, oldest first, with how many rubric criteria point at each.
export async function listOutcomes(sectionId: number) {
  const rows = await db.outcome.findMany({ where: { sectionId }, orderBy: { id: "asc" } });
  const used = await db.rubricCriterion.groupBy({ by: ["outcomeId"], where: { outcomeId: { in: rows.map((x) => x.id) } }, _count: true });
  return rows.map((x) => ({ id: x.id, title: x.title, description: x.description, masteryPoints: x.masteryPoints, used: used.find((u) => u.outcomeId === x.id)?._count ?? 0 }));
}

export async function createOutcome(x: OutcomeInput & { sectionId: number; actorId: number }) {
  const problem = validateOutcome(x);
  if (problem) throw new Error(problem);
  const title = x.title.trim();
  const made = await db.outcome.create({ data: { sectionId: x.sectionId, title, description: x.description.trim(), masteryPoints: x.masteryPoints } });
  await db.changeLog.create({ data: { actorId: x.actorId, recordType: "outcome", sectionId: x.sectionId, newValue: title } });
  return made.id;
}

// Criteria that pointed at it keep their rubric; they just lose the link.
export async function deleteOutcome(x: { sectionId: number; id: number; actorId: number }) {
  const found = await db.outcome.findFirst({ where: { id: x.id, sectionId: x.sectionId } });
  if (!found) throw new Error("That outcome was not found in this course.");
  await db.$transaction([
    db.rubricCriterion.updateMany({ where: { outcomeId: found.id }, data: { outcomeId: null } }),
    db.outcome.delete({ where: { id: found.id } }),
    db.changeLog.create({ data: { actorId: x.actorId, recordType: "outcome", sectionId: x.sectionId, oldValue: found.title, newValue: "(deleted)" } }),
  ]);
}
