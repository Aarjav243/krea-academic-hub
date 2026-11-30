// Course Settings writes (tasks.md 3.13). Callers have already checked who may do it (see src/actions/course-settings.ts).
// Every change leaves a ChangeLog row with record type "settings".
import { db } from "./db";
import { checkCrossList, FEATURES, HOME_PAGES, LANGUAGES, navFromForm, parseSettings, TIME_ZONES, VISIBILITY } from "./course-settings";
import { pageSlug } from "./pages";
import { saveAssignment, saveGroup } from "./assignment-data";
import { saveBank, saveQuestion, saveQuiz } from "./quizzes-data";
import { isWebUrl } from "./web-url";

const log = (actorId: number, sectionId: number, oldValue: string | null, newValue: string) => db.changeLog.create({ data: { actorId, recordType: "settings", sectionId, oldValue, newValue } });

async function load(sectionId: number) {
  const s = await db.section.findUnique({ where: { id: sectionId } });
  if (!s) throw new Error("That course was not found.");
  return { ...s, settings: parseSettings(s.settingsJson) };
}
const save = (sectionId: number, settings: unknown) => db.section.update({ where: { id: sectionId }, data: { settingsJson: JSON.stringify(settings) } });

export type Details = { timeZone: string; language: string; visibility: string; description: string; homePage: string };

export async function saveDetails(x: { sectionId: number; actorId: number; details: Details }) {
  const d = x.details;
  if (!TIME_ZONES.includes(d.timeZone)) throw new Error("Choose a time zone from the list.");
  if (!LANGUAGES.includes(d.language)) throw new Error("Choose a language from the list.");
  if (!VISIBILITY.some(([k]) => k === d.visibility)) throw new Error("Choose who can see the course.");
  if (!HOME_PAGES.some(([k]) => k === d.homePage)) throw new Error("Choose a home page from the list.");
  if (d.description.length > 2000) throw new Error("The description can be at most 2000 letters.");
  const s = await load(x.sectionId);
  const changed: string[] = (["timeZone", "language", "visibility", "description"] as const).filter((k) => s.settings[k] !== d[k]);
  if (s.homePage !== d.homePage) changed.push("homePage");
  await save(x.sectionId, { ...s.settings, timeZone: d.timeZone, language: d.language, visibility: d.visibility, description: d.description });
  await db.section.update({ where: { id: x.sectionId }, data: { homePage: d.homePage } });
  if (changed.length) await log(x.actorId, x.sectionId, null, `Course details changed: ${changed.join(", ")}`);
}

export async function setCoursePublished(x: { sectionId: number; actorId: number; published: boolean }) {
  const s = await load(x.sectionId);
  if (s.published === x.published) return;
  await db.section.update({ where: { id: x.sectionId }, data: { published: x.published } });
  await log(x.actorId, x.sectionId, s.published ? "Published" : "Unpublished", x.published ? "Published" : "Unpublished");
}

export async function saveNav(x: { sectionId: number; actorId: number; order: string[]; hidden: string[] }) {
  const nav = navFromForm(x.order, x.hidden);
  const s = await load(x.sectionId);
  await db.section.update({ where: { id: x.sectionId }, data: nav });
  if (s.navHidden !== nav.navHidden) await log(x.actorId, x.sectionId, `Hidden: ${s.navHidden || "none"}`, `Hidden: ${nav.navHidden || "none"}`);
  else if (s.navOrder !== nav.navOrder) await log(x.actorId, x.sectionId, null, "Course menu reordered");
}

export async function saveFeatures(x: { sectionId: number; actorId: number; features: Record<string, boolean> }) {
  const s = await load(x.sectionId);
  const features: Record<string, boolean> = {};
  for (const [k] of FEATURES) features[k] = !!x.features[k];
  await save(x.sectionId, { ...s.settings, features });
  const changed = FEATURES.filter(([k]) => !!s.settings.features[k] !== features[k]).map(([, label]) => label);
  if (changed.length) await log(x.actorId, x.sectionId, null, `Feature options changed: ${changed.join(", ")}`);
}

// Demo only: the list is stored, nothing is actually merged. Each code must be another section of the same term.
export async function saveCrossList(x: { sectionId: number; actorId: number; codes: string[] }) {
  const s = await load(x.sectionId);
  const codes = checkCrossList(s.code, x.codes);
  const found = await db.section.findMany({ where: { code: { in: codes }, termId: s.termId }, select: { code: true } });
  const missing = codes.filter((c) => !found.some((f) => f.code === c));
  if (missing.length) throw new Error(`No section of this term has the code ${missing[0]}.`);
  await save(x.sectionId, { ...s.settings, crossList: codes });
  await log(x.actorId, x.sectionId, s.settings.crossList.join(", ") || null, codes.join(", ") || "Cross-list cleared");
}

// ── Export, Import, Copy ──
// ponytail: the file holds the syllabus, pages, announcements, assignments, quizzes, item banks and modules (headers, links, pages, assignments, quizzes).
// Assignments and quizzes come in hidden and with no dates. Grades, submissions, attempts, rubrics, discussions and files are not carried over.
type Q = { type: string; points: number; data: Record<string, unknown>; bank: number | null }; // bank = index in `banks`, for a group question
type Exported = {
  format: "krea-course-export"; version: 1; from: string; syllabusHtml: string;
  pages: { title: string; bodyHtml: string; published: boolean; frontPage: boolean }[];
  announcements: { title: string; bodyHtml: string; commentsOn: boolean }[];
  assignments?: { title: string; bodyHtml: string; points: number; submissionTypes: string; allowedAttempts: number | null; displayGradeAs: string; peerReview: boolean; anonymousGrading: boolean; group: { name: string; weight: number } | null }[];
  banks?: { title: string; questions: Q[] }[];
  quizzes?: { title: string; kind: "classic" | "new"; bodyHtml: string; quizType: string; timeLimitMin: number | null; allowedAttempts: number; shuffleAnswers: boolean; scoringPolicy: string; showCorrect: string; oneAtATime: boolean; accessCode: string | null; questions: Q[] }[];
  modules: { name: string; published: boolean; items: { type: string; title: string; url: string | null; indent: number; pageTitle: string | null; refTitle?: string | null }[] }[];
};
const CARRIED = ["header", "link", "page", "assignment", "quiz"];
const asQ = (r: { type: string; points: number; data: unknown }, bankIds: number[]): Q => {
  const data = { ...(r.data as Record<string, unknown>) };
  const bank = r.type === "group" ? bankIds.indexOf(Number(data.bankId)) : -1;
  if (r.type === "group") delete data.bankId;
  return { type: r.type, points: r.points, data, bank: bank >= 0 ? bank : null };
};

export async function exportContent(sectionId: number): Promise<Exported> {
  const s = await load(sectionId);
  const [pages, announcements, modules, assignments, banks, quizzes] = await Promise.all([
    db.page.findMany({ where: { sectionId }, orderBy: { id: "asc" } }),
    db.announcement.findMany({ where: { sectionId }, orderBy: { id: "asc" } }),
    db.module.findMany({ where: { sectionId }, orderBy: { position: "asc" }, include: { items: { orderBy: { position: "asc" } } } }),
    db.assignment.findMany({ where: { sectionId, submissionTypes: { notIn: ["quiz", "discussion"] } }, orderBy: { id: "asc" }, include: { group: true } }), // quiz and discussion assignments belong to their quiz or discussion
    db.questionBank.findMany({ where: { sectionId }, orderBy: { id: "asc" }, include: { questions: { orderBy: [{ position: "asc" }, { id: "asc" }] } } }),
    db.quiz.findMany({ where: { sectionId }, orderBy: { id: "asc" }, include: { questions: { orderBy: [{ position: "asc" }, { id: "asc" }] } } }),
  ]);
  const bankIds = banks.map((b) => b.id);
  const refTitle = (type: string, id: number | null) => (type === "assignment" ? assignments.find((a) => a.id === id)?.title : type === "quiz" ? quizzes.find((q) => q.id === id)?.title : undefined) ?? null;
  return {
    format: "krea-course-export", version: 1, from: s.code, syllabusHtml: s.syllabusHtml,
    pages: pages.map((p) => ({ title: p.title, bodyHtml: p.bodyHtml, published: p.published, frontPage: p.frontPage })),
    announcements: announcements.map((a) => ({ title: a.title, bodyHtml: a.bodyHtml, commentsOn: a.commentsOn })),
    assignments: assignments.map((a) => ({ title: a.title, bodyHtml: a.bodyHtml, points: a.points, submissionTypes: a.submissionTypes, allowedAttempts: a.allowedAttempts, displayGradeAs: a.displayGradeAs, peerReview: a.peerReview, anonymousGrading: a.anonymousGrading, group: a.group && { name: a.group.name, weight: a.group.weight } })),
    banks: banks.map((b) => ({ title: b.title, questions: b.questions.map((q) => asQ(q, bankIds)) })),
    quizzes: quizzes.map((q) => ({ title: q.title, kind: q.kind as "classic" | "new", bodyHtml: q.bodyHtml, quizType: q.quizType, timeLimitMin: q.timeLimitMin, allowedAttempts: q.allowedAttempts, shuffleAnswers: q.shuffleAnswers, scoringPolicy: q.scoringPolicy, showCorrect: q.showCorrect, oneAtATime: q.oneAtATime, accessCode: q.accessCode, questions: q.questions.map((r) => asQ(r, bankIds)) })),
    modules: modules.map((m) => ({
      name: m.name, published: m.published,
      items: m.items
        .filter((i) => CARRIED.includes(i.type) && ((i.type !== "assignment" && i.type !== "quiz") || refTitle(i.type, i.refId))) // an item pointing at nothing we carry is left out
        .map((i) => ({ type: i.type, title: i.title, url: i.url, indent: i.indent, pageTitle: i.type === "page" ? pages.find((p) => p.id === i.refId)?.title ?? null : null, refTitle: refTitle(i.type, i.refId) })),
    })),
  };
}

// Adds the file's content to the course (nothing is replaced). Returns what was added, for the message.
export async function importContent(x: { sectionId: number; actorId: number; text: string; now?: Date }) {
  let data: Exported;
  try { data = JSON.parse(x.text); } catch { throw new Error("That file is not a course export."); }
  if (data?.format !== "krea-course-export" || data.version !== 1 || !Array.isArray(data.pages) || !Array.isArray(data.announcements) || !Array.isArray(data.modules)) throw new Error("That file is not a course export.");
  // check every link before the first write, so a bad file adds nothing
  // shortcut: the writes below are not one transaction (the save helpers use the shared client); upgrade if a bad question can stop an import half-way
  for (const m of data.modules) for (const i of m.items ?? []) if (i.type === "link" && !isWebUrl(String(i.url ?? ""))) throw new Error(`The link "${String(i.title)}" must start with http:// or https://.`);
  const s = await load(x.sectionId);
  const now = x.now ?? new Date();
  const taken = (await db.page.findMany({ where: { sectionId: x.sectionId }, select: { slug: true } })).map((p) => p.slug);
  let hasFront = (await db.page.count({ where: { sectionId: x.sectionId, frontPage: true } })) > 0;
  const idByTitle = new Map<string, number>();
  for (const p of data.pages) {
    const slug = pageSlug(String(p.title), taken);
    taken.push(slug);
    const front = !!p.frontPage && !!p.published && !hasFront;
    hasFront ||= front;
    const made = await db.page.create({ data: { sectionId: x.sectionId, slug, title: String(p.title), bodyHtml: String(p.bodyHtml ?? ""), published: !!p.published, frontPage: front } });
    idByTitle.set(made.title, made.id);
  }
  // item banks first (quiz groups point at them), then quizzes, then assignments; all hidden and without dates
  const bankIds: number[] = [];
  for (const b of data.banks ?? []) {
    const made = await saveBank({ sectionId: x.sectionId, actorId: x.actorId, title: String(b.title) });
    bankIds.push(made.id);
    for (const q of b.questions ?? []) await saveQuestion({ sectionId: x.sectionId, bankId: made.id, actorId: x.actorId, type: q.type, points: Number(q.points), data: q.data ?? {} });
  }
  const quizIdByTitle = new Map<string, number>();
  for (const q of data.quizzes ?? []) {
    const made = await saveQuiz({ sectionId: x.sectionId, actorId: x.actorId, kind: q.kind === "new" ? "new" : "classic", fields: { title: String(q.title), bodyHtml: String(q.bodyHtml ?? ""), quizType: q.quizType, timeLimitMin: q.timeLimitMin ?? null, allowedAttempts: q.allowedAttempts, shuffleAnswers: !!q.shuffleAnswers, scoringPolicy: q.scoringPolicy, showCorrect: q.showCorrect, oneAtATime: !!q.oneAtATime, accessCode: q.accessCode ?? null, dueAt: null, availableFrom: null, availableUntil: null, published: false } });
    quizIdByTitle.set(made.title, made.id);
    for (const r of q.questions ?? []) await saveQuestion({ sectionId: x.sectionId, quizId: made.id, actorId: x.actorId, type: r.type, points: Number(r.points), data: r.type === "group" ? { ...r.data, bankId: r.bank == null ? undefined : bankIds[r.bank] } : r.data ?? {} });
  }
  const groupIdByName = new Map((await db.assignmentGroup.findMany({ where: { sectionId: x.sectionId } })).map((g) => [g.name, g.id]));
  const assignmentIdByTitle = new Map<string, number>();
  for (const a of data.assignments ?? []) {
    let groupId: number | null = null;
    if (a.group) {
      groupId = groupIdByName.get(a.group.name) ?? (await saveGroup({ sectionId: x.sectionId, name: a.group.name, weight: a.group.weight })).id;
      groupIdByName.set(a.group.name, groupId);
    }
    const made = await saveAssignment({ sectionId: x.sectionId, actorId: x.actorId, publish: false, notify: false, overrides: [], fields: { title: String(a.title), bodyHtml: String(a.bodyHtml ?? ""), points: Number(a.points), submissionTypes: String(a.submissionTypes ?? "").split(",").filter(Boolean), allowedAttempts: a.allowedAttempts ?? null, dueAt: null, availableFrom: null, availableUntil: null, groupId, displayGradeAs: a.displayGradeAs, peerReview: a.peerReview, anonymousGrading: a.anonymousGrading } });
    assignmentIdByTitle.set(made.title, made.id);
  }
  for (const a of data.announcements) await db.announcement.create({ data: { sectionId: x.sectionId, title: String(a.title), bodyHtml: String(a.bodyHtml ?? ""), authorId: x.actorId, postAt: now, commentsOn: a.commentsOn !== false } });
  let position = await db.module.count({ where: { sectionId: x.sectionId } });
  let items = 0;
  for (const m of data.modules) {
    const made = await db.module.create({ data: { sectionId: x.sectionId, name: String(m.name), position: ++position, published: !!m.published } });
    let at = 0;
    for (const i of m.items ?? []) {
      if (!CARRIED.includes(i.type)) continue;
      const refId = i.type === "page" ? idByTitle.get(String(i.pageTitle)) ?? null : i.type === "quiz" ? quizIdByTitle.get(String(i.refTitle)) ?? null : i.type === "assignment" ? assignmentIdByTitle.get(String(i.refTitle)) ?? null : null;
      if (["page", "quiz", "assignment"].includes(i.type) && refId == null) continue;
      await db.moduleItem.create({ data: { moduleId: made.id, position: ++at, indent: Math.min(5, Math.max(0, Number(i.indent) || 0)), type: i.type, title: String(i.title), refId, url: i.type === "link" ? String(i.url ?? "") : null, published: true } });
      items++;
    }
  }
  if (!s.syllabusHtml && data.syllabusHtml) await db.section.update({ where: { id: x.sectionId }, data: { syllabusHtml: String(data.syllabusHtml) } });
  const added = { pages: data.pages.length, announcements: data.announcements.length, assignments: assignmentIdByTitle.size, quizzes: quizIdByTitle.size, banks: bankIds.length, modules: data.modules.length, items };
  await log(x.actorId, x.sectionId, null, `Imported course content from ${String(data.from)}: ${added.pages} pages, ${added.announcements} announcements, ${added.assignments} assignments, ${added.quizzes} quizzes, ${added.modules} modules`);
  return added;
}

// A new section of the same course and term (the next free letter) holding a copy of this one's content. The copier joins it with the same role.
export async function copyCourse(x: { sectionId: number; actorId: number }) {
  const s = await load(x.sectionId);
  const used = (await db.section.findMany({ where: { courseId: s.courseId, termId: s.termId }, select: { letter: true } })).map((o) => o.letter);
  const letter = String.fromCharCode(Math.max(...used.map((l) => l.charCodeAt(0))) + 1);
  if (letter > "Z") throw new Error("There is no free section letter left.");
  const code = s.code.replace(new RegExp(`_${s.letter}$`), `_${letter}`);
  if (code === s.code) throw new Error("Could not make a code for the copy.");
  const text = JSON.stringify(await exportContent(x.sectionId));
  const copy = await db.section.create({ data: { courseId: s.courseId, termId: s.termId, code, letter, seatLimit: s.seatLimit, published: false, homePage: s.homePage, navHidden: s.navHidden, navOrder: s.navOrder, settingsJson: JSON.stringify({ ...s.settings, crossList: [] }) } });
  const mine = await db.enrollment.findFirst({ where: { userId: x.actorId, sectionId: x.sectionId, status: "ACTIVE", role: { in: ["TEACHER", "TA"] } } });
  if (mine) await db.enrollment.create({ data: { userId: x.actorId, sectionId: copy.id, role: mine.role } });
  await importContent({ sectionId: copy.id, actorId: x.actorId, text });
  await log(x.actorId, x.sectionId, null, `Course copied to ${code}`);
  return { sectionId: copy.id, code };
}
