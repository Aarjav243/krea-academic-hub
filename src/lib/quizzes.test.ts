import { expect, test } from "vitest";
import {
  answerText, attemptBlock, keyText, studentData, deadline, expand, formulaValues, keptScore, markQuestion, pickFromBank, questionPoints, scoreAttempt, shuffled, totalPoints, validateQuestion, validateQuiz, whatStudentSees,
  type Q,
} from "./quizzes";

const q = (type: string, data: Record<string, unknown>, points = 2, id = 1): Q => ({ id, type, points, data: { prompt: "<p>Q</p>", ...data } });
const mark = (type: string, data: Record<string, unknown>, answer: unknown, points = 2) => markQuestion(q(type, data, points), answer, 7);

test("multiple choice, true/false and short answer are all or nothing; short answer ignores case and spaces", () => {
  expect(mark("multiple_choice", { choices: ["a", "b", "c"], correct: 1 }, 1)).toBe(2);
  expect(mark("multiple_choice", { choices: ["a", "b", "c"], correct: 1 }, 2)).toBe(0);
  expect(mark("multiple_choice", { choices: ["a", "b"], correct: 0 }, undefined)).toBe(0);
  expect(mark("true_false", { correct: false }, false)).toBe(2);
  expect(mark("true_false", { correct: false }, true)).toBe(0);
  expect(mark("short_answer", { answers: ["Paris", "paris france"] }, "  PARIS ")).toBe(2);
  expect(mark("short_answer", { answers: ["Paris"] }, "Rome")).toBe(0);
});

test("multiple answers: each wrong pick cancels a right one, never below zero", () => {
  const d = { choices: ["a", "b", "c", "d"], correct: [0, 2] };
  expect(mark("multiple_answers", d, [0, 2])).toBe(2);
  expect(mark("multiple_answers", d, [0])).toBe(1);
  expect(mark("multiple_answers", d, [0, 1])).toBe(0);
  expect(mark("multiple_answers", d, [1, 3])).toBe(0);
});

test("multiple answers: a repeated pick counts once and never pays more than the question's points", () => {
  expect(mark("multiple_answers", { choices: ["a", "b"], correct: [0] }, [0, 0, 0, 0], 1)).toBe(1);
  expect(mark("multiple_answers", { choices: ["a", "b"], correct: [0] }, [0, 0, 1], 1)).toBe(0);
});

test("blanks and dropdowns give partial credit per blank", () => {
  const blanks = { blanks: [{ name: "x", answers: ["one"] }, { name: "y", answers: ["two", "2"] }] };
  expect(mark("fill_multiple_blanks", blanks, { x: "ONE", y: "2" })).toBe(2);
  expect(mark("fill_multiple_blanks", blanks, { x: "one", y: "nope" })).toBe(1);
  const drops = { blanks: [{ name: "a", choices: ["p", "q"], correct: 0 }, { name: "b", choices: ["p", "q"], correct: 1 }] };
  expect(mark("multiple_dropdowns", drops, { a: 0, b: 1 })).toBe(2);
  expect(mark("multiple_dropdowns", drops, { a: 0, b: 0 })).toBe(1);
});

test("matching, categorization and ordering give partial credit", () => {
  const m = { pairs: [{ left: "cat", right: "meow" }, { left: "dog", right: "woof" }], distractors: ["moo"] };
  expect(mark("matching", m, ["meow", "woof"])).toBe(2);
  expect(mark("matching", m, ["meow", "moo"])).toBe(1);
  const c = { categories: [{ name: "Fruit", items: ["apple", "pear"] }, { name: "Veg", items: ["leek", "kale"] }] };
  expect(mark("categorization", c, { apple: "Fruit", pear: "Fruit", leek: "Veg", kale: "Fruit" })).toBe(1.5);
  const o = { items: ["first", "second", "third", "fourth"] };
  expect(mark("ordering", o, ["first", "second", "third", "fourth"])).toBe(2);
  expect(mark("ordering", o, ["second", "first", "third", "fourth"])).toBe(1);
});

test("numerical answers accept a margin; a bad number scores zero", () => {
  const d = { answer: 3.14, tolerance: 0.01 };
  expect(mark("numerical", d, "3.145")).toBe(2);
  expect(mark("numerical", d, "3.2")).toBe(0);
  expect(mark("numerical", d, "pi")).toBe(0);
  expect(mark("numerical", d, "")).toBe(0);
});

test("formula questions use the same numbers for the same seed, and mark by the formula", () => {
  const d = { formula: "x * y + 2", variables: [{ name: "x", min: 2, max: 9, decimals: 0 }, { name: "y", min: 1, max: 5, decimals: 0 }], tolerance: 0.01 };
  const v = formulaValues(d.variables, 11);
  expect(formulaValues(d.variables, 11)).toEqual(v);
  expect(v.x).toBeGreaterThanOrEqual(2);
  expect(v.x).toBeLessThanOrEqual(9);
  expect(markQuestion(q("formula", d), String(v.x * v.y + 2), 11)).toBe(2);
  expect(markQuestion(q("formula", d), String(v.x * v.y + 3), 11)).toBe(0);
  expect(validateQuestion(q("formula", { ...d, formula: "x; alert(1)" }))).toContain("formula");
});

test("hot spot marks a click inside the box; stimulus adds up its parts", () => {
  const d = { imageUrl: "/globe.svg", x: 10, y: 10, w: 20, h: 20 };
  expect(mark("hot_spot", d, { x: 15, y: 25 })).toBe(2);
  expect(mark("hot_spot", d, { x: 50, y: 50 })).toBe(0);
  const s = q("stimulus", { children: [{ type: "true_false", points: 1, data: { prompt: "a", correct: true } }, { type: "multiple_choice", points: 2, data: { prompt: "b", choices: ["x", "y"], correct: 1 } }] }, 3);
  expect(markQuestion(s, { 0: true, 1: 1 }, 1)).toBe(3);
  expect(markQuestion(s, { 0: true, 1: 0 }, 1)).toBe(1);
  expect(questionPoints(s)).toBe(3);
});

test("an essay or a file upload waits for a person; text-only is worth nothing", () => {
  expect(mark("essay", {}, "words")).toBeNull();
  expect(mark("file_upload", {}, "report.pdf")).toBeNull();
  expect(mark("text_only", {}, undefined)).toBe(0);
  expect(questionPoints(q("text_only", {}, 5))).toBe(0);
});

test("a bad question is refused with a plain reason", () => {
  expect(validateQuestion(q("multiple_choice", { choices: ["only"], correct: 0 }))).toContain("two");
  expect(validateQuestion(q("multiple_choice", { choices: ["a", "b"], correct: 5 }))).toContain("correct");
  expect(validateQuestion(q("multiple_choice", { prompt: " ", choices: ["a", "b"], correct: 0 }))).toContain("question");
  expect(validateQuestion(q("multiple_answers", { choices: ["a", "b"], correct: [] }))).toContain("correct");
  expect(validateQuestion(q("short_answer", { answers: [] }))).toContain("answer");
  expect(validateQuestion(q("numerical", { answer: "x", tolerance: 0 }))).toContain("number");
  expect(validateQuestion(q("ordering", { items: ["one"] }))).toContain("two");
  expect(validateQuestion(q("hot_spot", { imageUrl: "", x: 0, y: 0, w: 10, h: 10 }))).toContain("image");
  expect(validateQuestion(q("hot_spot", { imageUrl: "javascript:alert(1)", x: 0, y: 0, w: 10, h: 10 }))).toContain("image");
  expect(validateQuestion(q("hot_spot", { imageUrl: "//evil.test/a.png", x: 0, y: 0, w: 10, h: 10 }))).toContain("image");
  expect(validateQuestion(q("hot_spot", { imageUrl: "https://a.test/a.png", x: 0, y: 0, w: 10, h: 10 }))).toBeNull();
  expect(validateQuestion(q("hot_spot", { imageUrl: "/globe.svg", x: 0, y: 0, w: 10, h: 10 }))).toBeNull();
  expect(validateQuestion(q("stimulus", { children: [] }, 0))).toContain("question");
  expect(validateQuestion(q("nonsense", {}))).toContain("type");
  expect(validateQuestion(q("true_false", { correct: true }, -1))).toContain("points");
  expect(validateQuestion(q("true_false", { correct: true }))).toBeNull();
});

test("quiz settings: title, points, attempts, time and dates are checked", () => {
  const ok = { title: "Quiz 1", quizType: "graded", allowedAttempts: 1, timeLimitMin: null, dueAt: null, availableFrom: null, availableUntil: null, scoringPolicy: "highest" };
  expect(validateQuiz(ok)).toBeNull();
  expect(validateQuiz({ ...ok, title: " " })).toContain("title");
  expect(validateQuiz({ ...ok, timeLimitMin: 0 })).toContain("time");
  expect(validateQuiz({ ...ok, allowedAttempts: -2 })).toContain("attempts");
  expect(validateQuiz({ ...ok, quizType: "exam" })).toContain("type");
  expect(validateQuiz({ ...ok, availableFrom: new Date(2026, 5, 2), availableUntil: new Date(2026, 5, 1) })).toContain("until");
});

test("attempt rules: open window, attempts used, extra attempts, access code, unlimited", () => {
  const now = new Date(Date.UTC(2026, 8, 10, 12));
  const h = (n: number) => new Date(now.getTime() + n * 3_600_000);
  const quiz = { allowedAttempts: 2, availableFrom: null, availableUntil: null, accessCode: null as string | null };
  const base = { now, quiz, used: 0, extraAttempts: 0, code: "", hasOpen: false };
  expect(attemptBlock(base)).toBeNull();
  expect(attemptBlock({ ...base, used: 2 })).toContain("no attempts");
  expect(attemptBlock({ ...base, used: 2, extraAttempts: 1 })).toBeNull();
  expect(attemptBlock({ ...base, used: 5, quiz: { ...quiz, allowedAttempts: 0 } })).toBeNull();
  expect(attemptBlock({ ...base, quiz: { ...quiz, availableFrom: h(2) } })).toContain("not open");
  expect(attemptBlock({ ...base, quiz: { ...quiz, availableUntil: h(-2) } })).toContain("closed");
  expect(attemptBlock({ ...base, quiz: { ...quiz, accessCode: "kiwi" } })).toContain("access code");
  expect(attemptBlock({ ...base, quiz: { ...quiz, accessCode: "kiwi" }, code: "KIWI" })).toBeNull();
  expect(attemptBlock({ ...base, quiz: { ...quiz, accessCode: "kiwi" }, code: "nope" })).toContain("access code");
  expect(attemptBlock({ ...base, used: 2, hasOpen: true })).toBeNull(); // an attempt in progress can always be resumed
});

test("the deadline is start + time limit + extra time, and the end of the open window if that comes first", () => {
  const start = new Date(Date.UTC(2026, 8, 10, 12));
  expect(deadline({ startedAt: start, timeLimitMin: 30, extraTimeMin: 10, availableUntil: null })).toEqual(new Date(start.getTime() + 40 * 60_000));
  expect(deadline({ startedAt: start, timeLimitMin: null, extraTimeMin: 10, availableUntil: null })).toBeNull();
  const until = new Date(start.getTime() + 5 * 60_000);
  expect(deadline({ startedAt: start, timeLimitMin: 30, extraTimeMin: 0, availableUntil: until })).toEqual(until);
});

test("the kept score follows the policy; unfinished attempts are ignored", () => {
  const a = [{ attempt: 1, score: 4 }, { attempt: 2, score: 8 }, { attempt: 3, score: 6 }];
  expect(keptScore(a, "highest")).toBe(8);
  expect(keptScore(a, "latest")).toBe(6);
  expect(keptScore(a, "average")).toBe(6);
  expect(keptScore([], "highest")).toBeNull();
});

test("scoring an attempt: marks per question, manual marks, fudge points, pending essays", () => {
  const qs = [q("true_false", { correct: true }, 2, 1), q("essay", {}, 5, 2), q("multiple_choice", { choices: ["a", "b"], correct: 0 }, 3, 3)];
  const r = scoreAttempt(qs, { 1: true, 2: "an essay", 3: 1 }, {}, 0, 5);
  expect(r.marks).toEqual({ 1: 2, 3: 0 });
  expect(r.pending).toEqual([2]);
  expect(r.score).toBe(2);
  const graded = scoreAttempt(qs, { 1: true, 2: "an essay", 3: 1 }, { 2: 4 }, 1.5, 5);
  expect(graded.pending).toEqual([]);
  expect(graded.score).toBe(7.5);
  expect(scoreAttempt(qs, { 1: true }, { 2: 99 }, 0, 5).marks[2]).toBe(5); // a manual mark cannot beat the points
});

test("groups pull from a bank the same way every time for the same seed; stimulus and groups count in the total", () => {
  expect(pickFromBank([1, 2, 3, 4, 5, 6], 3, 9)).toEqual(pickFromBank([1, 2, 3, 4, 5, 6], 3, 9));
  expect(pickFromBank([1, 2, 3, 4, 5, 6], 3, 9)).toHaveLength(3);
  expect(pickFromBank([1, 2], 5, 9).sort()).toEqual([1, 2]);
  const bank = [q("true_false", { correct: true }, 1, 11), q("true_false", { correct: true }, 1, 12), q("true_false", { correct: true }, 1, 13)];
  const group = q("group", { bankId: 1, count: 2, pointsEach: 2 }, 0, 5);
  const flat = expand([q("essay", {}, 5, 1), group], bank, { 5: [11, 13] });
  expect(flat.map((x) => [x.id, x.points])).toEqual([[1, 5], [11, 2], [13, 2]]);
  expect(totalPoints([q("essay", {}, 5, 1), group, q("text_only", {}, 9, 2)])).toBe(9);
});

test("shuffling is a fixed permutation for a seed and keeps every item", () => {
  expect(shuffled(5, 3)).toEqual(shuffled(5, 3));
  expect([...shuffled(5, 3)].sort()).toEqual([0, 1, 2, 3, 4]);
});

test("what a student may see after finishing follows the quiz setting", () => {
  const now = new Date(Date.UTC(2026, 8, 10, 12));
  const q1 = { showCorrect: "after_attempt", allowedAttempts: 2, used: 1, extraAttempts: 0, now, availableUntil: null as Date | null };
  expect(whatStudentSees(q1)).toBe(true);
  expect(whatStudentSees({ ...q1, showCorrect: "never" })).toBe(false);
  expect(whatStudentSees({ ...q1, showCorrect: "after_last" })).toBe(false);
  expect(whatStudentSees({ ...q1, showCorrect: "after_last", used: 2 })).toBe(true);
  expect(whatStudentSees({ ...q1, showCorrect: "after_last", availableUntil: new Date(now.getTime() - 1) })).toBe(true);
  expect(whatStudentSees({ ...q1, showCorrect: "always" })).toBe(true);
});

const mc: Q = { id: 1, type: "multiple_choice", points: 2, data: { prompt: "Pick", choices: ["a", "b", "c"], correct: 1 } };
test("studentData never carries the answer key", () => {
  const qs: Q[] = [
    mc,
    { id: 2, type: "matching", points: 2, data: { prompt: "m", pairs: [{ left: "L1", right: "R1" }, { left: "L2", right: "R2" }] } },
    { id: 3, type: "ordering", points: 2, data: { prompt: "o", items: ["one", "two", "three"] } },
    { id: 4, type: "short_answer", points: 1, data: { prompt: "s", answers: ["secret"] } },
    { id: 5, type: "numerical", points: 1, data: { prompt: "n", answer: 42, tolerance: 0 } },
    { id: 6, type: "hot_spot", points: 1, data: { prompt: "h", imageUrl: "/x.png", x: 1, y: 1, w: 5, h: 5 } },
    { id: 7, type: "stimulus", points: 0, data: { prompt: "p", children: [mc, { ...mc, id: 0, type: "true_false", data: { prompt: "t", correct: true } }] } },
  ];
  const text = JSON.stringify(qs.map((q) => studentData(q, 9, true)));
  for (const leak of ["correct", "secret", "\"answers\"", "\"answer\"", "tolerance", "\"pairs\"", "\"x\":1"]) expect(text).not.toContain(leak);
  expect(studentData(qs[6], 9, false).points).toBe(4);
});
test("studentData shuffles the same way every time and keeps original positions", () => {
  const a = studentData(mc, 5, true).data.order, b = studentData(mc, 5, true).data.order;
  expect(a).toEqual(b);
  expect([...a].sort()).toEqual([0, 1, 2]);
  expect(studentData(mc, 5, false).data.order).toEqual([0, 1, 2]);
});
test("studentData puts the formula numbers into the prompt", () => {
  const q: Q = { id: 8, type: "formula", points: 1, data: { prompt: "Add [a] and [b]", formula: "a+b", variables: [{ name: "a", min: 1, max: 9, decimals: 0 }, { name: "b", min: 1, max: 9, decimals: 0 }], tolerance: 0 } };
  const s = studentData(q, 3, false);
  expect(s.data.prompt).toBe(`Add ${s.data.values.a} and ${s.data.values.b}`);
  expect(markQuestion(q, s.data.values.a + s.data.values.b, 3)).toBe(1);
});

test("answerText and keyText give plain words, and say so when nothing was answered", () => {
  expect(answerText(mc, 2)).toBe("c");
  expect(answerText(mc, undefined)).toBe("(no answer)");
  expect(keyText(mc, 1)).toBe("b");
  const m: Q = { id: 2, type: "matching", points: 2, data: { prompt: "m", pairs: [{ left: "L1", right: "R1" }, { left: "L2", right: "R2" }] } };
  expect(answerText(m, { 0: "R2" })).toBe("L1 → R2; L2 → ");
  expect(answerText(m, {})).toBe("(no answer)");
  expect(keyText(m, 1)).toBe("L1 → R1; L2 → R2");
});

test("a blank answer never earns credit, even when a blank is listed as accepted", () => {
  expect(mark("short_answer", { answers: ["", "cat"] }, "")).toBe(0);
  expect(mark("short_answer", { answers: ["", "cat"] }, " Cat ")).toBe(2);
  expect(mark("fill_multiple_blanks", { blanks: [{ name: "a", answers: [""] }] }, {})).toBe(0);
});
