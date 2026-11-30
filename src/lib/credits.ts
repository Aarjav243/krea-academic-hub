// Credit tracker (prd.md section 9). VERIFY AGAINST OFFICIAL HANDBOOK: the numbers below are the one place to fix.
import { isPass } from "./grades";

// doubleMajor is the requirement for EACH of the two majors (48 + 48 = 96, 64 + 64 = 128).
const REQUIRED = {
  3: { total: 120, major: 60, doubleMajor: 48, minor: 24, concentration: 16, core: 36 },
  4: { total: 160, major: 80, doubleMajor: 64, minor: 32, concentration: 16, core: 36 },
} as const;

export type Program = { id: number; kind: "MAJOR" | "MINOR" | "CONCENTRATION" };
export type TrackerCourse = { courseId: number; code: string; credits: number; isCore: boolean; tags: { programId: number; tag: "R" | "E" }[] };
type CourseRef = { courseId: number; code: string; credits: number };

export type Bucket = {
  label: string;
  required: number;
  done: number;
  inProgress: number;
  needed: number; // still needed after done and in progress
  doneCourses: CourseRef[];
  inProgressCourses: CourseRef[];
  requiredNotTaken: CourseRef[];
};
export type Tracker = {
  total: { required: number; done: number; inProgress: number; needed: number };
  buckets: { core: Bucket; major: Bucket; electives: Bucket; major2?: Bucket; minor?: Bucket; concentration?: Bucket };
};
type Key = keyof Tracker["buckets"];

// programs are in the student's own order: a course that fits two goes to the first one (no double counting).
// attempts: every course the student took, letter null while it is still running. catalog: courses that could count (for "required, not taken").
export function creditTracker(input: {
  degreeYears: 3 | 4;
  programs: Program[];
  attempts: (TrackerCourse & { letter: string | null })[];
  catalog: TrackerCourse[];
}): Tracker {
  const req = REQUIRED[input.degreeYears];
  const majors = input.programs.filter((p) => p.kind === "MAJOR").length;
  const has = (kind: Program["kind"]) => input.programs.some((p) => p.kind === kind);

  const bucketOf = (c: TrackerCourse): Key => {
    if (c.isCore) return "core";
    const first = input.programs.find((p) => c.tags.some((t) => t.programId === p.id));
    if (!first) return "electives";
    if (first.kind === "MAJOR") return first === input.programs.find((p) => p.kind === "MAJOR") ? "major" : "major2";
    return first.kind === "MINOR" ? "minor" : "concentration";
  };

  const required = {
    core: req.core,
    major: majors > 1 ? req.doubleMajor : req.major,
    major2: majors > 1 ? req.doubleMajor : 0,
    minor: has("MINOR") ? req.minor : 0,
    concentration: has("CONCENTRATION") ? req.concentration : 0,
  };
  const electives = Math.max(0, req.total - required.core - required.major - required.major2 - required.minor - required.concentration);
  const labels: Record<Key, string> = { core: "Core (KCCS)", major: majors > 1 ? "Major 1" : "Major", major2: "Major 2", minor: "Minor", concentration: "Concentration", electives: "Free electives" };

  // A course is done if any attempt passed, else in progress if any attempt is still running. A failed attempt alone is neither.
  const done = new Set<number>(), running = new Set<number>();
  for (const a of input.attempts) {
    if (a.letter === null) running.add(a.courseId);
    else if (isPass(a.letter)) done.add(a.courseId);
  }
  const seen = new Map(input.attempts.map((a) => [a.courseId, a]));
  const ref = (c: TrackerCourse): CourseRef => ({ courseId: c.courseId, code: c.code, credits: c.credits });

  const make = (key: Key, requiredCredits: number): Bucket => {
    const inBucket = [...seen.values()].filter((c) => bucketOf(c) === key);
    const doneCourses = inBucket.filter((c) => done.has(c.courseId)).map(ref);
    const inProgressCourses = inBucket.filter((c) => !done.has(c.courseId) && running.has(c.courseId)).map(ref);
    const sum = (l: CourseRef[]) => l.reduce((n, c) => n + c.credits, 0);
    const mustTake = (c: TrackerCourse) => bucketOf(c) === key && (c.isCore || c.tags.some((t) => t.tag === "R" && input.programs.some((p) => p.id === t.programId)));
    return {
      label: labels[key],
      required: requiredCredits,
      done: sum(doneCourses),
      inProgress: sum(inProgressCourses),
      needed: Math.max(0, requiredCredits - sum(doneCourses) - sum(inProgressCourses)),
      doneCourses,
      inProgressCourses,
      requiredNotTaken: input.catalog.filter((c) => mustTake(c) && !done.has(c.courseId) && !running.has(c.courseId)).map(ref),
    };
  };

  const buckets: Tracker["buckets"] = { core: make("core", required.core), major: make("major", required.major), electives: make("electives", electives) };
  if (majors > 1) buckets.major2 = make("major2", required.major2);
  if (has("MINOR")) buckets.minor = make("minor", required.minor);
  if (has("CONCENTRATION")) buckets.concentration = make("concentration", required.concentration);

  const all = Object.values(buckets);
  const sumOf = (f: (b: Bucket) => number) => all.reduce((n, b) => n + f(b), 0);
  const d = sumOf((b) => b.done), p = sumOf((b) => b.inProgress);
  return { total: { required: req.total, done: d, inProgress: p, needed: Math.max(0, req.total - d - p) }, buckets };
}
