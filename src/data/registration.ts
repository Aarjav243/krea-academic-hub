import { authorize } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { fmtShortDate, isoDay } from "@/lib/format";
import { catalogue, registrationState, registrationTerm } from "@/lib/registration-data";
import { NORMAL_LIMIT, OVERLOAD_LIMIT } from "@/lib/registration";

// The student's Registration screen: the next term's catalogue, what they hold, and whether changes are open.
export async function loadRegistration() {
  const actor = await authorize("register"); // students only
  const today = await getToday();
  const state = await registrationState(actor.id, today);
  if (!state) return null;
  const rows = await catalogue(actor.id, today);
  const w = state.term.registrationWindow;
  return {
    term: state.term.name, open: state.open, why: state.why, current: state.current, overloadsElsewhere: state.overloadsElsewhere, normalLimit: NORMAL_LIMIT, overloadLimit: OVERLOAD_LIMIT,
    window: w ? `${fmtShortDate(w.opensAt)} to ${fmtShortDate(w.closesAt)}` : "not set yet",
    rows, disciplines: [...new Map(rows.filter((r) => r.discipline).map((r) => [r.disciplineCode, r.discipline])).entries()].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

// The admin's registration page: the window for the term being registered, the sections, and the latest enrolment changes.
export async function loadRegistrationAdmin() {
  await authorize("registration.window");
  const today = await getToday();
  const term = await registrationTerm(today);
  if (!term) return null;
  const w = term.registrationWindow;
  const sections = await db.section.findMany({ where: { termId: term.id }, select: { code: true }, orderBy: { code: "asc" } });
  const logs = await db.changeLog.findMany({ where: { recordType: { in: ["enrollment", "registration_window"] } }, orderBy: { id: "desc" }, take: 15 });
  const ids = (k: "actorId" | "targetUserId") => [...new Set(logs.flatMap((l) => (l[k] ? [l[k] as number] : [])))];
  const users = new Map((await db.user.findMany({ where: { id: { in: [...ids("actorId"), ...ids("targetUserId")] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const secs = new Map((await db.section.findMany({ where: { id: { in: logs.flatMap((l) => (l.sectionId ? [l.sectionId] : [])) } }, select: { id: true, code: true } })).map((s) => [s.id, s.code]));
  return {
    termId: term.id, term: term.name, opens: w ? isoDay(w.opensAt) : "", closes: w ? isoDay(w.closesAt) : "", sections: sections.map((s) => s.code),
    recent: logs.map((l) => ({
      id: l.id, when: fmtShortDate(l.createdAt), by: users.get(l.actorId) ?? "", what: l.recordType === "registration_window" ? `Window: ${l.oldValue ? `${l.oldValue} → ` : ""}${l.newValue}` : `${l.newValue}: ${users.get(l.targetUserId ?? 0) ?? ""}, ${secs.get(l.sectionId ?? 0) ?? ""}`, reason: l.reason ?? "",
    })),
  };
}
