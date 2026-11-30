// Quiz writes (tasks.md 3.5 and 3.6). Callers have already checked who may do it (see src/actions/quizzes.ts).
// A graded quiz owns an Assignment row (submission type "quiz"), so SpeedGrader and the gradebook just work. Grades are only ever added (GradeEntry + ChangeLog).
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { noticeRows } from "./notify";
import { dropAssignment, hasGrades } from "./discussions-data";
import { contentLocked } from "./modules-data";
import { checkLength } from "./text-limits";
import {
  attemptBlock, CLASSIC_TYPES, deadline, expand, keptScore, keyText, NEW_TYPES, pickFromBank, questionPoints, scoreAttempt, totalPoints, TYPE_NAME, validateQuestion, validateQuiz, type Q,
} from "./quizzes";

export type QuizFields = {
  title: string; bodyHtml: string; quizType: string; timeLimitMin: number | null; allowedAttempts: number; shuffleAnswers: boolean; scoringPolicy: string; showCorrect: string;
  oneAtATime: boolean; accessCode: string | null; dueAt: Date | null; availableFrom: Date | null; availableUntil: Date | null; published: boolean;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const json = (v: unknown) => v as Prisma.InputJsonValue;
const asMap = <T>(v: unknown) => (v && typeof v === "object" ? (v as Record<string, T>) : {});
const GRADED = ["graded", "graded_survey"];

export const toQ = (r: { id: number; type: string; points: number; data: unknown }): Q => ({ id: r.id, type: r.type, points: r.points, data: asMap(r.data) });
const notFound = (what: string) => new Error(`That ${what} was not found in this course.`);
const findQuiz = async (sectionId: number, id: number) => (await db.quiz.findFirst({ where: { id, sectionId } })) ?? Promise.reject(notFound("quiz"));

// What a student really gets for an attempt: the quiz questions in order, with each group replaced by the bank questions drawn for it.
export async function flatFor(quizId: number, drawn: unknown) {
  const list = asMap<number[]>(drawn);
  const [qs, bank] = await Promise.all([
    db.quizQuestion.findMany({ where: { quizId }, orderBy: [{ position: "asc" }, { id: "asc" }] }),
    db.quizQuestion.findMany({ where: { id: { in: Object.values(list).flat() } } }),
  ]);
  return expand(qs.map(toQ), bank.map(toQ), list);
}

// Points of the quiz = its questions; the assignment follows.
async function syncPoints(quizId: number) {
  const qs = (await db.quizQuestion.findMany({ where: { quizId } })).map(toQ);
  const quiz = await db.quiz.update({ where: { id: quizId }, data: { points: totalPoints(qs) } });
  if (quiz.assignmentId) await db.assignment.update({ where: { id: quiz.assignmentId }, data: { points: quiz.points } });
}

export async function saveQuiz(x: { sectionId: number; id?: number; actorId: number; kind: "classic" | "new"; fields: QuizFields }) {
  const f = x.fields;
  const problem = validateQuiz(f);
  if (problem) throw new Error(problem);
  checkLength(f.title, f.bodyHtml);
  const before = x.id ? await findQuiz(x.sectionId, x.id) : null;
  const aid = before?.assignmentId ?? null;
  const graded = GRADED.includes(f.quizType);
  if (aid && !graded && (await hasGrades(aid))) throw new Error("This quiz already has grades, so it cannot be changed to a practice quiz or survey.");

  const data = {
    title: f.title.trim(), bodyHtml: f.bodyHtml, quizType: f.quizType, timeLimitMin: f.timeLimitMin, allowedAttempts: f.allowedAttempts, shuffleAnswers: f.shuffleAnswers, scoringPolicy: f.scoringPolicy,
    showCorrect: f.showCorrect, oneAtATime: f.oneAtATime, accessCode: f.accessCode?.trim() || null, dueAt: f.dueAt, availableFrom: f.availableFrom, availableUntil: f.availableUntil, published: f.published,
  };
  const saved = before ? await db.quiz.update({ where: { id: before.id }, data }) : await db.quiz.create({ data: { ...data, sectionId: x.sectionId, kind: x.kind } });
  if (!graded) {
    if (aid) await db.$transaction([...dropAssignment(aid), db.quiz.update({ where: { id: saved.id }, data: { assignmentId: null } })]);
    return saved;
  }
  const a = { title: data.title, bodyHtml: f.bodyHtml, points: saved.points, submissionTypes: "quiz", published: f.published, dueAt: f.dueAt, availableFrom: f.availableFrom, availableUntil: f.availableUntil, allowedAttempts: f.allowedAttempts || null };
  const assignment = aid ? await db.assignment.update({ where: { id: aid }, data: a }) : await db.assignment.create({ data: { ...a, sectionId: x.sectionId } });
  return aid ? saved : db.quiz.update({ where: { id: saved.id }, data: { assignmentId: assignment.id } });
}

export async function setQuizPublished(x: { sectionId: number; id: number; published: boolean }) {
  const q = await findQuiz(x.sectionId, x.id);
  await db.quiz.update({ where: { id: q.id }, data: { published: x.published } });
  if (q.assignmentId) await db.assignment.update({ where: { id: q.assignmentId }, data: { published: x.published } });
}

export async function deleteQuiz(x: { sectionId: number; id: number }) {
  const q = await findQuiz(x.sectionId, x.id);
  if (q.assignmentId && (await hasGrades(q.assignmentId))) throw new Error("This quiz already has grades, so it cannot be deleted.");
  await db.$transaction([
    db.quizAttempt.deleteMany({ where: { quizId: q.id } }), db.quizAccommodation.deleteMany({ where: { quizId: q.id } }), db.quizQuestion.deleteMany({ where: { quizId: q.id } }),
    db.quiz.delete({ where: { id: q.id } }), ...(q.assignmentId ? dropAssignment(q.assignmentId) : []),
  ]);
}

// ---- questions and item banks ----

async function ownerOf(sectionId: number, x: { quizId?: number; bankId?: number }) {
  if (x.bankId) return { bank: (await db.questionBank.findFirst({ where: { id: x.bankId, sectionId } })) ?? (await Promise.reject(notFound("item bank"))), quiz: null };
  return { quiz: await findQuiz(sectionId, x.quizId ?? 0), bank: null };
}

export async function saveQuestion(x: { sectionId: number; id?: number; quizId?: number; bankId?: number; actorId: number; type: string; points: number; data: Record<string, unknown> }) {
  const found = x.id ? await db.quizQuestion.findUnique({ where: { id: x.id } }) : null;
  if (x.id && !found) throw notFound("question");
  const { quiz, bank } = await ownerOf(x.sectionId, found ? { quizId: found.quizId ?? undefined, bankId: found.bankId ?? undefined } : x);
  if (bank && ["stimulus", "text_only", "group"].includes(x.type)) throw new Error("A bank holds single questions only.");
  if (!bank && x.type !== "group" && !(quiz!.kind === "new" ? NEW_TYPES : CLASSIC_TYPES).includes(x.type)) throw new Error(`${TYPE_NAME[x.type] ?? x.type} is not in ${quiz!.kind === "new" ? "New" : "Classic"} Quizzes.`);
  const draft: Q = { id: x.id ?? 0, type: x.type, points: x.points, data: x.data };
  const problem = validateQuestion(draft);
  if (problem) throw new Error(problem);
  if (x.type === "group" && !(await db.questionBank.findFirst({ where: { id: Number(x.data.bankId), sectionId: x.sectionId } }))) throw notFound("item bank");

  const points = x.type === "stimulus" || x.type === "group" || x.type === "text_only" ? questionPoints(draft) : x.points;
  const row = found
    ? await db.quizQuestion.update({ where: { id: found.id }, data: { points, data: json(x.data) } })
    : await db.quizQuestion.create({
        data: {
          quizId: quiz?.id ?? null, bankId: bank?.id ?? null, type: x.type, points, data: json(x.data),
          position: ((await db.quizQuestion.aggregate({ where: quiz ? { quizId: quiz.id } : { bankId: bank!.id }, _max: { position: true } }))._max.position ?? -1) + 1,
        },
      });
  if (quiz) await syncPoints(quiz.id);
  return row;
}

async function questionIn(sectionId: number, id: number) {
  const q = await db.quizQuestion.findUnique({ where: { id }, include: { quiz: true, bank: true } });
  if (!q || (q.quiz ? q.quiz.sectionId : q.bank?.sectionId) !== sectionId) throw notFound("question");
  return q;
}

export async function deleteQuestion(x: { sectionId: number; id: number }) {
  const q = await questionIn(x.sectionId, x.id);
  if (q.quizId && (await db.quizAttempt.count({ where: { quizId: q.quizId } }))) throw new Error("Students have already taken this quiz, so its questions cannot be deleted.");
  if (q.bankId && (await bankQuestionDrawn(x.sectionId)).has(q.id)) throw new Error("This question was already given to students in a quiz, so it cannot be deleted.");
  await db.quizQuestion.delete({ where: { id: q.id } });
  if (q.quizId) await syncPoints(q.quizId);
}

// Move a question up (-1) or down (+1) by swapping places with its neighbour.
export async function moveQuestion(x: { sectionId: number; id: number; dir: -1 | 1 }) {
  const q = await questionIn(x.sectionId, x.id);
  const all = await db.quizQuestion.findMany({ where: q.quizId ? { quizId: q.quizId } : { bankId: q.bankId }, orderBy: [{ position: "asc" }, { id: "asc" }] });
  const at = all.findIndex((r) => r.id === q.id), to = at + x.dir;
  if (to < 0 || to >= all.length) return;
  const order = all.map((r) => r.id);
  [order[at], order[to]] = [order[to], order[at]];
  await db.$transaction(order.map((id, position) => db.quizQuestion.update({ where: { id }, data: { position } })));
}

export async function saveBank(x: { sectionId: number; id?: number; actorId: number; title: string }) {
  if (!x.title.trim()) throw new Error("Give the item bank a title.");
  if (x.id) { await ownerOf(x.sectionId, { bankId: x.id }); return db.questionBank.update({ where: { id: x.id }, data: { title: x.title.trim() } }); }
  return db.questionBank.create({ data: { sectionId: x.sectionId, title: x.title.trim() } });
}

// Ids of bank questions that were ever drawn into an attempt in this course.
const bankQuestionDrawn = async (sectionId: number) =>
  new Set((await db.quizAttempt.findMany({ where: { quiz: { sectionId } }, select: { drawn: true } })).flatMap((a) => Object.values(asMap<number[]>(a.drawn)).flat()));

export async function deleteBank(x: { sectionId: number; id: number; actorId: number }) {
  await ownerOf(x.sectionId, { bankId: x.id });
  const groups = await db.quizQuestion.findMany({ where: { type: "group", quiz: { sectionId: x.sectionId } } });
  if (groups.some((g) => asMap(g.data).bankId === x.id)) throw new Error("This bank is used by a quiz group, so it cannot be deleted.");
  const mine = new Set((await db.quizQuestion.findMany({ where: { bankId: x.id }, select: { id: true } })).map((r) => r.id));
  if ([...(await bankQuestionDrawn(x.sectionId))].some((id) => mine.has(id))) throw new Error("This bank was used in a quiz, so it cannot be deleted.");
  await db.$transaction([db.quizQuestion.deleteMany({ where: { bankId: x.id } }), db.questionBank.delete({ where: { id: x.id } })]);
}

// ---- taking a quiz ----

async function student(sectionId: number, userId: number) {
  if (!(await db.enrollment.count({ where: { sectionId, userId, role: "STUDENT", status: "ACTIVE" } }))) throw new Error("Only students can take a quiz. You are not in this course as a student.");
}
const accommodation = (quizId: number, userId: number) => db.quizAccommodation.findFirst({ where: { quizId, userId } });

// Score of an attempt from what it holds. null while a person still has to mark something (a survey has no score; a graded survey gives full points).
async function scoreOf(quiz: { id: number; quizType: string; points: number }, a: { id: number; answers: unknown; marks: unknown; fudge: number; drawn: unknown }) {
  if (quiz.quizType === "survey") return null;
  if (quiz.quizType === "graded_survey") return quiz.points;
  const r = scoreAttempt(await flatFor(quiz.id, a.drawn), asMap(a.answers), asMap<number>(a.marks), a.fudge, a.id);
  return r.pending.length ? null : r.score;
}

// Keeps the gradebook in step with the finished attempts: the kept score is written as a new grade row when it changed.
async function recordGrade(quiz: { id: number; title: string; assignmentId: number | null; scoringPolicy: string; sectionId: number }, userId: number, actorId: number, now: Date, reason: string) {
  if (!quiz.assignmentId) return;
  const attempts = await db.quizAttempt.findMany({ where: { quizId: quiz.id, userId, finishedAt: { not: null } }, orderBy: { attempt: "asc" } });
  const sub = await db.submission.upsert({ where: { assignmentId_userId: { assignmentId: quiz.assignmentId, userId } }, update: {}, create: { assignmentId: quiz.assignmentId, userId, status: "submitted", submittedAt: now } });
  const have = new Set((await db.submissionAttempt.findMany({ where: { submissionId: sub.id }, select: { attempt: true } })).map((r) => r.attempt));
  const missing = attempts.filter((a) => !have.has(a.attempt));
  if (missing.length) await db.submissionAttempt.createMany({ data: missing.map((a) => ({ submissionId: sub.id, attempt: a.attempt, bodyText: `Quiz attempt ${a.attempt}`, createdAt: a.finishedAt! })) });

  const kept = keptScore(attempts.map((a) => ({ attempt: a.attempt, score: a.score })), quiz.scoringPolicy);
  const last = await db.gradeEntry.findFirst({ where: { submissionId: sub.id }, orderBy: { id: "desc" } });
  if (kept == null || (last?.score != null && round2(last.score) === round2(kept))) return;
  const label = (v: number | null | undefined) => (v == null ? null : `${quiz.title}: ${v}`);
  const notices = actorId !== userId ? await noticeRows([{ userId, kind: "graded", title: `${last ? "Grade changed" : "Graded"}: ${quiz.title}`, link: `/courses/${quiz.sectionId}/quizzes/${quiz.id}` }]) : [];
  await db.$transaction([
    db.gradeEntry.create({ data: { submissionId: sub.id, score: round2(kept), graderId: actorId } }),
    db.changeLog.create({ data: { actorId, recordType: "grade", targetUserId: userId, sectionId: quiz.sectionId, oldValue: label(last?.score), newValue: label(round2(kept))!, reason } }),
    db.submission.update({ where: { id: sub.id }, data: { status: "graded", submittedAt: sub.submittedAt ?? now } }),
    db.notification.createMany({ data: notices }),
  ]);
}

type AttemptRow = NonNullable<Awaited<ReturnType<typeof db.quizAttempt.findFirst>>>;

async function complete(a: AttemptRow, quiz: Awaited<ReturnType<typeof findQuiz>>, answers: Record<string, unknown>, finishedAt: Date) {
  const merged = { ...a, answers };
  const done = await db.quizAttempt.update({ where: { id: a.id }, data: { answers: json(answers), score: await scoreOf(quiz, merged), finishedAt } });
  await recordGrade(quiz, a.userId, a.userId, finishedAt, "Quiz marked automatically");
  return done;
}

const attemptEnds = async (a: AttemptRow, quiz: Awaited<ReturnType<typeof findQuiz>>) =>
  deadline({ startedAt: a.startedAt, timeLimitMin: quiz.timeLimitMin, extraTimeMin: (await accommodation(quiz.id, a.userId))?.extraTimeMin ?? 0, availableUntil: quiz.availableUntil });

const drawSeed = (quizId: number, userId: number, attempt: number) => quizId * 1009 + userId * 31 + attempt;

// Start a new attempt, or resume the one in progress. An attempt that ran out of time is finished first, with the answers it had.
export async function startAttempt(x: { sectionId: number; quizId: number; userId: number; code: string; now: Date }) {
  const quiz = await findQuiz(x.sectionId, x.quizId);
  if (!quiz.published) throw notFound("quiz");
  await student(x.sectionId, x.userId);
  if (await contentLocked(x.sectionId, x.userId, x.now, "quiz", quiz.id)) throw new Error("This quiz is locked: it is in a module that is not open for you yet.");
  let attempts = await db.quizAttempt.findMany({ where: { quizId: quiz.id, userId: x.userId }, orderBy: { attempt: "asc" } });
  const open = attempts.find((a) => !a.finishedAt);
  if (open) {
    const ends = await attemptEnds(open, quiz);
    if (!ends || x.now <= ends) return open;
    await complete(open, quiz, asMap(open.answers), ends);
    attempts = await db.quizAttempt.findMany({ where: { quizId: quiz.id, userId: x.userId }, orderBy: { attempt: "asc" } });
  }
  const extra = (await accommodation(quiz.id, x.userId))?.extraAttempts ?? 0;
  const block = attemptBlock({ now: x.now, quiz, used: attempts.length, extraAttempts: extra, code: x.code, hasOpen: false });
  if (block) throw new Error(block);

  const attempt = (attempts.at(-1)?.attempt ?? 0) + 1;
  const drawn = await drawGroups(quiz.id, drawSeed(quiz.id, x.userId, attempt));
  return db.quizAttempt.create({ data: { quizId: quiz.id, userId: x.userId, attempt, answers: {}, drawn: json(drawn), startedAt: x.now } });
}

// For every group question: which bank questions it gives this time.
async function drawGroups(quizId: number, seed: number) {
  const drawn: Record<number, number[]> = {};
  for (const g of await db.quizQuestion.findMany({ where: { quizId, type: "group" } })) {
    const d = asMap(g.data);
    const ids = (await db.quizQuestion.findMany({ where: { bankId: Number(d.bankId) }, select: { id: true }, orderBy: { id: "asc" } })).map((r) => r.id);
    drawn[g.id] = pickFromBank(ids, Number(d.count), seed + g.id);
  }
  return drawn;
}

// Preview (staff trial run): the same questions every time, and nothing is saved. Question seeds are the question ids, as for an attempt with id 0.
export async function previewQuestions(sectionId: number, quizId: number) {
  const quiz = await findQuiz(sectionId, quizId);
  return { quiz, flat: await flatFor(quiz.id, await drawGroups(quiz.id, 0)) };
}
export async function previewResult(x: { sectionId: number; quizId: number; answers: Record<string, unknown> }) {
  const { flat } = await previewQuestions(x.sectionId, x.quizId);
  const r = scoreAttempt(flat, x.answers, {}, 0, 0);
  return { score: r.score, total: totalPoints(flat), pending: r.pending.length, rows: flat.map((q) => ({ id: q.id, mark: r.marks[q.id] ?? null, points: questionPoints(q), key: keyText(q, q.id) })) };
}

async function ownAttempt(sectionId: number, attemptId: number, userId: number) {
  const a = await db.quizAttempt.findUnique({ where: { id: attemptId }, include: { quiz: true } });
  if (!a || a.quiz.sectionId !== sectionId || a.userId !== userId) throw new Error("That attempt was not found.");
  if (a.finishedAt) throw new Error("This attempt is already finished.");
  return { a, quiz: a.quiz };
}

// Save answers while taking the quiz. Past the time limit the attempt is finished with what was already saved.
export async function saveAnswers(x: { sectionId: number; attemptId: number; userId: number; answers: Record<string, unknown>; now: Date }) {
  const { a, quiz } = await ownAttempt(x.sectionId, x.attemptId, x.userId);
  const ends = await attemptEnds(a, quiz);
  if (ends && x.now > ends) { await complete(a, quiz, asMap(a.answers), ends); throw new Error("Time is up. Your saved answers were submitted."); }
  await db.quizAttempt.update({ where: { id: a.id }, data: { answers: json({ ...asMap(a.answers), ...x.answers }) } });
}

// Hand in. Answers sent after the time limit are ignored; the attempt counts with what was saved in time.
export async function finishAttempt(x: { sectionId: number; attemptId: number; userId: number; answers: Record<string, unknown>; now: Date }) {
  const { a, quiz } = await ownAttempt(x.sectionId, x.attemptId, x.userId);
  const ends = await attemptEnds(a, quiz);
  const late = ends != null && x.now > new Date(ends.getTime() + 60_000);
  return complete(a, quiz, late ? asMap(a.answers) : { ...asMap(a.answers), ...x.answers }, ends && x.now > ends ? ends : x.now);
}

// ---- marking by a teacher ----

async function finishedAttempt(sectionId: number, attemptId: number) {
  const a = await db.quizAttempt.findUnique({ where: { id: attemptId }, include: { quiz: true } });
  if (!a || a.quiz.sectionId !== sectionId) throw new Error("That attempt was not found.");
  if (!a.finishedAt) throw new Error("This attempt is not finished yet.");
  return { a, quiz: a.quiz };
}

// Teacher marks for questions a person has to mark (or any question), and fudge points. Changes the score and writes a new grade row.
export async function gradeAttempt(x: { sectionId: number; attemptId: number; graderId: number; marks: Record<string, number>; fudge: number; now: Date; reason?: string }) {
  const { a, quiz } = await finishedAttempt(x.sectionId, x.attemptId);
  if (!Number.isFinite(x.fudge)) throw new Error("Fudge points must be a number.");
  const flat = await flatFor(quiz.id, a.drawn);
  for (const [id, m] of Object.entries(x.marks)) {
    const q = flat.find((k) => k.id === Number(id));
    if (!q) throw new Error("That question is not part of this attempt.");
    if (!(m >= 0 && m <= questionPoints(q))) throw new Error(`The mark for a question must be between 0 and ${questionPoints(q)} points.`);
  }
  const marks = { ...asMap<number>(a.marks), ...x.marks };
  const next = { ...a, marks, fudge: x.fudge };
  await db.quizAttempt.update({ where: { id: a.id }, data: { marks: json(marks), fudge: x.fudge, score: await scoreOf(quiz, next) } });
  await recordGrade(quiz, a.userId, x.graderId, x.now, x.reason?.trim() || "Quiz marks changed by teacher");
}

// Regrade one question for every finished attempt: "full_credit" gives everyone its points; "rescore" marks by the answer key as it is now.
export async function regrade(x: { sectionId: number; quizId: number; questionId: number; mode: "full_credit" | "rescore"; graderId: number; now: Date }) {
  const quiz = await findQuiz(x.sectionId, x.quizId);
  const attempts = await db.quizAttempt.findMany({ where: { quizId: quiz.id, finishedAt: { not: null } } });
  const q = await db.quizQuestion.findUnique({ where: { id: x.questionId } });
  const inQuiz = q?.quizId === quiz.id || (q?.bankId != null && attempts.some((a) => Object.values(asMap<number[]>(a.drawn)).flat().includes(q.id)));
  if (!q || !inQuiz) throw new Error("That question was not found in this quiz.");
  await db.quizQuestion.update({ where: { id: q.id }, data: { data: json({ ...asMap(q.data), creditAll: x.mode === "full_credit" }) } });
  for (const a of attempts) await db.quizAttempt.update({ where: { id: a.id }, data: { score: await scoreOf(quiz, a) } });
  for (const userId of new Set(attempts.map((a) => a.userId))) await recordGrade(quiz, userId, x.graderId, x.now, x.mode === "full_credit" ? "Regrade: full credit for a question" : "Regrade: scored again by the answer key");
  return { attempts: attempts.length };
}

// One-off repair after a marking fix: marks every finished attempt again and, where the score changed, saves it and adds a new grade row (history stays).
// An attempt that still needs a person to mark it (score would be null) is left alone.
export async function rescoreFinishedAttempts(x: { actorId: number; now: Date }) {
  const attempts = await db.quizAttempt.findMany({ where: { finishedAt: { not: null } }, include: { quiz: true } });
  const changed = new Map<string, { quiz: (typeof attempts)[number]["quiz"]; userId: number }>();
  for (const a of attempts) {
    const score = await scoreOf(a.quiz, a);
    if (score == null || (a.score != null && round2(a.score) === round2(score))) continue;
    await db.quizAttempt.update({ where: { id: a.id }, data: { score } });
    changed.set(`${a.quizId}:${a.userId}`, { quiz: a.quiz, userId: a.userId });
  }
  for (const { quiz, userId } of changed.values()) await recordGrade(quiz, userId, x.actorId, x.now, "Quiz score corrected (repeated picks no longer earn extra points)");
  return { changed: [...changed.values()].length };
}

// Moderate: more attempts or more time for one student. One row per student.
export async function saveAccommodation(x: { sectionId: number; quizId: number; userId: number; extraAttempts: number; extraTimeMin: number; actorId: number }) {
  const quiz = await findQuiz(x.sectionId, x.quizId);
  await student(x.sectionId, x.userId).catch(() => Promise.reject(new Error("That person is not a student in this course.")));
  if (!(Number.isInteger(x.extraAttempts) && x.extraAttempts >= 0 && Number.isInteger(x.extraTimeMin) && x.extraTimeMin >= 0)) throw new Error("Extra attempts and extra time must be whole numbers, 0 or more.");
  const have = await accommodation(quiz.id, x.userId);
  const data = { extraAttempts: x.extraAttempts, extraTimeMin: x.extraTimeMin };
  if (have) await db.quizAccommodation.update({ where: { id: have.id }, data });
  else await db.quizAccommodation.create({ data: { quizId: quiz.id, userId: x.userId, ...data } });
}
