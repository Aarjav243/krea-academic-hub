// Gradebook rules (tasks.md 3.8, 3.9). Pure: no database. The Grades page and the CSV import both call these.
import { csvCell } from "./csv";

export type TotalItem = { points: number; score: number | null; groupId: number | null; excused: boolean };

type TotalGroup = { id: number; weight: number; dropLowest?: number };

// Which items a group's "drop lowest" rule leaves out of the total (indexes into `items`). Only counted work can be dropped, the lowest percent goes first,
// and at least one score always stays.
export function droppedIndexes(items: TotalItem[], groups: TotalGroup[], onlyGraded: boolean) {
  const dropped = new Set<number>();
  for (const g of groups) {
    const mine = items.map((i, k) => ({ i, k })).filter(({ i }) => i.groupId === g.id && !i.excused && i.points > 0 && !(onlyGraded && i.score == null));
    const n = Math.min(g.dropLowest ?? 0, mine.length - 1);
    mine.sort((a, b) => (a.i.score ?? 0) / a.i.points - (b.i.score ?? 0) / b.i.points || a.k - b.k).slice(0, Math.max(n, 0)).forEach(({ k }) => dropped.add(k));
  }
  return dropped;
}

// The course total as a percent. Excused work is skipped. A missing score counts as 0, unless `onlyGraded` leaves it out.
// A group's "drop lowest" leaves out its lowest scores first. With `weighted`, each assignment group is worked out as a percent first;
// a group with nothing counted drops out and the others scale up.
export function courseTotal(items: TotalItem[], groups: TotalGroup[], weighted: boolean, onlyGraded: boolean) {
  const gone = droppedIndexes(items, groups, onlyGraded);
  const counted = items.filter((i, k) => !gone.has(k) && !i.excused && i.points > 0 && !(onlyGraded && i.score == null));
  const sum = (list: TotalItem[]) => ({ earned: list.reduce((n, i) => n + (i.score ?? 0), 0), possible: list.reduce((n, i) => n + i.points, 0) });
  const { earned, possible } = sum(counted);
  if (!possible) return { pct: null, earned, possible };
  const round = (n: number) => Math.round(n * 100) / 100;
  if (!weighted) return { pct: round((earned / possible) * 100), earned, possible };
  let got = 0, weights = 0;
  for (const g of groups) {
    const s = sum(counted.filter((i) => i.groupId === g.id));
    if (!s.possible || g.weight <= 0) continue;
    got += (s.earned / s.possible) * g.weight;
    weights += g.weight;
  }
  return { pct: weights ? round((got / weights) * 100) : null, earned, possible };
}

// Score Details: only aggregate numbers, and only once five scores exist, so one student's mark cannot be picked out.
// The colour tag of one gradebook cell. A hand-in that came after a grade was already given is "resubmitted" (the teacher's next step is a regrade).
export type CellTag = "late" | "missing" | "excused" | "ungraded" | "resubmitted";
export function cellTag(x: { state: string; late: boolean; hadGrade: boolean }): CellTag | null {
  if (x.state === "excused") return "excused";
  if (x.state === "missing") return "missing";
  if (x.state === "submitted" && x.hadGrade) return "resubmitted";
  if (x.late) return "late";
  return x.state === "submitted" ? "ungraded" : null;
}

export const MIN_FOR_SUMMARY = 5;
export function classSummary(scores: number[]) {
  if (scores.length < MIN_FOR_SUMMARY) return null;
  const s = [...scores].sort((a, b) => a - b);
  const mid = (a: number[]) => { const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const r = (n: number) => Math.round(n * 100) / 100;
  // quartiles: the median of the lower and upper half, leaving out the middle score when the count is odd
  const h = s.length >> 1;
  return { min: r(s[0]), q1: r(mid(s.slice(0, h))), median: r(mid(s)), q3: r(mid(s.slice(s.length - h))), max: r(s[s.length - 1]) };
}

// ── CSV ──
export function toCsv(rows: (string | number)[][]) {
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// Reads a grade file: columns "Student", "Roll no", then one per assignment headed "Title [id]". Blank cells are skipped.
// Any problem gives errors and NO changes, so a half-good file never half-saves.
export function readGradeCsv(text: string, assignments: { id: number }[], students: { id: number; rollNo: string }[]) {
  const rows = parseCsv(text.replace(/^﻿/, "")).filter((r) => r.some((c) => c.trim()));
  if (rows.length < 2) return { changes: [], errors: ["The file has no rows."] };
  const errors: string[] = [];
  const cols = rows[0].slice(2).map((h) => {
    const id = Number(/\[(\d+)\]\s*$/.exec(h)?.[1]);
    if (!assignments.some((a) => a.id === id)) errors.push(`The column "${h}" is not an assignment of this course.`);
    return id;
  });
  const changes: { studentId: number; assignmentId: number; score: number }[] = [];
  for (const r of rows.slice(1)) {
    const student = students.find((s) => s.rollNo && s.rollNo === r[1]?.trim());
    if (!student) { errors.push(`No student has the roll number "${r[1] ?? ""}".`); continue; }
    cols.forEach((assignmentId, i) => {
      const v = (r[i + 2] ?? "").trim();
      if (!v) return;
      const score = Number(v);
      if (!Number.isFinite(score) || score < 0) errors.push(`"${v}" is not a score (${student.rollNo}).`);
      else changes.push({ studentId: student.id, assignmentId, score });
    });
  }
  return errors.length ? { changes: [], errors } : { changes, errors };
}
