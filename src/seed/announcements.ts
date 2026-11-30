// Announcements and syllabus text for every running course (tasks.md 3.3 and 3.12): a welcome and a reminder from the teacher, and now and then a student reply.
// No random numbers, so adding this never changes any other made-up data.
import { DEMO_TODAY, type Plan } from "./plan";

const DAY = 86_400_000;

export type AnnouncementSeed = {
  announcements: { id: number; sectionId: number; title: string; bodyHtml: string; authorId: number; postAt: Date; commentsOn: boolean }[];
  replies: { announcementId: number; userId: number; bodyHtml: string; createdAt: Date }[];
  syllabi: { sectionId: number; html: string }[];
};

export function buildAnnouncements(plan: Plan): AnnouncementSeed {
  const out: AnnouncementSeed = { announcements: [], replies: [], syllabi: [] };
  for (const s of plan.sections.filter((x) => x.termId === plan.currentTermId)) {
    const course = plan.courses.find((c) => c.id === s.courseId)!;
    const add = (title: string, bodyHtml: string, daysAgo: number) => {
      const a = { id: out.announcements.length + 1, sectionId: s.id, title, bodyHtml, authorId: s.teacherId, postAt: new Date(DEMO_TODAY.getTime() - daysAgo * DAY), commentsOn: true };
      out.announcements.push(a);
      return a;
    };
    add(`Welcome to ${course.title}`, `<p>Welcome to ${course.title}. The syllabus and the Course Summary are on the Syllabus page. Please read them before the next class.</p>`, 14);
    const reminder = add("Reminder: keep up with the readings", "<p>Please finish the readings in the current module before the next class. Bring your questions.</p>", 2);
    const student = s.studentIds[0];
    if (s.id % 5 === 0 && student) out.replies.push({ announcementId: reminder.id, userId: student, bodyHtml: "<p>Thank you. Will the readings be covered in the quiz?</p>", createdAt: new Date(reminder.postAt.getTime() + 3_600_000) });
    out.syllabi.push({
      sectionId: s.id,
      html: `<h2>About this course</h2><p>${course.title} (${course.code}), ${course.credits} credits.</p><h2>How you will be graded</h2><p>Your grade comes from the assignments listed in the Course Summary below, plus attendance marks as set for this course.</p><h2>Attendance</h2><p>You need at least 75% attendance. Apply for leave early if you must miss class.</p>`,
    });
  }
  return out;
}
