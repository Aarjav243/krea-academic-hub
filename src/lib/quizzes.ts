// Pure rules for quizzes (tasks.md 3.5 and 3.6): question types, marking, attempt rules. Nothing here touches the database.
/* eslint-disable @typescript-eslint/no-explicit-any -- a question's `data` has a different shape for every type; validateQuestion is the guard */
import { isWebUrl } from "./web-url";
export type Q = { id: number; type: string; points: number; data: Record<string, any> };

export const CLASSIC_TYPES = ["multiple_choice", "true_false", "short_answer", "fill_multiple_blanks", "multiple_answers", "multiple_dropdowns", "matching", "numerical", "formula", "essay", "file_upload", "text_only"];
export const NEW_TYPES = ["multiple_choice", "true_false", "multiple_answers", "short_answer", "matching", "categorization", "ordering", "numerical", "formula", "essay", "file_upload", "hot_spot", "stimulus"];
export const TYPE_NAME: Record<string, string> = {
  multiple_choice: "Multiple Choice", true_false: "True/False", short_answer: "Fill in the Blank", fill_multiple_blanks: "Fill in Multiple Blanks", multiple_answers: "Multiple Answers",
  multiple_dropdowns: "Multiple Dropdowns", matching: "Matching", numerical: "Numerical Answer", formula: "Formula Question", essay: "Essay Question", file_upload: "File Upload Question",
  text_only: "Text (no question)", categorization: "Categorization", ordering: "Ordering", hot_spot: "Hot Spot", stimulus: "Stimulus", group: "Question Group",
};
export const QUIZ_TYPES = ["graded", "practice", "graded_survey", "survey"];
export const POLICIES = ["highest", "latest", "average"];

const round2 = (n: number) => Math.round(n * 100) / 100;
const norm = (s: unknown) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const plain = (html: unknown) => String(html ?? "").replace(/<[^>]*>|&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const num = (s: unknown) => (String(s ?? "").trim() === "" ? NaN : Number(s));

// A small repeatable random source: the same seed always gives the same numbers, so a student's shuffle and formula numbers stay put.
function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled(n: number, seed: number): number[] {
  const r = rng(seed), out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
export const pickFromBank = (ids: number[], count: number, seed: number) => shuffled(ids.length, seed).slice(0, count).map((i) => ids[i]);

// Formula questions: each variable gets a number from its range; evaluating after replacing names leaves only digits and + - * / ( ), which is safe to run.
export type Variable = { name: string; min: number; max: number; decimals: number };
export function formulaValues(variables: Variable[], seed: number): Record<string, number> {
  const r = rng(seed), out: Record<string, number> = {};
  for (const v of variables) out[v.name] = Number((v.min + r() * (v.max - v.min)).toFixed(v.decimals));
  return out;
}
export function evalFormula(formula: string, values: Record<string, number>): number {
  const names = formula.match(/[a-z_]\w*/gi) ?? [];
  if (names.some((n) => !(n in values))) return NaN;
  const text = formula.replace(/[a-z_]\w*/gi, (n) => `(${values[n]})`);
  if (!/^[\d+\-*/().\s]+$/.test(text)) return NaN;
  try { return Number(new Function(`"use strict"; return (${text});`)()); } catch { return NaN; }
}

export function questionPoints(q: Q): number {
  if (q.type === "text_only") return 0;
  if (q.type === "stimulus") return (q.data.children ?? []).reduce((t: number, c: Q) => t + (Number(c.points) || 0), 0);
  if (q.type === "group") return (Number(q.data.count) || 0) * (Number(q.data.pointsEach) || 0);
  return q.points;
}
export const totalPoints = (qs: Q[]) => round2(qs.reduce((t, q) => t + questionPoints(q), 0));

// How much of a question the answer earns, from 0 to 1. null: a person has to mark it.
function fraction(q: Q, answer: any, seed: number): number | null {
  const d = q.data;
  const share = (right: number, all: number) => (all ? right / all : 0);
  switch (q.type) {
    case "text_only": return 0;
    case "essay": case "file_upload": return null;
    case "multiple_choice": return answer === d.correct ? 1 : 0;
    case "true_false": return answer === d.correct ? 1 : 0;
    case "short_answer": return norm(answer) && (d.answers ?? []).some((a: string) => norm(a) === norm(answer)) ? 1 : 0; // a blank answer never matches
    case "multiple_answers": {
      const picked: number[] = [...new Set<number>(Array.isArray(answer) ? answer : [])];
      const hits = picked.filter((p) => d.correct.includes(p)).length;
      return Math.max(0, share(hits - (picked.length - hits), d.correct.length));
    }
    case "fill_multiple_blanks": return share(d.blanks.filter((b: any) => norm(answer?.[b.name]) && b.answers.some((a: string) => norm(a) === norm(answer?.[b.name]))).length, d.blanks.length);
    case "multiple_dropdowns": return share(d.blanks.filter((b: any) => answer?.[b.name] === b.correct).length, d.blanks.length);
    case "matching": return share(d.pairs.filter((p: any, i: number) => answer?.[i] === p.right).length, d.pairs.length);
    case "categorization": {
      const all = d.categories.flatMap((c: any) => c.items.map((item: string) => [item, c.name]));
      return share(all.filter(([item, cat]: string[]) => answer?.[item] === cat).length, all.length);
    }
    case "ordering": return share(d.items.filter((item: string, i: number) => answer?.[i] === item).length, d.items.length);
    case "numerical": { const n = num(answer); return Number.isFinite(n) && Math.abs(n - Number(d.answer)) <= Number(d.tolerance || 0) + 1e-9 ? 1 : 0; }
    case "formula": {
      const n = num(answer), want = evalFormula(d.formula, formulaValues(d.variables, seed));
      return Number.isFinite(n) && Number.isFinite(want) && Math.abs(n - want) <= Number(d.tolerance || 0) + 1e-9 ? 1 : 0;
    }
    case "hot_spot": return answer && answer.x >= d.x && answer.x <= d.x + d.w && answer.y >= d.y && answer.y <= d.y + d.h ? 1 : 0;
    default: return 0;
  }
}

// Points earned for one answer, or null when a person must mark it. "Full credit for everyone" (a regrade) is a flag on the question.
export function markQuestion(q: Q, answer: unknown, seed: number): number | null {
  if (q.type === "stimulus") {
    let sum = 0;
    for (const [i, c] of (q.data.children as Q[]).entries()) {
      const m = markQuestion({ ...c, id: i }, (answer as any)?.[i], seed + i + 1);
      if (m == null) return null;
      sum += m;
    }
    return q.data.creditAll ? questionPoints(q) : round2(sum);
  }
  if (q.type !== "text_only" && q.data.creditAll) return q.points;
  const f = fraction(q, answer, seed);
  return f == null ? null : round2(Math.min(1, f) * q.points);
}

// Marks every question of one attempt. `manual` holds the points a teacher typed for a question; they win over auto-marking and cannot beat the question's points.
export function scoreAttempt(qs: Q[], answers: Record<string, unknown>, manual: Record<string, number>, fudge: number, seed: number) {
  const marks: Record<number, number> = {}, pending: number[] = [];
  for (const q of qs) {
    const typed = manual[q.id];
    const m = typed != null ? Math.max(0, Math.min(Number(typed), questionPoints(q))) : markQuestion(q, answers[q.id], seed + q.id);
    if (m == null) pending.push(q.id); else marks[q.id] = m;
  }
  return { marks, pending, score: round2(Object.values(marks).reduce((t, m) => t + m, 0) + fudge) };
}

// The questions a student really gets: a group is replaced by the bank questions drawn for it (stored on the attempt).
export function expand(qs: Q[], bank: Q[], drawn: Record<string, number[]>): Q[] {
  return qs.flatMap((q) =>
    q.type !== "group" ? [q] : (drawn[q.id] ?? []).flatMap((id) => { const b = bank.find((x) => x.id === id); return b ? [{ ...b, points: Number(q.data.pointsEach) || 0 }] : []; }));
}

// Why this question cannot be saved, in plain words; null when it is fine.
export function validateQuestion(q: Q, top = true): string | null {
  const d = q.data ?? {};
  if (!(q.points >= 0)) return "Give the question 0 or more points.";
  if (!CLASSIC_TYPES.includes(q.type) && !NEW_TYPES.includes(q.type) && q.type !== "group") return "Unknown question type.";
  if (q.type !== "group" && !plain(d.prompt)) return q.type === "stimulus" ? "Write the passage the questions are about, or the question." : "Write the question.";
  const choices = (): string | null => ((d.choices ?? []).filter((c: string) => String(c).trim()).length < 2 || (d.choices ?? []).some((c: string) => !String(c).trim()) ? "Give at least two choices, and fill each one in." : null);
  switch (q.type) {
    case "multiple_choice": return choices() ?? (Number.isInteger(d.correct) && d.correct >= 0 && d.correct < d.choices.length ? null : "Pick the correct choice.");
    case "multiple_answers": return choices() ?? (d.correct?.length && d.correct.every((c: number) => c >= 0 && c < d.choices.length) ? null : "Mark at least one correct choice.");
    case "true_false": return typeof d.correct === "boolean" ? null : "Pick true or false as the correct answer.";
    case "short_answer": return (d.answers ?? []).some((a: string) => String(a).trim()) ? null : "Give at least one accepted answer.";
    case "fill_multiple_blanks":
      return d.blanks?.length && d.blanks.every((b: any) => String(b.name).trim() && b.answers?.some((a: string) => String(a).trim())) ? null : "Add at least one blank, each with a name and an accepted answer.";
    case "multiple_dropdowns":
      return d.blanks?.length && d.blanks.every((b: any) => String(b.name).trim() && b.choices?.length >= 2 && b.correct >= 0 && b.correct < b.choices.length) ? null : "Add at least one dropdown with a name, two choices and the correct one.";
    case "matching": return (d.pairs ?? []).length >= 2 && d.pairs.every((p: any) => String(p.left).trim() && String(p.right).trim()) ? null : "Give at least two pairs, with both sides filled in.";
    case "categorization": {
      const items = (d.categories ?? []).flatMap((c: any) => c.items);
      return (d.categories ?? []).length >= 2 && d.categories.every((c: any) => String(c.name).trim() && c.items.length >= 1 && c.items.every((i: string) => String(i).trim())) && new Set(items).size === items.length
        ? null : "Give at least two categories, each with at least one different item.";
    }
    case "ordering": return (d.items ?? []).length >= 2 && d.items.every((i: string) => String(i).trim()) ? null : "Give at least two items to put in order, listed in the right order.";
    case "numerical": return Number.isFinite(num(d.answer)) && !(Number(d.tolerance) < 0) ? null : "The answer must be a number.";
    case "formula": {
      const vars: Variable[] = d.variables ?? [];
      if (!vars.length || vars.some((v) => !/^[a-z_]\w*$/i.test(v.name) || !(v.min <= v.max) || !(v.decimals >= 0 && v.decimals <= 3))) return "Add at least one variable with a name and a range (smallest first).";
      return Number.isFinite(evalFormula(String(d.formula ?? ""), formulaValues(vars, 1))) ? null : "The formula can only use numbers, the variable names, + - * / and brackets.";
    }
    case "hot_spot": return !isWebUrl(String(d.imageUrl ?? "")) && !/^\/(?!\/)\S*$/.test(String(d.imageUrl ?? "").trim()) ? "Choose an image: a web address (http or https) or a file on this site." : d.w > 0 && d.h > 0 && d.x >= 0 && d.y >= 0 && d.x + d.w <= 100 && d.y + d.h <= 100 ? null : "The correct area must sit inside the image (0 to 100 percent).";
    case "stimulus": {
      if (!top) return "A stimulus cannot hold another stimulus.";
      if (!d.children?.length) return "Add at least one question to the stimulus.";
      for (const c of d.children as Q[]) { const e = validateQuestion({ ...c, id: 0 }, false); if (e) return e; }
      return null;
    }
    case "group": return d.bankId && d.count >= 1 && d.pointsEach >= 0 ? null : "Pick an item bank and how many questions to draw.";
    default: return null; // essay, file upload, text only: the question text is all they need
  }
}

type QuizFields = { title: string; quizType: string; allowedAttempts: number; timeLimitMin: number | null; dueAt: Date | null; availableFrom: Date | null; availableUntil: Date | null; scoringPolicy: string };
export function validateQuiz(f: QuizFields): string | null {
  if (!f.title.trim()) return "Give the quiz a title.";
  if (!QUIZ_TYPES.includes(f.quizType)) return "Choose a quiz type.";
  if (!POLICIES.includes(f.scoringPolicy)) return "Choose which score to keep.";
  if (!Number.isInteger(f.allowedAttempts) || f.allowedAttempts < 0) return "The number of attempts must be 0 (unlimited) or more.";
  if (f.timeLimitMin != null && !(f.timeLimitMin >= 1)) return "The time limit must be 1 minute or more.";
  if (f.availableFrom && f.availableUntil && f.availableUntil <= f.availableFrom) return "Available until must be after available from.";
  return null;
}

// Can this student start (or resume) an attempt now? A reason in plain words, or null.
export function attemptBlock(x: { now: Date; quiz: { allowedAttempts: number; availableFrom: Date | null; availableUntil: Date | null; accessCode: string | null }; used: number; extraAttempts: number; code: string; hasOpen: boolean }): string | null {
  if (x.hasOpen) return null;
  if (x.quiz.availableFrom && x.now < x.quiz.availableFrom) return "This quiz is not open yet.";
  if (x.quiz.availableUntil && x.now > x.quiz.availableUntil) return "This quiz is closed.";
  if (x.quiz.allowedAttempts > 0 && x.used >= x.quiz.allowedAttempts + x.extraAttempts) return "You have no attempts left.";
  if (x.quiz.accessCode && norm(x.code) !== norm(x.quiz.accessCode)) return "Type the access code to start.";
  return null;
}

// When an attempt in progress runs out: start + time limit + extra time, or the end of the open window if that is sooner. null = no limit.
export function deadline(x: { startedAt: Date; timeLimitMin: number | null; extraTimeMin: number; availableUntil: Date | null }): Date | null {
  const limit = x.timeLimitMin ? new Date(x.startedAt.getTime() + (x.timeLimitMin + x.extraTimeMin) * 60_000) : null;
  return limit && x.availableUntil ? (limit < x.availableUntil ? limit : x.availableUntil) : limit ?? x.availableUntil;
}

export function keptScore(attempts: { attempt: number; score: number | null }[], policy: string): number | null {
  const done = attempts.filter((a): a is { attempt: number; score: number } => a.score != null);
  if (!done.length) return null;
  if (policy === "latest") return done.reduce((m, a) => (a.attempt > m.attempt ? a : m)).score;
  if (policy === "average") return round2(done.reduce((t, a) => t + a.score, 0) / done.length);
  return Math.max(...done.map((a) => a.score));
}

// Whether a student may see which answers were right once they have finished an attempt.
export function whatStudentSees(x: { showCorrect: string; allowedAttempts: number; used: number; extraAttempts: number; now: Date; availableUntil: Date | null }): boolean {
  if (x.showCorrect === "never") return false;
  if (x.showCorrect !== "after_last") return true;
  return (x.allowedAttempts > 0 && x.used >= x.allowedAttempts + x.extraAttempts) || (x.availableUntil != null && x.availableUntil <= x.now);
}

// What a student's browser may know about a question: the answer key is removed. Lists whose order gives the answer away (matching, ordering, categorization) are always shuffled;
// choices are shuffled only when the quiz says so. Answers still use the original positions, so marking does not change. `seed` is attempt id + question id (as in scoreAttempt).
export function studentData(q: Q, seed: number, shuffleChoices: boolean): Q {
  const d = q.data, prompt = d.prompt ?? "";
  const mix = <T,>(list: T[], on = true) => (on ? shuffled(list.length, seed).map((i) => list[i]) : list);
  const keep = (data: Record<string, any>): Q => ({ id: q.id, type: q.type, points: questionPoints(q), data: { prompt, ...data } });
  switch (q.type) {
    case "multiple_choice": case "multiple_answers":
      return keep({ choices: d.choices, order: shuffleChoices ? shuffled(d.choices.length, seed) : d.choices.map((_: string, i: number) => i) });
    case "fill_multiple_blanks": return keep({ blanks: d.blanks.map((b: any) => ({ name: b.name })) });
    case "multiple_dropdowns": return keep({ blanks: d.blanks.map((b: any) => ({ name: b.name, choices: b.choices })) });
    case "matching": return keep({ lefts: d.pairs.map((p: any) => p.left), rights: mix(d.pairs.map((p: any) => p.right)) });
    case "categorization": return keep({ categories: d.categories.map((c: any) => c.name), items: mix(d.categories.flatMap((c: any) => c.items)) });
    case "ordering": return keep({ items: mix(d.items) });
    case "formula": {
      const values = formulaValues(d.variables, seed);
      return keep({ prompt: String(prompt).replace(/\[(\w+)\]/g, (m, n) => (n in values ? String(values[n]) : m)), values });
    }
    case "hot_spot": return keep({ imageUrl: d.imageUrl });
    case "stimulus": return keep({ children: d.children.map((c: Q, i: number) => studentData({ ...c, id: i }, seed + i + 1, shuffleChoices)) });
    default: return keep({}); // true/false, short answer, numerical, essay, file upload, text only
  }
}

// Plain-words versions of an answer and of the answer key, for the review page and the CSV.
export function answerText(q: Q, a: any): string {
  const d = q.data, none = "(no answer)";
  const join = (rows: [string, unknown][], sep = ": ") => (rows.some(([, v]) => String(v ?? "").trim()) ? rows.map(([k, v]) => `${k}${sep}${v ?? ""}`).join("; ") : none);
  switch (q.type) {
    case "multiple_choice": return d.choices[a] ?? none;
    case "true_false": return a === true ? "True" : a === false ? "False" : none;
    case "multiple_answers": return Array.isArray(a) && a.length ? a.map((i: number) => d.choices[i]).join(", ") : none;
    case "fill_multiple_blanks": return join(d.blanks.map((b: any) => [b.name, a?.[b.name]]));
    case "multiple_dropdowns": return join(d.blanks.map((b: any) => [b.name, b.choices[a?.[b.name]]]));
    case "matching": return join(d.pairs.map((p: any, i: number) => [p.left, a?.[i]]), " → ");
    case "categorization": return join(d.categories.flatMap((c: any) => c.items).map((item: string) => [item, a?.[item]]), " → ");
    case "ordering": return d.items.some((_: string, i: number) => a?.[i]) ? d.items.map((_: string, i: number) => a?.[i] ?? "?").join(" > ") : none;
    case "hot_spot": return a ? `clicked at ${Math.round(a.x)}%, ${Math.round(a.y)}%` : none;
    case "essay": return plain(a) || none;
    case "stimulus": return d.children.map((c: Q, i: number) => `${i + 1}) ${answerText(c, a?.[i])}`).join("  ");
    case "text_only": return "";
    default: return String(a ?? "").trim() || none;
  }
}
export function keyText(q: Q, seed: number): string {
  const d = q.data;
  switch (q.type) {
    case "multiple_choice": return d.choices[d.correct];
    case "true_false": return d.correct ? "True" : "False";
    case "short_answer": return d.answers.join(" or ");
    case "multiple_answers": return d.correct.map((i: number) => d.choices[i]).join(", ");
    case "fill_multiple_blanks": return d.blanks.map((b: any) => `${b.name}: ${b.answers.join(" or ")}`).join("; ");
    case "multiple_dropdowns": return d.blanks.map((b: any) => `${b.name}: ${b.choices[b.correct]}`).join("; ");
    case "matching": return d.pairs.map((p: any) => `${p.left} → ${p.right}`).join("; ");
    case "categorization": return d.categories.flatMap((c: any) => c.items.map((item: string) => `${item} → ${c.name}`)).join("; ");
    case "ordering": return d.items.join(" > ");
    case "numerical": return `${d.answer}${Number(d.tolerance) ? ` (± ${d.tolerance})` : ""}`;
    case "formula": return String(round2(evalFormula(d.formula, formulaValues(d.variables, seed))));
    case "hot_spot": return "the marked area of the picture";
    case "stimulus": return d.children.map((c: Q, i: number) => `${i + 1}) ${keyText(c, seed + i + 1)}`).join("  ");
    case "essay": case "file_upload": return "marked by the teacher";
    default: return "";
  }
}
