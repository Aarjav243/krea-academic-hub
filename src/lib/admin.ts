import type { Actor } from "./permissions";

// Admin and HOD screens: pure checks for a new person, course, term and discipline. Each returns an error sentence, or null when fine.

export const NEW_USER_ROLES = ["STUDENT", "TEACHER", "TA"] as const;
export type NewUserRole = (typeof NEW_USER_ROLES)[number];
export const DEMO_DOMAIN = "demo.krea-hub.test";

export function checkNewUser(i: { name: string; email: string; role: NewUserRole }): string | null {
  if (!i.name.trim()) return "Give the person's name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email.trim())) return "That email address does not look right.";
  if (!NEW_USER_ROLES.includes(i.role)) return "Pick a role: student, professor or TA.";
  return null;
}

// asha.rao@demo.krea-hub.test; a second Asha Rao gets asha.rao2, and so on.
export function emailFor(name: string, taken: Set<string>): string {
  const words = name.toLowerCase().replace(/\b(dr|prof)\b\.?/g, "").split(/[^a-z]+/).filter(Boolean);
  const base = words.length > 1 ? `${words[0]}.${words[words.length - 1]}` : (words[0] ?? "user");
  for (let n = 1; ; n++) {
    const email = `${base}${n > 1 ? n : ""}@${DEMO_DOMAIN}`;
    if (!taken.has(email)) return email;
  }
}

// SIASUG2024-118: one more than the highest roll number of that batch.
export function nextRoll(batch: number, rolls: string[]): string {
  const top = Math.max(0, ...rolls.filter((r) => r.startsWith(`SIASUG${batch}-`)).map((r) => Number(r.split("-")[1])));
  return `SIASUG${batch}-${String(top + 1).padStart(3, "0")}`;
}

export function checkCourse(i: { code: string; title: string; credits: number; seatLimit: number }): string | null {
  if (!/^[A-Z]{3,5}\d{3}$/.test(i.code)) return "The course code is capital letters and three digits, like DATA310.";
  if (!i.title.trim()) return "Give the course a title.";
  if (!Number.isInteger(i.credits) || i.credits < 1 || i.credits > 8) return "Credits must be a whole number from 1 to 8.";
  if (!Number.isInteger(i.seatLimit) || i.seatLimit < 1 || i.seatLimit > 300) return "Seat limit must be a whole number from 1 to 300.";
  return null;
}

// DATA202_SIASUG 2024-28_T7_A (same pattern as the seed).
export const sectionCode = (courseCode: string, batch: number, trimester: number, letter: string) =>
  `${courseCode}_SIASUG ${batch}-${String((batch + 4) % 100).padStart(2, "0")}_T${trimester}_${letter}`;

export function checkTerm(i: { name: string; start: Date; end: Date }, others: { start: Date; end: Date }[]): string | null {
  if (!i.name.trim()) return "Give the term a name.";
  if (Number.isNaN(i.start.getTime()) || Number.isNaN(i.end.getTime())) return "Pick both dates.";
  if (i.end <= i.start) return "The term must start before it ends.";
  if (others.some((o) => i.start <= o.end && o.start <= i.end)) return "The dates overlap another term.";
  return null;
}

export function checkDiscipline(i: { code: string; name: string }): string | null {
  if (!/^[A-Z]{2,6}$/.test(i.code)) return "The discipline code is 2 to 6 capital letters, like LING.";
  if (!i.name.trim()) return "Give the discipline a name.";
  return null;
}

// Which admin-area tabs a person gets: admin all, HOD all but Terms, anyone else (professor, TA) only Reports.
export type Who = "admin" | "hod" | "staff";
export const adminWho = (a: Actor): Who => (a.siteRoles.some((r) => r.kind === "ADMIN") ? "admin" : a.siteRoles.some((r) => r.kind === "HOD") ? "hod" : "staff");
