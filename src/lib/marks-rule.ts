import type { MarksRule } from "./attendance";

export type RuleInput = { kind: string; marks?: number | null; thresholdPct?: number | null; perClass?: number | null; cap?: number | null };

// Turns what the settings form sends into a rule, or an error message. Numbers must be finite and not negative; a threshold is 0 to 100.
export function parseRule(i: RuleInput): { rule: MarksRule } | { error: string } {
  const num = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  if (i.kind === "NONE") return { rule: { kind: "NONE" } };
  if (i.kind === "ALL_OR_NOTHING") {
    const marks = num(i.marks), thresholdPct = num(i.thresholdPct);
    if (marks === null || thresholdPct === null || thresholdPct > 100) return { error: "Give the marks, and a threshold from 0 to 100." };
    return { rule: { kind: "ALL_OR_NOTHING", marks, thresholdPct } };
  }
  if (i.kind === "PER_CLASS") {
    const perClass = num(i.perClass), cap = num(i.cap);
    if (perClass === null || cap === null) return { error: "Give the marks per class and the maximum." };
    return { rule: { kind: "PER_CLASS", perClass, cap } };
  }
  return { error: "Pick one of the three choices." };
}

// The stored rule as a plain MarksRule (no row means no marks).
export function ruleOf(r: { kind: string; marks: number | null; thresholdPct: number | null; perClass: number | null; cap: number | null } | null): MarksRule {
  if (r?.kind === "ALL_OR_NOTHING") return { kind: "ALL_OR_NOTHING", marks: r.marks ?? 0, thresholdPct: r.thresholdPct ?? 75 };
  if (r?.kind === "PER_CLASS") return { kind: "PER_CLASS", perClass: r.perClass ?? 0, cap: r.cap ?? 0 };
  return { kind: "NONE" };
}
