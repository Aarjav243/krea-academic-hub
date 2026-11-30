// Krea's Canvas course name: `DATA206|COMP213(B) - Data Management (4-Credits) (R|E)` (intent.md section 6).
// tags: one R or E per program the course counts for, own discipline first.
export function courseName(c: { code: string; crossCode: string | null; title: string; credits: number }, letter: string, tags: ("R" | "E")[]) {
  const codes = c.crossCode ? `${c.code}|${c.crossCode}` : c.code;
  const suffix = tags.length ? ` (${tags.join("|")})` : "";
  return `${codes}(${letter}) - ${c.title} (${c.credits}-Credits)${suffix}`;
}

type Tagged = { disciplineId: number | null; tags: { tag: "R" | "E"; program: { kind: string; disciplineId: number | null } }[] };
// R / E tags for the majors a course counts for, its own discipline's major first.
export const tagsOf = (c: Tagged) =>
  c.tags
    .filter((t) => t.program.kind === "MAJOR")
    .sort((a, b) => Number(b.program.disciplineId === c.disciplineId) - Number(a.program.disciplineId === c.disciplineId))
    .map((t) => t.tag);
