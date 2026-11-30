// Calendar events and Inbox conversations for every running course (tasks.md 3.15 and 3.16): a review session, a guest lecture in some
// courses, a welcome message from the teacher, and one chat between two classmates in Meera's course.
// No random numbers, so adding this never changes any other made-up data.
import { DEMO_TODAY, MEERA_ROLL, type Plan } from "./plan";

const DAY = 86_400_000;
const HOUR = 3_600_000;

export type InboxCalendarSeed = {
  events: { sectionId: number | null; ownerId: number | null; title: string; details: string; startsAt: Date; endsAt: Date; location: string }[];
  conversations: { id: number; subject: string; sectionId: number; createdAt: Date }[];
  members: { conversationId: number; userId: number; unread: boolean }[];
  messages: { conversationId: number; authorId: number; recipientIds: string; body: string; createdAt: Date }[];
};

export function buildInboxCalendar(plan: Plan): InboxCalendarSeed {
  const out: InboxCalendarSeed = { events: [], conversations: [], members: [], messages: [] };
  const meera = plan.profiles.find((p) => p.rollNo === MEERA_ROLL)!.userId;
  for (const s of plan.sections.filter((x) => x.termId === plan.currentTermId)) {
    const course = plan.courses.find((c) => c.id === s.courseId)!;
    const at = (days: number, hour: number) => new Date(DEMO_TODAY.getTime() + days * DAY + hour * HOUR);
    out.events.push({ sectionId: s.id, ownerId: s.teacherId, title: `${course.code} review session`, details: "Bring your questions. Optional.", startsAt: at(7, 16), endsAt: at(7, 17), location: "Seminar Room 2" });
    if (s.id % 2 === 0) out.events.push({ sectionId: s.id, ownerId: s.teacherId, title: `${course.code} guest lecture`, details: "A visiting speaker.", startsAt: at(14, 11), endsAt: at(14, 12), location: "Auditorium" });

    const welcome = { id: out.conversations.length + 1, subject: `Welcome to ${course.title}`, sectionId: s.id, createdAt: new Date(DEMO_TODAY.getTime() - 14 * DAY) };
    out.conversations.push(welcome);
    out.members.push({ conversationId: welcome.id, userId: s.teacherId, unread: false }, ...s.studentIds.map((userId) => ({ conversationId: welcome.id, userId, unread: true })));
    out.messages.push({ conversationId: welcome.id, authorId: s.teacherId, recipientIds: s.studentIds.join(","), body: `<p>Welcome to ${course.title}. Please read the syllabus before the next class and write to me here if you have questions.</p>`, createdAt: welcome.createdAt });

    const friend = s.code === "DATA202_SIASUG 2024-28_T7_A" && s.studentIds.includes(meera) ? s.studentIds.find((u) => u !== meera) : undefined;
    if (friend) {
      const chat = { id: out.conversations.length + 1, subject: "Notes from last class", sectionId: s.id, createdAt: new Date(DEMO_TODAY.getTime() - 3 * DAY) };
      out.conversations.push(chat);
      out.members.push({ conversationId: chat.id, userId: friend, unread: false }, { conversationId: chat.id, userId: meera, unread: true });
      out.messages.push(
        { conversationId: chat.id, authorId: friend, recipientIds: String(meera), body: "<p>Hi Meera, can I borrow your notes from last class? I was out sick.</p>", createdAt: chat.createdAt },
        { conversationId: chat.id, authorId: meera, recipientIds: String(friend), body: "<p>Of course. I will share them in the Files page tomorrow.</p>", createdAt: new Date(chat.createdAt.getTime() + 2 * HOUR) },
        { conversationId: chat.id, authorId: friend, recipientIds: String(meera), body: "<p>Thank you, that helps a lot.</p>", createdAt: new Date(chat.createdAt.getTime() + 3 * HOUR) },
      );
    }
  }
  const mine = plan.sections.find((x) => x.termId === plan.currentTermId && x.studentIds.includes(meera));
  if (mine) out.events.push({ sectionId: null, ownerId: meera, title: "Study group", details: "", startsAt: new Date(DEMO_TODAY.getTime() + 2 * DAY + 18 * HOUR), endsAt: new Date(DEMO_TODAY.getTime() + 2 * DAY + 19 * HOUR), location: "Library" });
  return out;
}
