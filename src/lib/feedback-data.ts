import { db } from "./db";
import { isoDay } from "./format";
import { QUESTIONS, summarize, validRating, type Answers } from "./feedback";
import { notify } from "./notify";

const isOpen = (opensAt: Date | null, today: Date) => !opensAt || opensAt <= today;

// A student sends feedback once. The answer is saved with no person on it; the "submitted" mark has the person but no answer; both go in together or not at all.
export async function submitFeedback(i: { userId: number; sectionId: number; today: Date; ratings: Answers; comment: string }) {
  const mine = await db.enrollment.findFirst({ where: { userId: i.userId, sectionId: i.sectionId, role: "STUDENT", status: "ACTIVE" } });
  if (!mine) throw new Error("You are not in this course.");
  const form = await db.feedbackForm.findUnique({ where: { sectionId: i.sectionId } });
  if (!form) throw new Error("This course has no feedback form.");
  if (!isOpen(form.opensAt, i.today)) throw new Error("Feedback is not open yet.");
  if (QUESTIONS.some((q) => !validRating(i.ratings[q.key]))) throw new Error("Answer every question with a number from 1 to 5.");
  if (await db.feedbackSubmitted.findUnique({ where: { userId_formId: { userId: i.userId, formId: form.id } } })) throw new Error("You have already sent feedback for this course.");
  const answers = Object.fromEntries(QUESTIONS.map((q) => [q.key, i.ratings[q.key]])) as Answers;
  await db.$transaction([
    db.feedbackSubmitted.create({ data: { userId: i.userId, formId: form.id } }),
    db.feedbackResponse.create({ data: { formId: form.id, ...answers, comment: i.comment.trim().slice(0, 1000) || null } }),
  ]);
}

// The student's forms that are open and not sent yet.
export async function openForms(userId: number, today: Date) {
  const forms = await db.feedbackForm.findMany({
    where: { section: { enrollments: { some: { userId, role: "STUDENT", status: "ACTIVE" } } }, submitted: { none: { userId } }, OR: [{ opensAt: null }, { opensAt: { lte: today } }] },
    include: { section: { include: { course: true } } },
    orderBy: { sectionId: "asc" },
  });
  return forms.map((f) => ({ formId: f.id, sectionId: f.sectionId, label: `${f.section.course.code}(${f.section.letter})`, title: f.section.course.title }));
}

// True when the section has students and every active student has a final grade.
export async function finalGradesSubmitted(sectionId: number) {
  const students = await db.enrollment.findMany({ where: { sectionId, role: "STUDENT", status: "ACTIVE" }, select: { id: true } });
  if (!students.length) return false;
  const graded = await db.finalGradeEntry.findMany({ where: { enrollmentId: { in: students.map((s) => s.id) } }, distinct: ["enrollmentId"], select: { enrollmentId: true } });
  return graded.length === students.length;
}

// Counts always; averages and comments only from 3 responses on.
export async function results(sectionId: number, rng?: () => number) {
  const rows = await db.feedbackResponse.findMany({ where: { form: { sectionId } }, select: { clarity: true, organisation: true, engagement: true, fairness: true, overall: true, comment: true } });
  return { count: rows.length, summary: summarize(rows, rng) };
}

// Lazy reminder: when a student opens the site, each open unsent form gets one bell notice (never a second).
export async function remind(userId: number, today: Date) {
  const forms = await openForms(userId, today);
  if (!forms.length) return;
  const link = (sectionId: number) => `/feedback?section=${sectionId}`;
  const have = await db.notification.findMany({ where: { userId, kind: "feedback_reminder" }, select: { link: true } });
  const seen = new Set(have.map((n) => n.link));
  await notify(forms.filter((f) => !seen.has(link(f.sectionId))).map((f) => ({ userId, kind: "feedback_reminder", title: `Course feedback is open for ${f.label}`, link: link(f.sectionId) })));
}

// Admin: make the feedback form of a section (one per section). `opensAt` null means open at once.
export async function createForm(i: { sectionId: number; opensAt: Date | null; actorId: number }) {
  if (!(await db.section.findUnique({ where: { id: i.sectionId }, select: { id: true } }))) throw new Error("No such section.");
  if (await db.feedbackForm.findUnique({ where: { sectionId: i.sectionId } })) throw new Error("This course already has a feedback form.");
  await db.$transaction([
    db.feedbackForm.create({ data: { sectionId: i.sectionId, opensAt: i.opensAt } }),
    db.changeLog.create({ data: { actorId: i.actorId, recordType: "feedback", sectionId: i.sectionId, newValue: `Feedback form created, opens ${i.opensAt ? isoDay(i.opensAt) : "at once"}` } }),
  ]);
}

// Admin: move the opening date of an existing form. Answers and "submitted" marks are not touched.
export async function setOpens(i: { sectionId: number; opensAt: Date | null; actorId: number }) {
  const form = await db.feedbackForm.findUnique({ where: { sectionId: i.sectionId } });
  if (!form) throw new Error("This course has no feedback form.");
  const show = (d: Date | null) => (d ? isoDay(d) : "at once");
  await db.$transaction([
    db.feedbackForm.update({ where: { id: form.id }, data: { opensAt: i.opensAt } }),
    db.changeLog.create({ data: { actorId: i.actorId, recordType: "feedback", sectionId: i.sectionId, oldValue: `Opens ${show(form.opensAt)}`, newValue: `Opens ${show(i.opensAt)}` } }),
  ]);
}
