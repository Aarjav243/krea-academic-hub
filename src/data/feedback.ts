import { authorize, sectionTarget } from "@/lib/authorize";
import { getToday } from "@/lib/demo-clock";
import { db } from "@/lib/db";
import { fmtShortDate, isoDay } from "@/lib/format";
import { can } from "@/lib/permissions";
import { finalGradesSubmitted, results } from "@/lib/feedback-data";
import { sectionScope } from "./reports";

// The Feedback page. A student sees the forms of their courses this term; a professor, HOD or admin sees results for the courses in their scope.
export async function loadFeedback(sectionId?: number) {
  const actor = await authorize("account.own");
  const today = await getToday();

  const student = !actor.isStudent ? null : await (async () => {
    const mine = await db.feedbackSubmitted.findMany({ where: { userId: actor.id }, select: { formId: true } });
    const sent = new Set(mine.map((m) => m.formId));
    const forms = await db.feedbackForm.findMany({
      where: { ...(sectionId ? { sectionId } : {}), section: { enrollments: { some: { userId: actor.id, role: "STUDENT", status: "ACTIVE" } }, term: { startDate: { lte: today }, endDate: { gte: today } } } },
      include: { section: { include: { course: true } } },
      orderBy: { sectionId: "asc" },
    });
    return forms.map((f) => ({
      sectionId: f.sectionId, label: `${f.section.course.code}(${f.section.letter})`, title: f.section.course.title,
      state: sent.has(f.id) ? ("sent" as const) : f.opensAt && f.opensAt > today ? ("soon" as const) : ("open" as const),
      opens: f.opensAt ? fmtShortDate(f.opensAt) : "",
    }));
  })();

  const staff = !can(actor, "report.view", {}) ? null : await (async () => {
    const sections = await db.section.findMany({
      where: { AND: [sectionScope(actor, true), { feedbackForm: { isNot: null } }] },
      include: { course: true, term: true },
      orderBy: [{ termId: "desc" }, { code: "asc" }],
    });
    const counts = new Map((await db.feedbackResponse.groupBy({ by: ["formId"], _count: { _all: true } })).map((g) => [g.formId, g._count._all]));
    const forms = new Map((await db.feedbackForm.findMany({ where: { sectionId: { in: sections.map((s) => s.id) } }, select: { id: true, sectionId: true } })).map((f) => [f.sectionId, f.id]));
    const rows = [];
    for (const s of sections) {
      const t = { sectionId: s.id, disciplineId: s.course.disciplineId ?? undefined };
      // ponytail: only a professor's own course needs the final-grades check; one query each, and a professor has a handful
      const ok = can(actor, "feedback.results.view", t) || (actor.enrollments.some((e) => e.sectionId === s.id && e.role === "TEACHER") && can(actor, "feedback.results.view", { ...t, finalGradesSubmitted: await finalGradesSubmitted(s.id) }));
      rows.push({ sectionId: s.id, label: `${s.course.code}(${s.letter})`, title: s.course.title, term: s.term.name, ok, count: ok ? (counts.get(forms.get(s.id)!) ?? 0) : 0 });
    }
    let detail = null;
    if (sectionId) {
      const target = await sectionTarget(sectionId);
      await authorize("feedback.results.view", { ...target, finalGradesSubmitted: await finalGradesSubmitted(sectionId) });
      const r = rows.find((x) => x.sectionId === sectionId);
      detail = r ? { label: r.label, title: r.title, term: r.term, ...(await results(sectionId)) } : null;
    }
    return { rows, detail };
  })();

  return { student, staff };
}

const PAGE = 25;

// Admin: this term's sections with their feedback form (or none), response counts, and search by course.
export async function loadFeedbackAdmin(f: { q?: string; page?: number }) {
  await authorize("feedback.manage");
  const today = await getToday();
  const q = f.q?.trim();
  const where = { term: { startDate: { lte: today }, endDate: { gte: today } }, ...(q ? { OR: [{ course: { code: { contains: q.toUpperCase() } } }, { course: { title: { contains: q } } }] } : {}) };
  const total = await db.section.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const page = Math.min(Math.max(1, f.page ?? 1), pages);
  const sections = await db.section.findMany({ where, include: { course: true, feedbackForm: { include: { _count: { select: { responses: true } } } } }, orderBy: { code: "asc" }, skip: (page - 1) * PAGE, take: PAGE });
  return {
    total, page, pages, q: q ?? "",
    rows: sections.map((s) => ({
      sectionId: s.id, label: `${s.course.code}(${s.letter})`, title: s.course.title,
      form: s.feedbackForm ? { opens: s.feedbackForm.opensAt ? isoDay(s.feedbackForm.opensAt) : "", shown: s.feedbackForm.opensAt ? fmtShortDate(s.feedbackForm.opensAt) : "At once", responses: s.feedbackForm._count.responses } : null,
    })),
  };
}
