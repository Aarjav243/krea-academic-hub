// Module rules (tasks.md 3.1). Pure: no database. A module can be locked (unlock date, prerequisite modules), and its items can carry
// requirements (must view, must submit, minimum score). Students see progress; "sequential" modules hold back a required item until
// the required items before it are done.
import { fmtShortDate } from "./format";

export const ITEM_TYPES = ["header", "page", "assignment", "quiz", "discussion", "file", "link"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export type Requirement = { kind: "view" } | { kind: "submit" } | { kind: "score"; min: number };

// What a teacher may ask for, per item type (a text header has nothing to do; a page can only be viewed).
const ALLOWED: Record<string, ("must_view" | "must_submit" | "min_score")[]> = {
  header: [], page: ["must_view"], file: ["must_view"], link: ["must_view"],
  assignment: ["must_view", "must_submit", "min_score"], quiz: ["must_view", "must_submit", "min_score"], discussion: ["must_view", "must_submit"],
};
export const requirementsFor = (type: string) => ALLOWED[type] ?? [];

export function parseRequirement(text: string | null): Requirement | null {
  if (text === "must_view") return { kind: "view" };
  if (text === "must_submit") return { kind: "submit" };
  const m = /^min_score:(\d+(?:\.\d+)?)$/.exec(text ?? "");
  return m ? { kind: "score", min: Number(m[1]) } : null;
}

// The text to store, or an error when it does not fit the item type.
export function cleanRequirement(type: string, text: string | null): string | null {
  if (!text) return null;
  const key = text.startsWith("min_score") ? "min_score" : text;
  if (!(requirementsFor(type) as string[]).includes(key)) throw new Error(`That requirement is not available for this kind of item (${type}).`);
  if (key === "min_score" && !parseRequirement(text)) throw new Error("The minimum score must be a number, 0 or more.");
  return text;
}

export type Facts = { viewed: boolean; submitted: boolean; score: number | null };

export function requirementMet(req: Requirement, f: Facts): boolean {
  if (req.kind === "view") return f.viewed;
  if (req.kind === "submit") return f.submitted;
  return f.submitted && f.score != null && f.score >= req.min;
}

export type PItem = { id: number; position: number; published: boolean; requirement: string | null };
export type PModule = { id: number; name: string; position: number; published: boolean; unlockAt: Date | null; requireSequential: boolean; prereqIds: number[]; items: PItem[] };
export type ItemState = { required: boolean; done: boolean; locked: boolean };
export type ModuleState = { state: "locked" | "complete" | "in_progress" | "not_started" | "none"; reason: string | null; items: Map<number, ItemState> };

// One student's view of every module. `facts(itemId)` says what they have done with that item.
export function moduleStates(modules: PModule[], facts: (itemId: number) => Facts, now: Date): Map<number, ModuleState> {
  const byId = new Map(modules.map((m) => [m.id, m]));
  const reqOf = (i: PItem) => (i.published ? parseRequirement(i.requirement) : null);
  const doneIn = (i: PItem) => { const r = reqOf(i); return r != null && requirementMet(r, facts(i.id)); };
  // complete = every required item done (a module with no requirements counts as complete for prerequisites)
  const complete = (m: PModule) => m.items.every((i) => reqOf(i) == null || doneIn(i));

  const out = new Map<number, ModuleState>();
  for (const m of modules) {
    const items = [...m.items].sort((a, b) => a.position - b.position);
    const unmet = m.prereqIds.map((id) => byId.get(id)).filter((p): p is PModule => p != null && p.published && !complete(p));
    const reason = m.unlockAt && m.unlockAt > now ? `Will unlock ${fmtShortDate(m.unlockAt)}` : unmet.length ? `Prerequisites: ${unmet.map((p) => p.name).join(", ")}` : null;

    const states = new Map<number, ItemState>();
    let earlierUndone = false; // a required item before this one is not done yet
    for (const i of items) {
      const required = reqOf(i) != null;
      const done = required && doneIn(i);
      states.set(i.id, { required, done, locked: reason != null || (m.requireSequential && required && earlierUndone) });
      if (required && !done) earlierUndone = true;
    }
    const required = [...states.values()].filter((s) => s.required);
    const state = reason ? "locked" : !required.length ? "none" : required.every((s) => s.done) ? "complete" : required.some((s) => s.done) ? "in_progress" : "not_started";
    out.set(m.id, { state, reason, items: states });
  }
  return out;
}

// The new order after `id` is dropped at `index` (counting without it). An id from elsewhere is simply inserted.
export function placeAt(ids: number[], id: number, index: number): number[] {
  const rest = ids.filter((x) => x !== id);
  rest.splice(Math.max(0, Math.min(index, rest.length)), 0, id);
  return rest;
}
