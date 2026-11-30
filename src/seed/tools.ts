// Course tools demo rows (tasks.md 5.1-5.6): a chat room with a teacher message and a student reply in every running course, and in
// Meera's DATA202 (A) a shared project document with a classmate plus her own notes. Every running course also has a past live class with a
// recording, an upcoming one, two Drive files shared by the teacher, and a few made-up own Drive files for Meera and the first 3 students. No random numbers, so no other data moves.
import { DEMO_TODAY, MEERA_ROLL, type Plan } from "./plan";

const DAY = 86_400_000;
const HOUR = 3_600_000;

export function buildTools(plan: Plan) {
  const meera = plan.profiles.find((p) => p.rollNo === MEERA_ROLL)!.userId;
  const chat: { sectionId: number; authorId: number; body: string; createdAt: Date }[] = [];
  const collabs: { id: number; sectionId: number; title: string; body: string; createdById: number; updatedById: number; createdAt: Date; updatedAt: Date }[] = [];
  const members: { collaborationId: number; userId: number }[] = [];
  const notes: { sectionId: number; userId: number; body: string; updatedAt: Date }[] = [];
  const liveClasses: { sectionId: number; title: string; startsAt: Date; minutes: number; createdById: number; createdAt: Date }[] = [];
  const liveRecordings: { sectionId: number; title: string; recordedAt: Date; minutes: number }[] = [];
  const hasOwn = new Set<number>();
  const driveFiles: { sectionId: number | null; ownerId: number; name: string; kind: string; modifiedAt: Date }[] = [];
  for (const s of plan.sections.filter((x) => x.termId === plan.currentTermId)) {
    const at = (days: number, hours: number) => new Date(DEMO_TODAY.getTime() - days * DAY + hours * HOUR);
    chat.push({ sectionId: s.id, authorId: s.teacherId, body: "Welcome. Use this room for quick questions about the course. For anything private, write in the Inbox.", createdAt: at(10, 9) });
    if (s.studentIds[0]) chat.push({ sectionId: s.id, authorId: s.studentIds[0], body: "Is the reading for next week the one in Module 2?", createdAt: at(9, 15) });
    if (s.studentIds[0]) chat.push({ sectionId: s.id, authorId: s.teacherId, body: "Yes, Module 2 is enough. The rest is optional.", createdAt: at(9, 17) });
    liveClasses.push(
      { sectionId: s.id, title: "Week 3 live session", startsAt: at(7, 10), minutes: 60, createdById: s.teacherId, createdAt: at(12, 9) },
      { sectionId: s.id, title: "Revision session", startsAt: at(-5, 10), minutes: 90, createdById: s.teacherId, createdAt: at(3, 9) },
    );
    liveRecordings.push({ sectionId: s.id, title: "Week 3 live session", recordedAt: at(7, 11), minutes: 58 });
    driveFiles.push(
      { sectionId: s.id, ownerId: s.teacherId, name: "Course reading list", kind: "doc", modifiedAt: at(14, 9) },
      { sectionId: s.id, ownerId: s.teacherId, name: "Week 1 slides", kind: "slides", modifiedAt: at(13, 9) },
    );
    for (const [i, owner] of [meera, ...s.studentIds.slice(0, 3)].entries()) {
      if (!s.studentIds.includes(owner) || hasOwn.has(owner)) continue; // a person's own Drive is not course work, so make it once
      hasOwn.add(owner);
      driveFiles.push(
        { sectionId: null, ownerId: owner, name: "My essay draft", kind: "doc", modifiedAt: at(4 + i, 16) },
        { sectionId: null, ownerId: owner, name: "Data tracker", kind: "sheet", modifiedAt: at(6 + i, 14) },
      );
    }
    if (s.code === "DATA202_SIASUG 2024-28_T7_A" && s.studentIds.includes(meera)) {
      const friend = s.studentIds.find((u) => u !== meera)!;
      collabs.push({ id: 1, sectionId: s.id, title: "Project proposal draft", body: "<h2>Project proposal</h2><p>Question: what drives attendance in large classes?</p><ul><li>Data: class attendance counts</li><li>Method: simple trends</li></ul>", createdById: meera, updatedById: friend, createdAt: at(5, 10), updatedAt: at(2, 11) });
      members.push({ collaborationId: 1, userId: meera }, { collaborationId: 1, userId: friend });
      notes.push({ sectionId: s.id, userId: meera, body: "<p>Week 3: remember to ask about the project proposal deadline.</p>", updatedAt: at(3, 12) });
    }
  }
  return { chat, collabs, members, notes, liveClasses, liveRecordings, driveFiles };
}
