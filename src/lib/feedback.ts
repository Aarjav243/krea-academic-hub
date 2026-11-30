// Course feedback rules with no database: the questions, the "at least 3 answers" rule, averages and shuffled comments.
export const MIN_RESPONSES = 3;
export const QUESTIONS = [
  { key: "clarity", label: "The teaching was clear" },
  { key: "organisation", label: "The course was well organised" },
  { key: "engagement", label: "The classes kept me engaged" },
  { key: "fairness", label: "Grading was fair and feedback was useful" },
  { key: "overall", label: "Overall, I would recommend this course" },
] as const;
export type QuestionKey = (typeof QUESTIONS)[number]["key"];
export type Answers = Record<QuestionKey, number>;
export type Row = Answers & { comment: string | null };

export const validRating = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 5;

// Fisher-Yates; the random function can be swapped in a test.
export function shuffle<T>(xs: T[], rng: () => number = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Null while there are fewer than 3 responses, so one person's answer can never be picked out.
// ponytail: row ids run in the order students sent, so the DB itself still shows the order; comments are shuffled here so no screen does. Add a random sort key if the raw table could ever be read.
export function summarize(rows: Row[], rng?: () => number) {
  if (rows.length < MIN_RESPONSES) return null;
  const averages = QUESTIONS.map((q) => {
    const counts = [1, 2, 3, 4, 5].map((n) => rows.filter((r) => r[q.key] === n).length);
    const total = rows.reduce((s, r) => s + r[q.key], 0);
    return { key: q.key, label: q.label, average: Math.round((total / rows.length) * 10) / 10, counts };
  });
  const comments = shuffle(rows.map((r) => r.comment?.trim() ?? "").filter(Boolean), rng);
  return { count: rows.length, averages, comments };
}
