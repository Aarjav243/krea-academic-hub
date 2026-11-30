import { expect, test } from "vitest";
import { cleanRequirement, moduleStates, parseRequirement, placeAt, requirementMet, type Facts, type PModule } from "./modules";

const D = (day: number) => new Date(Date.UTC(2026, 7, day));
const NOW = D(26);
const none: Facts = { viewed: false, submitted: false, score: null };
const mod = (id: number, o: Partial<PModule> = {}): PModule => ({ id, name: `M${id}`, position: id, published: true, unlockAt: null, requireSequential: false, prereqIds: [], items: [], ...o });
const item = (id: number, requirement: string | null = null, published = true) => ({ id, position: id, published, requirement });
const states = (modules: PModule[], facts: Record<number, Partial<Facts>> = {}) =>
  moduleStates(modules, (id) => ({ ...none, ...facts[id] }), NOW);

test("a requirement is read from its text; junk is not a requirement", () => {
  expect(parseRequirement("must_view")).toEqual({ kind: "view" });
  expect(parseRequirement("must_submit")).toEqual({ kind: "submit" });
  expect(parseRequirement("min_score:7.5")).toEqual({ kind: "score", min: 7.5 });
  expect(parseRequirement(null)).toBeNull();
  expect(parseRequirement("min_score:abc")).toBeNull();
  expect(parseRequirement("whatever")).toBeNull();
});

test("a requirement is met by viewing, submitting or scoring", () => {
  expect(requirementMet({ kind: "view" }, { ...none, viewed: true })).toBe(true);
  expect(requirementMet({ kind: "view" }, none)).toBe(false);
  expect(requirementMet({ kind: "submit" }, { ...none, submitted: true })).toBe(true);
  expect(requirementMet({ kind: "score" , min: 7 }, { ...none, submitted: true, score: 6.5 })).toBe(false);
  expect(requirementMet({ kind: "score", min: 7 }, { ...none, submitted: true, score: 7 })).toBe(true);
  expect(requirementMet({ kind: "score", min: 7 }, none)).toBe(false);
});

test("a teacher can only pick a requirement that fits the item type", () => {
  expect(cleanRequirement("assignment", "min_score:8")).toBe("min_score:8");
  expect(cleanRequirement("page", "must_view")).toBe("must_view");
  expect(cleanRequirement("header", null)).toBeNull();
  expect(() => cleanRequirement("page", "must_submit")).toThrow("not available");
  expect(() => cleanRequirement("header", "must_view")).toThrow("not available");
  expect(() => cleanRequirement("assignment", "min_score:-1")).toThrow("score");
});

test("a module with no requirements has no progress; with some, it goes not started, in progress, complete", () => {
  const m = mod(1, { items: [item(1), item(2, "must_view"), item(3, "must_submit")] });
  expect(states([mod(1, { items: [item(1)] })]).get(1)!.state).toBe("none");
  expect(states([m]).get(1)!.state).toBe("not_started");
  expect(states([m], { 2: { viewed: true } }).get(1)!.state).toBe("in_progress");
  expect(states([m], { 2: { viewed: true }, 3: { submitted: true } }).get(1)!.state).toBe("complete");
});

test("an item that is not published does not count towards the module", () => {
  const m = mod(1, { items: [item(1, "must_view"), item(2, "must_submit", false)] });
  expect(states([m], { 1: { viewed: true } }).get(1)!.state).toBe("complete");
});

test("an unlock date in the future locks the module and everything in it", () => {
  const m = mod(1, { unlockAt: D(31), items: [item(1), item(2, "must_view")] });
  const s = states([m]).get(1)!;
  expect(s.state).toBe("locked");
  expect(s.reason).toContain("31 Aug 2026");
  expect([...s.items.values()].every((i) => i.locked)).toBe(true);
  expect(states([mod(1, { unlockAt: D(26), items: [item(1)] })]).get(1)!.state).toBe("none"); // unlocks today
});

test("a module stays locked until every prerequisite module is complete", () => {
  const first = mod(1, { items: [item(1, "must_view")] });
  const second = mod(2, { prereqIds: [1], items: [item(2)] });
  expect(states([first, second]).get(2)!.state).toBe("locked");
  expect(states([first, second]).get(2)!.reason).toBe("Prerequisites: M1");
  expect(states([first, second], { 1: { viewed: true } }).get(2)!.state).toBe("none");
  // a prerequisite with no requirements is already complete; an unpublished one is ignored
  expect(states([mod(1, { items: [item(1)] }), second]).get(2)!.state).toBe("none");
  expect(states([mod(1, { published: false, items: [item(1, "must_view")] }), second]).get(2)!.state).toBe("none");
});

test("in a sequential module, a required item waits for the required items before it", () => {
  const m = mod(1, { requireSequential: true, items: [item(1, "must_view"), item(2), item(3, "must_view"), item(4, "must_submit")] });
  const lock = (facts: Record<number, Partial<Facts>>) => [...states([m], facts).get(1)!.items].map(([id, s]) => [id, s.locked]);
  expect(lock({})).toEqual([[1, false], [2, false], [3, true], [4, true]]);
  expect(lock({ 1: { viewed: true } })).toEqual([[1, false], [2, false], [3, false], [4, true]]);
  expect(states([{ ...m, requireSequential: false }]).get(1)!.items.get(3)!.locked).toBe(false);
});

test("moving an item puts it at the new place and keeps the rest in order", () => {
  expect(placeAt([1, 2, 3, 4], 4, 0)).toEqual([4, 1, 2, 3]);
  expect(placeAt([1, 2, 3, 4], 1, 2)).toEqual([2, 3, 1, 4]);
  expect(placeAt([1, 2, 3], 2, 99)).toEqual([1, 3, 2]);
  expect(placeAt([1, 2, 3], 2, -5)).toEqual([2, 1, 3]);
  expect(placeAt([1, 2], 9, 0)).toEqual([9, 1, 2]); // an item from another module
});
