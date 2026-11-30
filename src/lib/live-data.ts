import { db } from "./db";
import { classState, validateLive } from "./live";

export async function scheduleLive(x: { sectionId: number; actorId: number; title: string; startsAt: Date | null; minutes: number }) {
  const problem = validateLive(x);
  if (problem) throw new Error(problem);
  return (await db.liveClass.create({ data: { sectionId: x.sectionId, title: x.title.trim(), startsAt: x.startsAt!, minutes: x.minutes, createdById: x.actorId } })).id;
}

export async function cancelLive(x: { sectionId: number; id: number }) {
  const found = await db.liveClass.findFirst({ where: { id: x.id, sectionId: x.sectionId } });
  if (!found) throw new Error("That class was not found.");
  await db.liveClass.delete({ where: { id: found.id } });
}

// Coming up (and live now) soonest first; finished newest first; recordings newest first.
export async function listLive(sectionId: number, now: Date) {
  const [classes, recordings] = await Promise.all([
    db.liveClass.findMany({ where: { sectionId }, orderBy: { startsAt: "asc" } }),
    db.liveRecording.findMany({ where: { sectionId }, orderBy: { recordedAt: "desc" } }),
  ]);
  const rows = classes.map((c) => ({ id: c.id, title: c.title, startsAt: c.startsAt, minutes: c.minutes, state: classState(c.startsAt, c.minutes, now) }));
  return {
    coming: rows.filter((c) => c.state !== "over"),
    finished: rows.filter((c) => c.state === "over").reverse(),
    recordings: recordings.map((r) => ({ id: r.id, title: r.title, recordedAt: r.recordedAt, minutes: r.minutes })),
  };
}

// The fake room: the course staff as moderators, the visitor, and up to 8 classmates. null when the class is not in this course.
// ponytail: nobody is really connected; the list is the course roster, so it is the same every time.
export async function openRoom(sectionId: number, id: number, userId: number) {
  const c = await db.liveClass.findFirst({ where: { id, sectionId } });
  if (!c) return null;
  const enrolled = await db.enrollment.findMany({ where: { sectionId, status: "ACTIVE" }, include: { user: { select: { name: true } } }, orderBy: { userId: "asc" } });
  const person = (e: (typeof enrolled)[number], role: string) => ({ id: e.userId, name: e.user.name, role });
  const staff = enrolled.filter((e) => e.role !== "STUDENT" && e.userId !== userId).map((e) => person(e, "Moderator"));
  const me = enrolled.find((e) => e.userId === userId);
  const others = enrolled.filter((e) => e.role === "STUDENT" && e.userId !== userId).slice(0, 8).map((e) => person(e, "Viewer"));
  return { id: c.id, title: c.title, startsAt: c.startsAt, minutes: c.minutes, people: [...staff, ...(me ? [person(me, "You")] : []), ...others] };
}
