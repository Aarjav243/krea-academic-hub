// A practice quiz and a question bank for every running course (tasks.md 3.5 and 3.6): one practice quiz with two finished attempts.
// No random numbers, so adding this never changes any other made-up data. Practice quizzes have no assignment, so the gradebook story stays fixed.
import { DEMO_TODAY, type Plan } from "./plan";

const DAY = 86_400_000;

export type QuizSeed = {
  quizzes: { id: number; sectionId: number; title: string; kind: string; bodyHtml: string; points: number; allowedAttempts: number; published: boolean; quizType: string; scoringPolicy: string; showCorrect: string }[];
  questions: { id: number; quizId: number | null; bankId: number | null; position: number; type: string; points: number; data: object }[];
  banks: { id: number; sectionId: number; title: string }[];
  attempts: { id: number; quizId: number; userId: number; attempt: number; answers: object; score: number; startedAt: Date; finishedAt: Date }[];
};

export function buildQuizzes(plan: Plan): QuizSeed {
  const out: QuizSeed = { quizzes: [], questions: [], banks: [], attempts: [] };
  for (const s of plan.sections.filter((x) => x.termId === plan.currentTermId && x.studentIds.length >= 3)) {
    const course = plan.courses.find((c) => c.id === s.courseId)!;
    const [a, b] = s.studentIds;
    const quiz = { id: out.quizzes.length + 1, sectionId: s.id, title: "Practice quiz: warm-up", kind: "classic", bodyHtml: `<p>Two quick questions to warm up for ${course.title}. This quiz is not graded.</p>`, points: 3, allowedAttempts: 0, published: true, quizType: "practice", scoringPolicy: "highest", showCorrect: "after_attempt" };
    out.quizzes.push(quiz);
    const add = (quizId: number | null, bankId: number | null, position: number, type: string, points: number, data: object) => {
      const q = { id: out.questions.length + 1, quizId, bankId, position, type, points, data };
      out.questions.push(q);
      return q;
    };
    const mc = add(quiz.id, null, 0, "multiple_choice", 2, { prompt: "<p>Which of these is the best first step when you start a new topic?</p>", choices: ["Skip to the end", "Read the overview", "Ask for the answer"], correct: 1 });
    const tf = add(quiz.id, null, 1, "true_false", 1, { prompt: "<p>Practice makes the ideas easier to remember.</p>", correct: true });

    const bank = { id: out.banks.length + 1, sectionId: s.id, title: "Warm-up questions" };
    out.banks.push(bank);
    add(null, bank.id, 0, "multiple_choice", 1, { prompt: "<p>How many days are in a week?</p>", choices: ["Five", "Seven", "Ten"], correct: 1 });
    add(null, bank.id, 1, "short_answer", 1, { prompt: "<p>What colour do you get by mixing blue and yellow?</p>", answers: ["green"] });

    const finish = (userId: number, daysAgo: number, answers: Record<number, unknown>, score: number) => {
      const finishedAt = new Date(DEMO_TODAY.getTime() - daysAgo * DAY + 3_600_000);
      out.attempts.push({ id: out.attempts.length + 1, quizId: quiz.id, userId, attempt: 1, answers, score, startedAt: new Date(finishedAt.getTime() - 600_000), finishedAt });
    };
    finish(a, 4, { [mc.id]: 1, [tf.id]: true }, 3);
    finish(b, 3, { [mc.id]: 1, [tf.id]: false }, 2);
  }
  return out;
}
