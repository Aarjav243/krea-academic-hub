// Builds the whole made-up dataset in memory (no database). Same numbers every run: fixed random seed.
// insert.ts writes the result to the database. Grades, attendance and Canvas content come in later phases.
import {
  BLOCKS, CONCENTRATIONS, COURSE_NUMBERS, CROSS_LISTED, DAY_PAIRS, DISCIPLINES, FIRST_NAMES, GENERIC_ROOMS,
  KCCS_TITLES, LAB_ROOMS, LAST_NAMES, PREREQ_OF, levelOf,
} from "./catalog";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";

export const DEMO_TODAY = new Date(Date.UTC(2026, 7, 26)); // Wed 26 Aug 2026, week 8 of the current trimester
export const MEERA_ROLL = "SIASUG2024-117";
export const SECTION_SIZE = 40;

// ── random numbers ──
export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rng = () => number;
export const int = (r: Rng, n: number) => Math.floor(r() * n);
export const pick = <T,>(r: Rng, xs: T[]): T => xs[int(r, xs.length)];
function shuffle<T>(r: Rng, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(r, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function weighted<T>(r: Rng, xs: T[], w: (x: T) => number): T {
  if (!xs.length) throw new Error("Seed: weighted() was given an empty list.");
  const total = xs.reduce((s, x) => s + w(x), 0);
  let n = r() * total;
  for (const x of xs) if ((n -= w(x)) < 0) return x;
  return xs[xs.length - 1];
}

// ── row types (ids are chosen here, so insert.ts needs no lookups) ──
export type UserRow = { id: number; email: string; name: string };
export type PlanTerm = { id: number; name: string; startDate: Date; endDate: Date; ay: number; slot: number };
export type PlanCourse = {
  id: number; code: string; crossCode: string | null; title: string; credits: number;
  disciplineId: number | null; level: number; kccs: boolean; prereqId: number | null;
};
export type PlanSection = {
  id: number; courseId: number; termId: number; code: string; letter: string; batch: number;
  studentIds: number[]; teacherId: number; taId: number | null;
};

export type Plan = {
  disciplines: { id: number; code: string; name: string }[];
  users: UserRow[];
  siteRoles: { userId: number; kind: "ADMIN" | "HOD"; disciplineId: number | null }[];
  programs: { id: number; name: string; kind: "MAJOR" | "MINOR" | "CONCENTRATION"; disciplineId: number | null }[];
  profiles: { id: number; userId: number; rollNo: string; batchYear: number; degreeYears: number }[];
  studentPrograms: { studentId: number; programId: number; position: number }[];
  terms: PlanTerm[];
  courses: PlanCourse[];
  tags: { courseId: number; programId: number; tag: "R" | "E" }[];
  prerequisites: { courseId: number; requiresId: number }[];
  sections: PlanSection[];
  slots: { id: number; sectionId: number; dayOfWeek: number; startTime: string; endTime: string; room: string }[];
  enrollments: { id: number; userId: number; sectionId: number; role: "STUDENT" | "TA" | "TEACHER" }[];
  overloadUses: { studentId: number; termId: number }[];
  registrationWindow: { termId: number; opensAt: Date; closesAt: Date };
  retakes: { userId: number; courseId: number; fromTermId: number; toTermId: number }[]; // the first attempt gets an E, the later one a pass
  currentTermId: number;
  nextTermId: number;
  stats: { clashedStudentSections: number };
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const BATCH_SIZES: Record<number, number> = { 2023: 240, 2024: 260, 2025: 270, 2026: 250 };
const CURRENT_AY = 2026;

export function buildPlan(): Plan {
  const r = mulberry32(20260826);
  let nextId = 1;

  // ── disciplines and programs ──
  const disciplines = DISCIPLINES.map((d, i) => ({ id: i + 1, code: d.code, name: d.name }));
  const programs: Plan["programs"] = [];
  const majorOf = disciplines.map((d) => { programs.push({ id: programs.length + 1, name: d.name, kind: "MAJOR", disciplineId: d.id }); return programs.length; });
  const minorOf = disciplines.map((d) => { programs.push({ id: programs.length + 1, name: d.name, kind: "MINOR", disciplineId: d.id }); return programs.length; });
  const concIds = CONCENTRATIONS.map((n) => { programs.push({ id: programs.length + 1, name: n, kind: "CONCENTRATION", disciplineId: null }); return programs.length; });

  // ── people ──
  const users: UserRow[] = [];
  const usedEmails = new Set<string>(DEMO_ACCOUNTS.map((a) => a.email));
  const emailFor = (name: string) => {
    const base = name.replace(/^(Dr\.|Prof\.) /, "").toLowerCase().replace(/[^a-z ]/g, "").replace(/ /g, ".");
    let email = `${base}@demo.krea-hub.test`;
    for (let n = 2; usedEmails.has(email); n++) email = `${base}${n}@demo.krea-hub.test`;
    usedEmails.add(email);
    return email;
  };
  const addUser = (name: string, email?: string) => {
    const u = { id: nextId++, name, email: email ?? emailFor(name) };
    users.push(u);
    return u.id;
  };
  const randomName = () => `${pick(r, FIRST_NAMES)} ${pick(r, LAST_NAMES)}`;
  const demo = (role: string) => DEMO_ACCOUNTS.find((a) => a.role === role)!;

  const siteRoles: Plan["siteRoles"] = [];
  const adminId = addUser(demo("Admin").name, demo("Admin").email);
  siteRoles.push({ userId: adminId, kind: "ADMIN", disciplineId: null });

  // professors: the first one in each discipline is its HOD
  const profsOf: number[][] = disciplines.map(() => []);
  const profDisc = new Map<number, number>();
  const totalWeight = DISCIPLINES.reduce((s, d) => s + d.weight, 0);
  disciplines.forEach((d, di) => {
    const n = 3 + Math.round((DISCIPLINES[di].weight * (126 - 54)) / totalWeight);
    for (let k = 0; k < n; k++) {
      let id: number;
      if (di === 0 && k === 0) id = addUser(demo("HOD").name, demo("HOD").email);
      else if (di === 0 && k === 1) id = addUser(demo("Professor").name, demo("Professor").email);
      else id = addUser(`${k === 0 ? "Prof." : "Dr."} ${randomName()}`);
      if (k === 0) siteRoles.push({ userId: id, kind: "HOD", disciplineId: d.id });
      profsOf[di].push(id);
      profDisc.set(id, di);
    }
  });
  const arjunId = profsOf[0][1];
  const allProfs = profsOf.flat();

  // teaching assistants: 40, spread over disciplines by weight
  const tas: { id: number; disc: number }[] = [];
  for (let k = 0; k < 40; k++) {
    const di = k < 18 ? k : weightedDisc(r);
    const id = k === 0 ? addUser(demo("TA").name, demo("TA").email) : addUser(randomName());
    tas.push({ id, disc: k === 0 ? 0 : di });
  }
  const kavyaId = tas[0].id;

  // ── terms ──
  const terms: PlanTerm[] = [];
  for (let ay = 2023; ay <= CURRENT_AY; ay++) {
    for (let slot = 1; slot <= 3; slot++) {
      if (ay === CURRENT_AY && slot > 2) break;
      const [sm, sd, em, ed] = slot === 1 ? [6, 6, 8, 18] : slot === 2 ? [9, 5, 11, 18] : [0, 11, 3, 2];
      const start = new Date(Date.UTC(ay + (slot === 3 ? 1 : 0), sm, sd));
      const end = new Date(Date.UTC(ay + (slot === 3 ? 1 : 0), em, ed));
      const nums: number[] = [];
      for (let b = 2023; b <= ay; b++) if (3 * (ay - b) + slot <= 12) nums.push(3 * (ay - b) + slot);
      const yy = (n: number) => String(n % 100).padStart(2, "0");
      const name = `SIAS AY ${ay}-${yy(ay + 1)} - Trimester ${nums.sort((a, b) => a - b).join(" / ")} /PhD (${start.getUTCDate()}${MONTHS[start.getUTCMonth()]}${yy(start.getUTCFullYear())}-${end.getUTCDate()}${MONTHS[end.getUTCMonth()]}${yy(end.getUTCFullYear())})`;
      terms.push({ id: terms.length + 1, name, startDate: start, endDate: end, ay, slot });
    }
  }
  const currentTermIdx = terms.findIndex((t) => t.ay === CURRENT_AY && t.slot === 1);
  const nextTermIdx = currentTermIdx + 1;

  // ── courses ──
  const courses: PlanCourse[] = [];
  const kccsIdx: number[] = KCCS_TITLES.map((title, i) => {
    courses.push({ id: courses.length + 1, code: `KCCS${101 + i}`, crossCode: null, title, credits: 3, disciplineId: null, level: 1, kccs: true, prereqId: null });
    return courses.length - 1;
  });
  const discCourses: number[][] = disciplines.map((d, di) => {
    const spec = DISCIPLINES[di];
    return COURSE_NUMBERS.map((n, k) => {
      const title = k < 10 ? spec.titles[k] : k === 10 ? `Special Topics in ${d.name}` : `Capstone Project in ${d.name}`;
      const code = `${d.code}${n}`;
      courses.push({ id: courses.length + 1, code, crossCode: CROSS_LISTED.find((p) => p[0] === code)?.[1] ?? null, title, credits: 4, disciplineId: d.id, level: levelOf(n), kccs: false, prereqId: null });
      return courses.length - 1;
    });
  });
  const byCode = new Map(courses.map((c, i) => [c.code, i]));
  const prerequisites: Plan["prerequisites"] = [];
  disciplines.forEach((d) => {
    for (const [n, need] of Object.entries(PREREQ_OF)) {
      const c = courses[byCode.get(`${d.code}${n}`)!];
      const req = courses[byCode.get(`${d.code}${need}`)!];
      c.prereqId = req.id;
      prerequisites.push({ courseId: c.id, requiresId: req.id });
    }
  });

  const tags: Plan["tags"] = [];
  disciplines.forEach((d, di) => {
    COURSE_NUMBERS.forEach((n, k) => {
      const c = courses[discCourses[di][k]];
      tags.push({ courseId: c.id, programId: majorOf[di], tag: n === 404 ? "E" : "R" });
      tags.push({ courseId: c.id, programId: minorOf[di], tag: n < 200 ? "R" : "E" });
      if (c.crossCode) {
        const other = disciplines.findIndex((x) => c.crossCode!.startsWith(x.code));
        tags.push({ courseId: c.id, programId: majorOf[other], tag: "E" });
        tags.push({ courseId: c.id, programId: minorOf[other], tag: "E" });
      }
    });
  });

  // ── students ──
  type Student = {
    userId: number; profileId: number; batch: number; degreeYears: number; roll: string;
    majors: number[]; minor: number | null; taken: Map<number, number>; overloads: number;
  };
  const students: Student[] = [];
  const profiles: Plan["profiles"] = [];
  const studentPrograms: Plan["studentPrograms"] = [];
  for (const batch of [2023, 2024, 2025, 2026]) {
    for (let n = 1; n <= BATCH_SIZES[batch]; n++) {
      const roll = `SIASUG${batch}-${String(n).padStart(3, "0")}`;
      const isMeera = roll === MEERA_ROLL;
      const userId = isMeera ? addUser(demo("Student").name, demo("Student").email) : addUser(randomName());
      const degreeYears = batch === 2023 || r() < 0.8 || isMeera ? 4 : 3;
      let majors = [weightedDisc(r)];
      if (r() < 0.12) { let d2 = weightedDisc(r); while (d2 === majors[0]) d2 = weightedDisc(r); majors = [majors[0], d2]; }
      let minor: number | null = r() < 0.55 ? int(r, 18) : null;
      if (minor !== null && majors.includes(minor)) minor = null;
      const conc = r() < 0.2 ? pick(r, concIds) : null;
      if (isMeera) { majors = [0]; minor = 1; }
      const profileId = profiles.length + 1;
      profiles.push({ id: profileId, userId, rollNo: roll, batchYear: batch, degreeYears });
      let pos = 0;
      for (const m of majors) studentPrograms.push({ studentId: profileId, programId: majorOf[m], position: pos++ });
      if (minor !== null) studentPrograms.push({ studentId: profileId, programId: minorOf[minor], position: pos++ });
      if (conc !== null && !isMeera) studentPrograms.push({ studentId: profileId, programId: conc, position: pos++ });
      students.push({ userId, profileId, batch, degreeYears, roll, majors, minor, taken: new Map(), overloads: 0 });
    }
  }
  const meera = students.find((s) => s.roll === MEERA_ROLL)!;

  // ── who takes what, term by term ──
  const kccsOrders = [0, 1, 2].map(() => shuffle(r, kccsIdx));
  const trimesterOf = (s: Student, t: PlanTerm) => 3 * (t.ay - s.batch) + t.slot;
  const present = (s: Student, t: PlanTerm) => { const n = trimesterOf(s, t); return n >= 1 && n <= s.degreeYears * 3; };
  // one term's picks: termIdx -> student -> course indexes
  const picks: Map<Student, number[]>[] = terms.map(() => new Map());
  const overloadUses: Plan["overloadUses"] = [];

  // Courses offered to a batch in a term: this year's level, plus one older level as catch-up.
  const offeredCache = new Map<string, Set<number>>();
  const offeredFor = (termIdx: number, batch: number) => {
    const key = `${termIdx}:${batch}`;
    let set = offeredCache.get(key);
    if (set) return set;
    set = new Set();
    const year = Math.ceil((3 * (terms[termIdx].ay - batch) + terms[termIdx].slot) / 3);
    disciplines.forEach((_, di) => {
      const lvl = (k: number) => levelOf(COURSE_NUMBERS[k]);
      discCourses[di].forEach((ci, k) => { if (lvl(k) === year) set!.add(ci); });
      const older = discCourses[di].filter((_, k) => lvl(k) < year);
      if (older.length) set.add(older[(termIdx + di) % older.length]);
    });
    offeredCache.set(key, set);
    return set;
  };

  const data202 = byCode.get("DATA202")!;
  for (let ti = 0; ti <= nextTermIdx; ti++) {
    const term = terms[ti];
    for (const s of students) {
      if (!present(s, term)) continue;
      const tri = trimesterOf(s, term);
      const year = Math.ceil(tri / 3);
      const chosen: number[] = [];
      if (tri <= 6) {
        const o = kccsOrders[s.userId % 3];
        chosen.push(o[(tri - 1) * 2], o[(tri - 1) * 2 + 1]);
      }
      let need = tri <= 6 ? 2 : 3;
      if (tri > 6 && r() < 0.2) need = 4;
      else if (tri <= 6 && s.overloads < 2 && ti <= currentTermIdx && r() < 0.03) { need = 3; s.overloads++; overloadUses.push({ studentId: s.profileId, termId: term.id }); }
      const disc: number[] = [];
      if (s === meera) {
        if (tri === 1) disc.push(byCode.get("DATA101")!, byCode.get("ECON101")!);
        if (tri === 2) disc.push(byCode.get("DATA102")!, byCode.get("ECON102")!);
        if (tri === 3) disc.push(byCode.get("DATA110")!);
        if (tri === 7) disc.push(data202);
      }
      const offered = offeredFor(ti, s.batch);
      const canTake = (ci: number, strict: boolean) => {
        const c = courses[ci];
        if (c.kccs || s.taken.has(ci) || disc.includes(ci) || c.level > year) return false;
        if (s === meera && ci === data202 && tri !== 7) return false;
        if (c.prereqId !== null) {
          const pi = c.prereqId - 1;
          const when = s.taken.get(pi);
          if (when === undefined || when >= ti) return false;
        }
        return strict ? offered.has(ci) : true;
      };
      const weight = (ci: number) => {
        const di = courses[ci].disciplineId! - 1;
        return s.majors.includes(di) ? 6 : s.minor === di ? 3 : 1;
      };
      while (disc.length < need) {
        let pool = discCourses.flat().filter((ci) => canTake(ci, true));
        if (!pool.length) pool = discCourses.flat().filter((ci) => canTake(ci, false));
        disc.push(weighted(r, pool, weight));
      }
      for (const ci of [...chosen, ...disc]) s.taken.set(ci, ti);
      picks[ti].set(s, [...chosen, ...disc]);
    }
  }

  // A few students fail one course and retake it later: the first attempt will get an E when grades are seeded.
  // The retake joins a group of the same batch that already runs that course in the later term.
  const retakes = new Map<Student, { courseIdx: number; from: number; to: number }>();
  for (const s of shuffle(r, students)) {
    if (retakes.size >= 30) break;
    if (s === meera) continue;
    for (let from = 1; from < currentTermIdx; from++) {
      const mine = picks[from].get(s)?.filter((ci) => !courses[ci].kccs);
      if (!mine?.length) continue;
      const ci = pick(r, mine);
      for (let to = from + 1; to <= currentTermIdx; to++) {
        const list = picks[to].get(s);
        if (!list) continue;
        const credits = list.reduce((sum, c) => sum + courses[c].credits, 0) + courses[ci].credits;
        const groupExists = [...picks[to]].some(([o, l]) => o !== s && o.batch === s.batch && l.includes(ci));
        const blocks = [...s.taken].some(([c2, t2]) => t2 > from && t2 <= to && courses[c2].prereqId === courses[ci].id);
        if (credits <= 16 && groupExists && !blocks && !retakes.has(s)) {
          list.push(ci);
          retakes.set(s, { courseIdx: ci, from, to });
          break;
        }
      }
      if (retakes.has(s)) break;
    }
  }

  // ── sections: split each (course, term, batch) group into classes of at most 40 ──
  const sections: PlanSection[] = [];
  const letterCount = new Map<string, number>();
  for (let ti = 0; ti <= nextTermIdx; ti++) {
    const groups = new Map<string, { ci: number; batch: number; members: Student[] }>();
    for (const [s, list] of picks[ti]) for (const ci of list) {
      const key = `${ci}:${s.batch}`;
      if (!groups.has(key)) groups.set(key, { ci, batch: s.batch, members: [] });
      groups.get(key)!.members.push(s);
    }
    // A handful of students in one batch join the same course's bigger class (any batch), so no class runs almost empty.
    const MIN_CLASS = 8;
    const byCourse = new Map<number, { ci: number; batch: number; members: Student[] }[]>();
    for (const g of groups.values()) (byCourse.get(g.ci) ?? byCourse.set(g.ci, []).get(g.ci)!).push(g);
    for (const list of byCourse.values()) {
      list.sort((a, b) => b.members.length - a.members.length);
      const home = list[0];
      for (const g of list.slice(1)) {
        if (g.members.length < MIN_CLASS) {
          home.members.push(...g.members);
          groups.delete(`${g.ci}:${g.batch}`);
        }
      }
    }
    const ordered = [...groups.values()].sort((a, b) => a.ci - b.ci || a.batch - b.batch);
    for (const g of ordered) {
      const members = shuffle(r, g.members);
      if (ti === currentTermIdx && g.ci === data202 && g.batch === 2024) members.sort((a, b) => Number(b === meera) - Number(a === meera));
      const n = Math.ceil(members.length / SECTION_SIZE);
      const size = Math.ceil(members.length / n);
      for (let k = 0; k < n; k++) {
        const lk = `${g.ci}:${ti}`;
        const li = letterCount.get(lk) ?? 0;
        letterCount.set(lk, li + 1);
        const letter = String.fromCharCode(65 + li);
        const t = 3 * (terms[ti].ay - g.batch) + terms[ti].slot;
        sections.push({
          id: sections.length + 1, courseId: courses[g.ci].id, termId: terms[ti].id,
          code: `${courses[g.ci].code}_SIASUG ${g.batch}-${String((g.batch + 4) % 100).padStart(2, "0")}_T${t}_${letter}`,
          letter, batch: g.batch,
          studentIds: ti === nextTermIdx ? [] : members.slice(k * size, (k + 1) * size).map((m) => m.userId),
          teacherId: 0, taId: null,
        });
      }
    }
  }
  const demandOf = (sec: PlanSection) => sec.studentIds.length;

  // ── teachers and TAs ──
  const meeraSection = sections.find((s) => s.termId === terms[currentTermIdx].id && s.courseId === courses[data202].id && s.studentIds.includes(meera.userId))!;
  for (const term of terms) {
    const secs = sections.filter((s) => s.termId === term.id);
    const load = new Map<number, number>();
    const take = (pool: number[]) => {
      const min = Math.min(...pool.map((p) => load.get(p) ?? 0));
      const best = pool.filter((p) => (load.get(p) ?? 0) === min);
      const p = pick(r, best);
      load.set(p, (load.get(p) ?? 0) + 1);
      return p;
    };
    const discSecs = secs.filter((s) => !courses[s.courseId - 1].kccs);
    for (const s of discSecs) {
      if (s === meeraSection) { s.teacherId = arjunId; load.set(arjunId, (load.get(arjunId) ?? 0) + 1); }
    }
    for (const s of discSecs) if (!s.teacherId) s.teacherId = take(profsOf[courses[s.courseId - 1].disciplineId! - 1]);
    for (const s of secs.filter((s) => courses[s.courseId - 1].kccs)) s.teacherId = take(allProfs);
  }
  {
    const secs = sections.filter((s) => s.termId === terms[currentTermIdx].id && demandOf(s) >= 20 && s !== meeraSection).sort((a, b) => demandOf(b) - demandOf(a));
    const load = new Map<number, number>([[kavyaId, 1]]);
    meeraSection.taId = kavyaId;
    const free = () => tas.filter((t) => (load.get(t.id) ?? 0) < 3);
    for (const s of secs) {
      if (s.taId) continue;
      const di = courses[s.courseId - 1].disciplineId;
      const pool = free().filter((t) => di !== null && t.disc === di - 1);
      if (!pool.length) continue; // ponytail: sections without a free TA in the same discipline go without one
      const t = pool.reduce((a, b) => ((load.get(a.id) ?? 0) <= (load.get(b.id) ?? 0) ? a : b));
      s.taId = t.id;
      load.set(t.id, (load.get(t.id) ?? 0) + 1);
    }
  }

  // ── timetable: two meetings a week, no clash for a student, teacher, TA or room ──
  const slots: Plan["slots"] = [];
  let clashed = 0;
  const bit = (day: number, block: number) => 1 << ((day - 1) * 5 + block);
  const comboMask = (pair: number, block: number) => bit(DAY_PAIRS[pair][0], block) | bit(DAY_PAIRS[pair][1], block);
  const combos: { pair: number; block: number; mask: number }[] = [];
  for (let p = 0; p < DAY_PAIRS.length; p++) for (let b = 0; b < BLOCKS.length; b++) combos.push({ pair: p, block: b, mask: comboMask(p, b) });

  for (let ti = 0; ti <= nextTermIdx; ti++) {
    const secs = sections.filter((s) => s.termId === terms[ti].id);
    const occ = new Map<number, number>(); // student/teacher/TA -> busy cells
    const roomBusy = new Map<string, number>();
    const chosen = new Map<PlanSection, { combo: (typeof combos)[number]; room: string }>();
    const people = (s: PlanSection) => [...s.studentIds, s.teacherId, ...(s.taId ? [s.taId] : [])];
    const roomsFor = (s: PlanSection) => {
      const di = courses[s.courseId - 1].disciplineId;
      const labs = di === null ? [] : LAB_ROOMS[disciplines[di - 1].code] ?? [];
      const generic = shuffle(r, GENERIC_ROOMS);
      return [...labs, ...generic];
    };
    const place = (s: PlanSection) => {
      const staff = new Set([s.teacherId, s.taId]);
      const rooms = roomsFor(s);
      let best: { combo: (typeof combos)[number]; room: string; cost: number } | null = null;
      // DATA202 A (the demo story) must meet on Wednesdays, so "today" (Wed 26 Aug) has a session.
      for (const combo of shuffle(r, s === meeraSection ? combos.filter((c) => DAY_PAIRS[c.pair].includes(3)) : combos)) {
        let cost = 0;
        for (const id of people(s)) if ((occ.get(id) ?? 0) & combo.mask) cost += staff.has(id) ? 1000 : 1;
        const room = rooms.find((rm) => !((roomBusy.get(rm) ?? 0) & combo.mask));
        if (!room) cost += 1000;
        if (!best || cost < best.cost) best = { combo, room: room ?? rooms[0], cost };
        if (cost === 0) break;
      }
      chosen.set(s, best!);
      for (const id of people(s)) occ.set(id, (occ.get(id) ?? 0) | best!.combo.mask);
      roomBusy.set(best!.room, (roomBusy.get(best!.room) ?? 0) | best!.combo.mask);
    };
    const unplace = (s: PlanSection) => {
      const c = chosen.get(s)!;
      for (const id of people(s)) occ.set(id, (occ.get(id) ?? 0) & ~c.combo.mask);
      roomBusy.set(c.room, (roomBusy.get(c.room) ?? 0) & ~c.combo.mask);
    };
    const mine = new Map<number, PlanSection[]>(); // student -> their sections this term
    for (const s of secs) for (const id of s.studentIds) (mine.get(id) ?? mine.set(id, []).get(id)!).push(s);
    // students who also sit in another section that shares a time cell with this one
    const clashCount = (s: PlanSection) => {
      const m = chosen.get(s)!.combo.mask;
      return s.studentIds.filter((id) => mine.get(id)!.some((o) => o !== s && chosen.get(o)!.combo.mask & m)).length;
    };

    const bySize = [...secs].sort((a, b) => demandOf(b) - demandOf(a));
    for (const s of bySize) place(s);
    if (ti <= currentTermIdx) {
      for (let pass = 0; pass < 10; pass++) {
        for (const s of shuffle(r, bySize)) {
          if (clashCount(s) === 0) continue;
          unplace(s);
          place(s);
        }
      }
      for (const s of secs) clashed += clashCount(s);
    }
    for (const s of secs) {
      const c = chosen.get(s)!;
      for (const day of DAY_PAIRS[c.combo.pair]) slots.push({ id: slots.length + 1, sectionId: s.id, dayOfWeek: day, startTime: BLOCKS[c.combo.block][0], endTime: BLOCKS[c.combo.block][1], room: c.room });
    }
  }

  // ── enrolments ──
  const enrollments: Plan["enrollments"] = [];
  for (const s of sections) {
    for (const id of s.studentIds) enrollments.push({ id: enrollments.length + 1, userId: id, sectionId: s.id, role: "STUDENT" });
    enrollments.push({ id: enrollments.length + 1, userId: s.teacherId, sectionId: s.id, role: "TEACHER" });
    if (s.taId) enrollments.push({ id: enrollments.length + 1, userId: s.taId, sectionId: s.id, role: "TA" });
  }

  const next = terms[nextTermIdx];
  return {
    disciplines, users, siteRoles, programs, profiles, studentPrograms, terms, courses, tags, prerequisites,
    sections, slots, enrollments, overloadUses,
    retakes: [...retakes].map(([st, x]) => ({ userId: st.userId, courseId: courses[x.courseIdx].id, fromTermId: terms[x.from].id, toTermId: terms[x.to].id })),
    registrationWindow: { termId: next.id, opensAt: new Date(Date.UTC(2026, 7, 17)), closesAt: new Date(Date.UTC(2026, 8, 4)) },
    currentTermId: terms[currentTermIdx].id, nextTermId: next.id, stats: { clashedStudentSections: clashed },
  };

  function weightedDisc(rr: Rng) {
    return weighted(rr, disciplines.map((_, i) => i), (i) => DISCIPLINES[i].weight);
  }
}
