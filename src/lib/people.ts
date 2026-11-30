// People and Groups rules (tasks.md 3.10). Pure: no database.
export type Role = "TEACHER" | "TA" | "STUDENT";
export type Person = { id: number; name: string; role: Role; email: string };

export const ROLE_LABEL: Record<Role, string> = { TEACHER: "Teacher", TA: "TA", STUDENT: "Student" };
const RANK: Record<Role, number> = { TEACHER: 0, TA: 1, STUDENT: 2 };

export const sortPeople = <T extends { name: string; role: Role }>(rows: T[]) =>
  [...rows].sort((a, b) => RANK[a.role] - RANK[b.role] || a.name.localeCompare(b.name));

// The search box looks at the name only (an email is for staff to read, not to search).
export const filterPeople = <T extends { name: string; role: Role }>(rows: T[], q: string, role: Role | "all") =>
  rows.filter((p) => (role === "all" || p.role === role) && p.name.toLowerCase().includes(q.trim().toLowerCase()));

// Group.memberIds is a comma list of user ids.
export const parseMembers = (csv: string) => csv.split(",").map((s) => s.trim()).filter((s) => /^\d+$/.test(s)).map(Number);

// Returns nothing if the group is fine, otherwise throws a sentence for the teacher.
// `others` are the course's other groups (not the one being saved); `students` are the course's active students.
export function checkGroup(x: { id?: number; name: string; memberIds: number[]; others: { id: number; name: string; memberIds: number[] }[]; students: Set<number> }) {
  const name = x.name.trim();
  if (!name) throw new Error("Give the group a name.");
  if (x.others.some((g) => g.id !== x.id && g.name.trim().toLowerCase() === name.toLowerCase())) throw new Error("A group with that name already exists.");
  for (const m of new Set(x.memberIds)) {
    if (!x.students.has(m)) throw new Error("Only students of this course can be in a group.");
    if (x.others.some((g) => g.id !== x.id && g.memberIds.includes(m))) throw new Error("A student can be in only one group.");
  }
}
