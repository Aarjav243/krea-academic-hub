// Course feedback (tasks.md 4.6): a form for every running course and for last trimester's courses, with a few made-up answers.
// No random numbers, so adding this never changes any other made-up data. Meera has sent nothing, so her forms are open on the demo day.
import { DEMO_TODAY, MEERA_ROLL, type Plan } from "./plan";

const DAY = 86_400_000;
const COMMENTS = [
  "The examples in class made hard ideas easy to follow.",
  "Please share the slides before the class, not after.",
  "Group work was useful, but the groups were too big.",
  "Feedback on assignments came quickly and was specific.",
  "The pace was too fast in the middle weeks.",
  "I liked the discussions. More of them, please.",
  "The readings were long. A short guide for each would help.",
  "Office hours were helpful.",
];

export type FeedbackSeed = {
  forms: { id: number; sectionId: number; opensAt: Date }[];
  responses: { formId: number; clarity: number; organisation: number; engagement: number; fairness: number; overall: number; comment: string | null }[];
  submitted: { userId: number; formId: number }[];
};

// A rating from 1 to 5 that depends only on the section, the student's place in the class and the question.
const rate = (sectionId: number, i: number, q: number) => {
  const base = [2, 3, 3, 4, 4, 4, 5][(sectionId * 7 + i * 13 + q * 5) % 7];
  return Math.min(5, Math.max(1, base + (sectionId % 4 === 0 ? 1 : 0) - (sectionId % 11 === 0 ? 1 : 0)));
};

export function buildFeedback(plan: Plan): FeedbackSeed {
  const out: FeedbackSeed = { forms: [], responses: [], submitted: [] };
  const meera = plan.profiles.find((x) => x.rollNo === MEERA_ROLL)!.userId;
  const past = plan.terms.filter((t) => t.endDate < DEMO_TODAY).at(-1)!.id;
  for (const s of plan.sections.filter((x) => x.termId === plan.currentTermId || x.termId === past)) {
    const current = s.termId === plan.currentTermId;
    const form = { id: out.forms.length + 1, sectionId: s.id, opensAt: new Date(DEMO_TODAY.getTime() - (current ? 2 : 40) * DAY) };
    out.forms.push(form);
    const senders = s.studentIds.filter((u) => u !== meera || !current).slice(0, current ? 3 + (s.id % 4) : 8 + (s.id % 17));
    senders.forEach((userId, i) => {
      const [clarity, organisation, engagement, fairness, overall] = [0, 1, 2, 3, 4].map((q) => rate(s.id, i, q));
      out.responses.push({ formId: form.id, clarity, organisation, engagement, fairness, overall, comment: (s.id + i) % 3 === 0 ? COMMENTS[(s.id + i) % COMMENTS.length] : null });
      out.submitted.push({ userId, formId: form.id });
    });
  }
  return out;
}
