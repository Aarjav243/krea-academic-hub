import { expect, test } from "vitest";
import { creditTracker, type TrackerCourse } from "./credits";

const MAJOR = { id: 1, kind: "MAJOR" as const };
const MAJOR2 = { id: 2, kind: "MAJOR" as const };
const MINOR = { id: 3, kind: "MINOR" as const };
const CONC = { id: 4, kind: "CONCENTRATION" as const };

let n = 0;
const course = (code: string, credits: number, tags: [number, "R" | "E"][] = [], isCore = false): TrackerCourse => ({
  courseId: ++n, code, credits, isCore, tags: tags.map(([programId, tag]) => ({ programId, tag })),
});
const with_ = (c: TrackerCourse, letter: string | null) => ({ ...c, letter });

test("requirements: 4-year single major with minor and concentration", () => {
  const t = creditTracker({ degreeYears: 4, programs: [MAJOR, MINOR, CONC], attempts: [], catalog: [] });
  expect(t.total.required).toBe(160);
  expect(t.buckets.core.required).toBe(36);
  expect(t.buckets.major.required).toBe(80);
  expect(t.buckets.minor?.required).toBe(32);
  expect(t.buckets.concentration?.required).toBe(16);
  expect(t.buckets.electives.required).toBe(0); // 160 - 36 - 80 - 32 - 16 < 0
});

test("requirements: 3-year, and a student with no minor has no minor bucket", () => {
  const t = creditTracker({ degreeYears: 3, programs: [MAJOR], attempts: [], catalog: [] });
  expect(t.total.required).toBe(120);
  expect(t.buckets.major.required).toBe(60);
  expect(t.buckets.minor).toBeUndefined();
  expect(t.buckets.concentration).toBeUndefined();
  expect(t.buckets.electives.required).toBe(24); // 120 - 36 - 60
});

test("double major: two majors, 48 each for 3-year and 64 each for 4-year", () => {
  const four = creditTracker({ degreeYears: 4, programs: [MAJOR, MAJOR2], attempts: [], catalog: [] });
  expect([four.buckets.major.required, four.buckets.major2?.required]).toEqual([64, 64]);
  expect(four.buckets.electives.required).toBe(0); // 160 - 36 - 128 < 0
  const three = creditTracker({ degreeYears: 3, programs: [MAJOR, MAJOR2], attempts: [], catalog: [] });
  expect([three.buckets.major.required, three.buckets.major2?.required]).toEqual([48, 48]);
  expect(three.buckets.electives.required).toBe(0); // 120 - 36 - 96 < 0
});

test("double major: each course counts in one major only, the first one it fits", () => {
  const a = course("DATA202", 4, [[1, "R"]]);
  const b = course("ECON204", 4, [[2, "R"]]);
  const both = course("DATA206", 4, [[2, "E"], [1, "R"]]);
  const t = creditTracker({ degreeYears: 4, programs: [MAJOR, MAJOR2], attempts: [with_(a, "A"), with_(b, "B"), with_(both, "A")], catalog: [] });
  expect(t.buckets.major.done).toBe(8); // a + both (first major wins)
  expect(t.buckets.major2?.done).toBe(4); // b
  expect(t.total.done).toBe(12);
});

test("done, in progress and still needed per bucket", () => {
  const ds1 = course("DATA101", 4, [[1, "R"]]);
  const ds2 = course("DATA202", 4, [[1, "R"]]);
  const kccs = course("KCCS101", 3, [], true);
  const t = creditTracker({
    degreeYears: 4, programs: [MAJOR],
    attempts: [with_(ds1, "A"), with_(ds2, null), with_(kccs, "B")],
    catalog: [],
  });
  expect(t.buckets.major).toMatchObject({ done: 4, inProgress: 4, needed: 72 });
  expect(t.buckets.core).toMatchObject({ done: 3, inProgress: 0, needed: 33 });
  expect(t.total).toMatchObject({ done: 7, inProgress: 4, needed: 149 });
  expect(t.buckets.major.doneCourses.map((c) => c.code)).toEqual(["DATA101"]);
  expect(t.buckets.major.inProgressCourses.map((c) => c.code)).toEqual(["DATA202"]);
});

test("a failed course is not done; a retake in progress shows as in progress", () => {
  const c = course("DATA101", 4, [[1, "R"]]);
  const t = creditTracker({ degreeYears: 4, programs: [MAJOR], attempts: [with_(c, "E"), with_(c, null)], catalog: [] });
  expect(t.buckets.major).toMatchObject({ done: 0, inProgress: 4 });
  const failedOnly = creditTracker({ degreeYears: 4, programs: [MAJOR], attempts: [with_(c, "E")], catalog: [c] });
  expect(failedOnly.buckets.major.done).toBe(0);
  expect(failedOnly.buckets.major.requiredNotTaken.map((x) => x.code)).toEqual(["DATA101"]);
});

test("no double counting: a course fitting major and minor counts for the first program only", () => {
  const both = course("DATA206", 4, [[3, "E"], [1, "R"]]);
  const t = creditTracker({ degreeYears: 4, programs: [MAJOR, MINOR], attempts: [with_(both, "A")], catalog: [] });
  expect(t.buckets.major.done).toBe(4);
  expect(t.buckets.minor?.done).toBe(0);
  const reversed = creditTracker({ degreeYears: 4, programs: [MINOR, MAJOR], attempts: [with_(both, "A")], catalog: [] });
  expect(reversed.buckets.minor?.done).toBe(4);
  expect(reversed.buckets.major.done).toBe(0);
  expect(t.total.done).toBe(4);
});

test("a course tagged only for a program the student is not in is a free elective", () => {
  const other = course("ECON204", 4, [[99, "R"]]);
  const t = creditTracker({ degreeYears: 3, programs: [MAJOR], attempts: [with_(other, "B")], catalog: [] });
  expect(t.buckets.electives).toMatchObject({ done: 4, needed: 20 });
  expect(t.buckets.major.done).toBe(0);
});

test("required courses not taken: R-tagged catalog courses and core, minus done and in progress", () => {
  const r1 = course("DATA101", 4, [[1, "R"]]);
  const r2 = course("DATA202", 4, [[1, "R"]]);
  const e1 = course("DATA301", 4, [[1, "E"]]);
  const k1 = course("KCCS101", 3, [], true);
  const k2 = course("KCCS102", 3, [], true);
  const t = creditTracker({
    degreeYears: 4, programs: [MAJOR],
    attempts: [with_(r1, "A"), with_(k1, null)],
    catalog: [r1, r2, e1, k1, k2],
  });
  expect(t.buckets.major.requiredNotTaken.map((c) => c.code)).toEqual(["DATA202"]);
  expect(t.buckets.core.requiredNotTaken.map((c) => c.code)).toEqual(["KCCS102"]);
});

test("needed never goes below 0", () => {
  const cs = Array.from({ length: 10 }, (_, i) => course(`KCCS${i}`, 3, [], true));
  const t = creditTracker({ degreeYears: 4, programs: [MAJOR], attempts: cs.map((c) => with_(c, "A")), catalog: [] });
  expect(t.buckets.core).toMatchObject({ done: 30, needed: 6 });
  const more = Array.from({ length: 14 }, (_, i) => course(`KCCS9${i}`, 3, [], true));
  const over = creditTracker({ degreeYears: 4, programs: [MAJOR], attempts: more.map((c) => with_(c, "A")), catalog: [] });
  expect(over.buckets.core.needed).toBe(0);
});
