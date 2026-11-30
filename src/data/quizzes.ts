import { notFound, redirect } from "next/navigation";
import { demoNow } from "@/lib/assignment";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { toCsv } from "@/lib/gradebook";
import { contentLocked } from "@/lib/modules-data";
import { can } from "@/lib/permissions";
import { answerText, attemptBlock, deadline, expand, keptScore, keyText, questionPoints, scoreAttempt, studentData, TYPE_NAME, whatStudentSees, type Q } from "@/lib/quizzes";
import { flatFor, previewQuestions, toQ } from "@/lib/quizzes-data";

const asMap = <T>(v: unknown) => (v && typeof v === "object" ? (v as Record<string, T>) : {});
const plain = (html: unknown) => String(html ?? "").replace(/<[^>]*>|&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const iso = (x: Date | null | undefined) => x?.toISOString() ?? "";
const survey = (t: string) => t === "survey";

// What the quiz settings form starts with, and gets back from the database.
const fieldsOf = (q: { title: string; bodyHtml: string; quizType: string; timeLimitMin: number | null; allowedAttempts: number; shuffleAnswers: boolean; scoringPolicy: string; showCorrect: string; oneAtATime: boolean; accessCode: string | null; dueAt: Date | null; availableFrom: Date | null; availableUntil: Date | null; published: boolean }) => ({
  title: q.title, bodyHtml: q.bodyHtml, quizType: q.quizType, timeLimitMin: q.timeLimitMin ? String(q.timeLimitMin) : "", allowedAttempts: String(q.allowedAttempts), shuffleAnswers: q.shuffleAnswers,
  scoringPolicy: q.scoringPolicy, showCorrect: q.showCorrect, oneAtATime: q.oneAtATime, accessCode: q.accessCode ?? "", dueAt: iso(q.dueAt), availableFrom: iso(q.availableFrom), availableUntil: iso(q.availableUntil), published: q.published,
});
export type QuizValue = ReturnType<typeof fieldsOf>;

// The quizzes list. A student sees published quizzes with their own attempts; staff see every quiz and how many students have handed in.
export async function loadQuizzes(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const isStaff = can(actor, "content.edit", target);
  const now = demoNow(await getToday());
  const rows = await db.quiz.findMany({
    where: { sectionId, ...(isStaff ? {} : { published: true }) }, orderBy: { id: "asc" },
    include: { questions: { select: { id: true } }, attempts: { where: isStaff ? {} : { userId: actor.id }, select: { userId: true, attempt: true, score: true, finishedAt: true } } },
  });
  const items = rows.map((q) => {
    const done = q.attempts.filter((a) => a.finishedAt);
    return {
      id: q.id, title: q.title, kind: q.kind as "classic" | "new", quizType: q.quizType, points: q.points, questions: q.questions.length, dueAt: q.dueAt, published: q.published, timeLimitMin: q.timeLimitMin,
      state: q.availableFrom && now < q.availableFrom ? "not_open" : q.availableUntil && now > q.availableUntil ? "closed" : "open",
      submitted: new Set(done.map((a) => a.userId)).size, kept: isStaff ? null : keptScore(done, q.scoringPolicy), used: isStaff ? 0 : q.attempts.length,
    };
  });
  return { sectionId, isStaff, items };
}

// Defaults for the "new quiz" form.
export async function loadNewQuiz(sectionId: number, kind: "classic" | "new") {
  await authorize("content.edit", await sectionTarget(sectionId));
  const blank = { title: "", bodyHtml: "", quizType: "graded", timeLimitMin: null, allowedAttempts: 1, shuffleAnswers: false, scoringPolicy: "highest", showCorrect: "after_attempt", oneAtATime: false, accessCode: null, dueAt: null, availableFrom: null, availableUntil: null, published: false };
  return { sectionId, id: null, kind, hasGrades: false, value: fieldsOf(blank) };
}

// A quiz's front page: the instructions, the rules, and for a student their attempts and a Take button.
export async function loadQuiz(sectionId: number, id: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const isStaff = can(actor, "content.edit", target);
  const now = demoNow(await getToday());
  const quiz = await db.quiz.findFirst({ where: { id, sectionId }, include: { questions: { select: { id: true } } } });
  if (!quiz || (!isStaff && !quiz.published)) notFound();
  if (!isStaff && (await contentLocked(sectionId, actor.id, now, "quiz", id))) redirect(`/courses/${sectionId}/modules`); // in a module that is not open yet
  const head = {
    sectionId, id: quiz.id, kind: quiz.kind as "classic" | "new", title: quiz.title, bodyHtml: quiz.bodyHtml, quizType: quiz.quizType, points: quiz.points, questions: quiz.questions.length, timeLimitMin: quiz.timeLimitMin,
    allowedAttempts: quiz.allowedAttempts, scoringPolicy: quiz.scoringPolicy, oneAtATime: quiz.oneAtATime, needsCode: !!quiz.accessCode, dueAt: quiz.dueAt, availableFrom: quiz.availableFrom, availableUntil: quiz.availableUntil,
    published: quiz.published, isStaff, preview: actor.preview != null, assignmentId: quiz.assignmentId,
  };
  if (isStaff) return { ...head, mine: null };

  const [attempts, extra] = await Promise.all([
    db.quizAttempt.findMany({ where: { quizId: id, userId: actor.id }, orderBy: { attempt: "asc" } }),
    db.quizAccommodation.findFirst({ where: { quizId: id, userId: actor.id } }),
  ]);
  const done = attempts.filter((a) => a.finishedAt);
  const open = attempts.find((a) => !a.finishedAt);
  const block = attemptBlock({ now, quiz: { ...quiz, accessCode: null }, used: attempts.length, extraAttempts: extra?.extraAttempts ?? 0, code: "", hasOpen: !!open });
  const showKey = whatStudentSees({ showCorrect: quiz.showCorrect, allowedAttempts: quiz.allowedAttempts, used: done.length, extraAttempts: extra?.extraAttempts ?? 0, now, availableUntil: quiz.availableUntil });
  return {
    ...head,
    mine: {
      hasOpen: !!open, blocked: head.preview ? "Student View is a preview. Quizzes cannot be taken here." : block, showKey, kept: survey(quiz.quizType) ? null : keptScore(done, quiz.scoringPolicy),
      attemptsLeft: quiz.allowedAttempts > 0 ? Math.max(0, quiz.allowedAttempts + (extra?.extraAttempts ?? 0) - attempts.length) : null,
      attempts: done.map((a) => ({ id: a.id, attempt: a.attempt, score: a.score, finishedAt: a.finishedAt! })),
    },
  };
}

// What a student needs to take the quiz: the questions without their answer keys, what was saved so far, and the seconds left.
export async function loadTake(sectionId: number, id: number) {
  const actor = await authorize("course.view", await sectionTarget(sectionId));
  const back = `/courses/${sectionId}/quizzes/${id}`;
  const quiz = await db.quiz.findFirst({ where: { id, sectionId, published: true } });
  if (!quiz) notFound();
  const attempt = actor.preview != null ? null : await db.quizAttempt.findFirst({ where: { quizId: id, userId: actor.id, finishedAt: null } });
  if (!attempt) redirect(back);
  const now = demoNow(await getToday());
  if (await contentLocked(sectionId, actor.id, now, "quiz", id)) redirect(`/courses/${sectionId}/modules`);
  const extra = await db.quizAccommodation.findFirst({ where: { quizId: id, userId: actor.id } });
  const ends = deadline({ startedAt: attempt.startedAt, timeLimitMin: quiz.timeLimitMin, extraTimeMin: extra?.extraTimeMin ?? 0, availableUntil: quiz.availableUntil });
  const flat = await flatFor(id, attempt.drawn);
  return {
    sectionId, quizId: id, attemptId: attempt.id as number | null, title: quiz.title, kind: quiz.kind as "classic" | "new", oneAtATime: quiz.oneAtATime, preview: false,
    secondsLeft: ends ? Math.max(0, Math.round((ends.getTime() - now.getTime()) / 1000)) : null, answers: asMap<unknown>(attempt.answers),
    questions: flat.map((q) => studentData(q, attempt.id + q.id, quiz.shuffleAnswers)),
  };
}

// The same screen for a teacher's trial run: the answers are marked but nothing is kept.
export async function loadQuizPreview(sectionId: number, id: number): Promise<Awaited<ReturnType<typeof loadTake>>> {
  await authorize("content.edit", await sectionTarget(sectionId));
  const { quiz, flat } = await previewQuestions(sectionId, id);
  return {
    sectionId, quizId: id, attemptId: null, title: quiz.title, kind: quiz.kind as "classic" | "new", oneAtATime: quiz.oneAtATime, preview: true, secondsLeft: null, answers: {},
    questions: flat.map((q) => studentData(q, q.id, quiz.shuffleAnswers)),
  };
}

// One finished attempt: the answers, the marks, and (when allowed) the answer key. A student sees only their own; a teacher can also change marks.
export async function loadAttempt(sectionId: number, quizId: number, attemptId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const isStaff = can(actor, "content.edit", target);
  const now = demoNow(await getToday());
  const a = await db.quizAttempt.findFirst({ where: { id: attemptId, quiz: { id: quizId, sectionId } }, include: { quiz: true } });
  if (!a || (!isStaff && (a.userId !== actor.id || !a.quiz.published))) notFound();
  if (!a.finishedAt && !isStaff) redirect(`/courses/${sectionId}/quizzes/${quizId}/take`);

  const [flat, who, others, extra] = await Promise.all([
    flatFor(quizId, a.drawn),
    db.user.findUniqueOrThrow({ where: { id: a.userId }, select: { name: true } }),
    db.quizAttempt.count({ where: { quizId, userId: a.userId, finishedAt: { not: null } } }),
    db.quizAccommodation.findFirst({ where: { quizId, userId: a.userId } }),
  ]);
  const answers = asMap<unknown>(a.answers), typed = asMap<number>(a.marks);
  const r = scoreAttempt(flat, answers, typed, a.fudge, a.id);
  const showKey = isStaff || whatStudentSees({ showCorrect: a.quiz.showCorrect, allowedAttempts: a.quiz.allowedAttempts, used: others, extraAttempts: extra?.extraAttempts ?? 0, now, availableUntil: a.quiz.availableUntil });
  return {
    sectionId, quizId, attemptId, title: a.quiz.title, kind: a.quiz.kind as "classic" | "new", student: who.name, attempt: a.attempt, isStaff, canGrade: can(actor, "grade.write", target),
    finished: !!a.finishedAt, finishedAt: a.finishedAt, quizType: a.quiz.quizType, points: a.quiz.points, score: a.score, fudge: a.fudge, showKey, graded: a.quiz.quizType === "graded" || a.quiz.quizType === "practice",
    rows: flat.map((q) => ({
      id: q.id, type: q.type, typeName: TYPE_NAME[q.type] ?? q.type, promptHtml: String(q.data.prompt ?? ""), points: questionPoints(q), answer: answerText(q, answers[q.id]),
      key: showKey ? keyText(q, a.id + q.id) : null, mark: r.marks[q.id] ?? null, typed: typed[q.id] != null,
    })),
  };
}

function label(q: Q, banks: Map<number, string>) {
  if (q.type === "group") return `Group: ${q.data.count} from ${banks.get(Number(q.data.bankId)) ?? "a deleted bank"}`;
  const text = plain(q.data.prompt);
  return text.length > 80 ? `${text.slice(0, 77)}...` : text || TYPE_NAME[q.type];
}

// Everything staff need to build and run a quiz: settings, questions, item banks, results, per-question numbers and accommodations.
export async function loadQuizEditor(sectionId: number, id: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("content.edit", target);
  const quiz = await db.quiz.findFirst({ where: { id, sectionId } });
  if (!quiz) notFound();

  const [rows, bankRows, attempts, enrolled, accommodations] = await Promise.all([
    db.quizQuestion.findMany({ where: { quizId: id }, orderBy: [{ position: "asc" }, { id: "asc" }] }),
    db.questionBank.findMany({ where: { sectionId }, orderBy: { title: "asc" }, include: { questions: { orderBy: [{ position: "asc" }, { id: "asc" }] } } }),
    db.quizAttempt.findMany({ where: { quizId: id }, orderBy: [{ userId: "asc" }, { attempt: "asc" }] }),
    db.enrollment.findMany({ where: { sectionId, role: "STUDENT", status: "ACTIVE" }, include: { user: { select: { id: true, name: true, profile: { select: { rollNo: true } } } } }, orderBy: { userId: "asc" } }),
    db.quizAccommodation.findMany({ where: { quizId: id } }),
  ]);
  const banks = new Map(bankRows.map((b) => [b.id, b.title]));
  const questions = rows.map(toQ);

  // Per question: how many answered and the average share of points, over every finished attempt.
  const tally = new Map<number, { n: number; sum: number; points: number }>();
  const bankQuestions = bankRows.flatMap((b) => b.questions.map(toQ)); // questions are loaded once, not once per attempt
  for (const a of attempts.filter((x) => x.finishedAt)) {
    const flat = expand(questions, bankQuestions, asMap(a.drawn));
    const r = scoreAttempt(flat, asMap(a.answers), asMap<number>(a.marks), a.fudge, a.id);
    for (const q of flat) {
      if (r.marks[q.id] == null) continue;
      const t = tally.get(q.id) ?? { n: 0, sum: 0, points: questionPoints(q) };
      t.n += 1; t.sum += r.marks[q.id]; tally.set(q.id, t);
    }
  }
  const stats = [...tally.entries()].map(([qid, t]) => {
    const q = [...questions, ...bankRows.flatMap((b) => b.questions.map(toQ))].find((x) => x.id === qid)!;
    return { id: qid, label: label(q, banks), type: q.type, typeName: TYPE_NAME[q.type], points: t.points, answered: t.n, avgPct: t.points ? Math.round((t.sum / t.n / t.points) * 100) : null };
  });

  const done = attempts.filter((a) => a.finishedAt);
  const scores = done.map((a) => a.score).filter((s): s is number => s != null);
  const students = enrolled.map((e) => {
    const mine = attempts.filter((a) => a.userId === e.userId), acc = accommodations.find((x) => x.userId === e.userId);
    return {
      id: e.userId, name: e.user.name, rollNo: e.user.profile?.rollNo ?? "", extraAttempts: acc?.extraAttempts ?? 0, extraTimeMin: acc?.extraTimeMin ?? 0,
      kept: survey(quiz.quizType) ? null : keptScore(mine.filter((a) => a.finishedAt), quiz.scoringPolicy), open: mine.some((a) => !a.finishedAt),
      attempts: mine.filter((a) => a.finishedAt).map((a) => ({ id: a.id, attempt: a.attempt, score: a.score, finishedAt: a.finishedAt! })),
    };
  });
  return {
    sectionId, id, kind: quiz.kind as "classic" | "new", title: quiz.title, quizType: quiz.quizType, points: quiz.points, published: quiz.published, canGrade: can(actor, "grade.write", target),
    hasAttempts: attempts.length > 0, hasGrades: quiz.assignmentId ? (await db.gradeEntry.count({ where: { submission: { assignmentId: quiz.assignmentId } } })) > 0 : false,
    value: fieldsOf(quiz), assignmentId: quiz.assignmentId,
    questions: questions.map((q) => ({ ...q, points: questionPoints(q), label: label(q, banks) })),
    banks: bankRows.map((b) => ({ id: b.id, title: b.title, questions: b.questions.map(toQ).map((q) => ({ ...q, label: label(q, banks) })) })),
    summary: { attempts: done.length, students: new Set(done.map((a) => a.userId)).size, mean: scores.length ? Math.round((scores.reduce((t, s) => t + s, 0) / scores.length) * 100) / 100 : null, high: scores.length ? Math.max(...scores) : null, low: scores.length ? Math.min(...scores) : null },
    stats, students,
  };
}

// The quiz results as a CSV file: one row per finished attempt, with each question's answer.
export async function exportQuizCsv(sectionId: number, id: number) {
  await authorize("grade.write", await sectionTarget(sectionId));
  const quiz = await db.quiz.findFirst({ where: { id, sectionId } });
  if (!quiz) notFound();
  const attempts = await db.quizAttempt.findMany({ where: { quizId: id, finishedAt: { not: null } }, orderBy: [{ userId: "asc" }, { attempt: "asc" }] });
  const people = await db.user.findMany({ where: { id: { in: attempts.map((a) => a.userId) } }, select: { id: true, name: true, profile: { select: { rollNo: true } } } });
  const questions = (await db.quizQuestion.findMany({ where: { quizId: id, type: { not: "group" } }, orderBy: [{ position: "asc" }, { id: "asc" }] })).map(toQ);
  const out: (string | number)[][] = [["Student", "Roll no", "Attempt", "Finished", "Score", ...questions.map((q, i) => `Q${i + 1}: ${plain(q.data.prompt).slice(0, 40)}`)]];
  for (const a of attempts) {
    const u = people.find((p) => p.id === a.userId), answers = asMap<unknown>(a.answers);
    out.push([u?.name ?? "", u?.profile?.rollNo ?? "", a.attempt, a.finishedAt!.toISOString(), a.score ?? "", ...questions.map((q) => answerText(q, answers[q.id]))]);
  }
  return { text: toCsv(out), name: `quiz-${id}-results.csv` };
}
