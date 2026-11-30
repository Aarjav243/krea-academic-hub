import { authorize } from "@/lib/authorize";
import { creditTracker } from "@/lib/credits";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { markList, type Taken } from "@/lib/mark-list";

const KIND_LABEL = { MAJOR: "Major", MINOR: "Minor", CONCENTRATION: "Concentration" } as const;

// A student's own record: profile, programs (in order) and every course taken, each with its latest final grade.
// Not exported: the two loaders below check who is asking first.
async function record(studentId: number, today: Date) {
  const profile = await db.studentProfile.findUniqueOrThrow({
    where: { userId: studentId },
    include: { user: { select: { name: true, email: true } }, programs: { include: { program: true }, orderBy: { position: "asc" } } },
  });
  const enrolled = await db.enrollment.findMany({
    where: { userId: studentId, role: "STUDENT", status: "ACTIVE", section: { term: { startDate: { lte: today } } } }, // registered but not started terms are not "in progress"
    include: { finalGrades: { orderBy: { id: "desc" }, take: 1 }, section: { include: { term: true, course: { include: { tags: true } } } } },
  });
  const programs = profile.programs.map((p) => p.program);
  const courses = enrolled.map((e) => {
    const c = e.section.course;
    const isCore = c.code.startsWith("KCCS");
    // Same "first program wins" rule as the credit tracker.
    const first = programs.find((p) => c.tags.some((t) => t.programId === p.id));
    return { e, c, isCore, tags: c.tags.map((t) => ({ programId: t.programId, tag: t.tag })), type: isCore ? "Core" : first ? KIND_LABEL[first.kind] : "Elective", letter: e.finalGrades[0]?.letter ?? null };
  });
  return { profile, programs, courses };
}

// Grades & Credits: the mark list, with TGPA / CGPA per term (task 2.21).
export async function loadGradesCredits() {
  const actor = await authorize("register"); // students only
  await authorize("records.read", { studentId: actor.id });
  const { profile, programs, courses } = await record(actor.id, await getToday());
  const taken: Taken[] = courses.map(({ e, c, type, letter }) => ({
    enrollmentId: e.id, courseId: c.id, code: c.code, title: c.title, credits: c.credits, type, termId: e.section.termId, termName: e.section.term.name, termStart: e.section.term.startDate,
    letter, trajectory: e.finalGrades[0]?.trajectory ?? null,
  }));
  const list = markList(taken);
  const majors = programs.filter((p) => p.kind === "MAJOR").map((p) => p.name);
  const minor = programs.find((p) => p.kind === "MINOR")?.name;
  const concentration = programs.find((p) => p.kind === "CONCENTRATION")?.name;
  const specialisation = [majors.length ? `${majors.length > 1 ? "Majors" : "Major"}: ${majors.join(", ")}` : "", minor ? `Minor: ${minor}` : "", concentration ? `Concentration: ${concentration}` : ""].filter(Boolean).join(" · ");
  return { info: { rollNo: profile.rollNo, name: profile.user.name, email: profile.user.email, specialisation }, ...list, types: [...new Set(taken.map((t) => t.type))] };
}

// Credit tracker: done / in progress / still needed for each bucket (task 2.22).
export async function loadCreditTracker() {
  const actor = await authorize("register");
  await authorize("records.read", { studentId: actor.id });
  const { profile, programs, courses } = await record(actor.id, await getToday());
  const ids = programs.map((p) => p.id);
  const catalog = await db.course.findMany({ where: { OR: [{ code: { startsWith: "KCCS" } }, { tags: { some: { programId: { in: ids } } } }] }, include: { tags: true } });
  return creditTracker({
    degreeYears: profile.degreeYears === 3 ? 3 : 4,
    programs: programs.map((p) => ({ id: p.id, kind: p.kind })),
    attempts: courses.map(({ c, isCore, tags, letter }) => ({ courseId: c.id, code: c.code, credits: c.credits, isCore, tags, letter })),
    catalog: catalog.map((c) => ({ courseId: c.id, code: c.code, credits: c.credits, isCore: c.code.startsWith("KCCS"), tags: c.tags.map((t) => ({ programId: t.programId, tag: t.tag })) })),
  });
}
