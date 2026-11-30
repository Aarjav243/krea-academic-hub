// Module writes and the facts behind progress (tasks.md 3.1). Callers have already checked who may do it (see src/actions/modules.ts).
// Changes to what students can see (add, delete, publish, move) leave a ChangeLog row with record type "module".
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { cleanRequirement, ITEM_TYPES, moduleStates, placeAt, type Facts, type PModule } from "./modules";
import { pageSlug } from "./pages";
import { notify } from "./notify";
import { isWebUrl } from "./web-url";

const csv = (ids: number[]) => ids.join(",");
const ids = (s: string) => s.split(",").filter(Boolean).map(Number);
const log = (actorId: number, sectionId: number, oldValue: string | null, newValue: string) => db.changeLog.create({ data: { actorId, recordType: "module", sectionId, oldValue, newValue } });
const without = <T extends object, K extends keyof T>(o: T, ...keys: K[]): Omit<T, K> => { const c = { ...o }; for (const k of keys) delete c[k]; return c; };

async function inSection<T>(found: Promise<T | null>, what: string): Promise<T> {
  const x = await found;
  if (!x) throw new Error(`That ${what} was not found in this course.`);
  return x;
}

export type ModuleFields = { name: string; unlockAt: Date | null; requireSequential: boolean; prereqIds: number[]; published: boolean };

export async function saveModule(x: { sectionId: number; id?: number; actorId: number; fields: ModuleFields }) {
  const f = x.fields;
  const name = f.name.trim();
  if (!name) throw new Error("Give the module a name.");
  const all = await db.module.findMany({ where: { sectionId: x.sectionId } });
  const before = x.id ? await inSection(Promise.resolve(all.find((m) => m.id === x.id) ?? null), "module") : null;
  const prereq = [...new Set(f.prereqIds)];
  for (const p of prereq) {
    if (p === x.id) throw new Error("A module cannot be its own prerequisite.");
    if (!all.some((m) => m.id === p)) throw new Error("A prerequisite must be a module of this course.");
  }
  if (x.id) { // no loops: none of the prerequisites may (through others) already need this module
    const seen = new Set<number>(), todo = [...prereq];
    while (todo.length) {
      const m = todo.pop()!;
      if (m === x.id) throw new Error("Those prerequisites would loop back to this module.");
      if (!seen.has(m)) { seen.add(m); todo.push(...ids(all.find((o) => o.id === m)?.prereqIds ?? "")); }
    }
  }
  const data = { name, unlockAt: f.unlockAt, requireSequential: f.requireSequential, prereqIds: csv(prereq), published: f.published };
  if (!before) {
    const saved = await db.module.create({ data: { ...data, sectionId: x.sectionId, position: all.length } });
    await log(x.actorId, x.sectionId, null, `Added module "${name}"${f.published ? "" : " (unpublished)"}`);
    return saved;
  }
  const saved = await db.module.update({ where: { id: before.id }, data });
  const changes = [
    before.name !== name && `renamed from "${before.name}"`,
    before.published !== f.published && (f.published ? "published" : "unpublished"),
    (before.unlockAt?.getTime() ?? 0) !== (f.unlockAt?.getTime() ?? 0) && "unlock date changed",
    before.requireSequential !== f.requireSequential && (f.requireSequential ? "sequential order on" : "sequential order off"),
    before.prereqIds !== data.prereqIds && "prerequisites changed",
  ].filter(Boolean);
  if (changes.length) await log(x.actorId, x.sectionId, `Module "${before.name}"`, `Module "${name}": ${changes.join(", ")}`);
  return saved;
}

async function renumberModules(sectionId: number) {
  const rest = await db.module.findMany({ where: { sectionId }, orderBy: { position: "asc" }, select: { id: true } });
  await db.$transaction(rest.map((m, position) => db.module.update({ where: { id: m.id }, data: { position } })));
}
async function renumberItems(moduleId: number) {
  const rest = await db.moduleItem.findMany({ where: { moduleId }, orderBy: { position: "asc" }, select: { id: true } });
  await db.$transaction(rest.map((i, position) => db.moduleItem.update({ where: { id: i.id }, data: { position } })));
}

export async function deleteModule(x: { sectionId: number; id: number; actorId: number }) {
  const m = await inSection(db.module.findFirst({ where: { id: x.id, sectionId: x.sectionId }, include: { items: { select: { id: true } } } }), "module");
  const itemIds = m.items.map((i) => i.id);
  await db.moduleItemCompletion.deleteMany({ where: { itemId: { in: itemIds } } });
  await db.sharedItem.deleteMany({ where: { itemId: { in: itemIds } } }); // copies "sent to" people point at the item by id
  await db.moduleItem.deleteMany({ where: { moduleId: m.id } });
  await db.module.delete({ where: { id: m.id } });
  for (const o of await db.module.findMany({ where: { sectionId: x.sectionId } })) { // other modules no longer wait for this one
    if (ids(o.prereqIds).includes(m.id)) await db.module.update({ where: { id: o.id }, data: { prereqIds: csv(ids(o.prereqIds).filter((p) => p !== m.id)) } });
  }
  await renumberModules(x.sectionId);
  await log(x.actorId, x.sectionId, `Module "${m.name}" with ${itemIds.length} item${itemIds.length === 1 ? "" : "s"}`, "Deleted");
}

export async function moveModule(x: { sectionId: number; id: number; index: number; actorId: number }) {
  const m = await inSection(db.module.findFirst({ where: { id: x.id, sectionId: x.sectionId } }), "module");
  const order = placeAt((await db.module.findMany({ where: { sectionId: x.sectionId }, orderBy: { position: "asc" }, select: { id: true } })).map((o) => o.id), m.id, x.index);
  await db.$transaction(order.map((id, position) => db.module.update({ where: { id }, data: { position } })));
  await log(x.actorId, x.sectionId, `Module "${m.name}" at place ${m.position + 1}`, `Moved to place ${order.indexOf(m.id) + 1}`);
}

export async function setPublished(x: { sectionId: number; kind: "module" | "item"; id: number; published: boolean; actorId: number }) {
  if (x.kind === "module") {
    const m = await inSection(db.module.findFirst({ where: { id: x.id, sectionId: x.sectionId } }), "module");
    await db.module.update({ where: { id: m.id }, data: { published: x.published } });
    if (m.published !== x.published) await log(x.actorId, x.sectionId, `Module "${m.name}"`, x.published ? "Published" : "Unpublished");
    return;
  }
  const i = await inSection(db.moduleItem.findFirst({ where: { id: x.id, module: { sectionId: x.sectionId } } }), "item");
  await db.moduleItem.update({ where: { id: i.id }, data: { published: x.published } });
  if (i.published !== x.published) await log(x.actorId, x.sectionId, `Item "${i.title}"`, x.published ? "Published" : "Unpublished");
}

// The title of the thing an item points to, or an error when it is not in this course.
async function refTitle(sectionId: number, type: string, refId: number | null): Promise<string> {
  if (refId == null) throw new Error("Pick which one to add.");
  const where = { id: refId, sectionId };
  const t =
    type === "assignment" ? await db.assignment.findFirst({ where }) :
    type === "page" ? await db.page.findFirst({ where }) :
    type === "quiz" ? await db.quiz.findFirst({ where }) :
    type === "discussion" ? await db.discussion.findFirst({ where }) :
    type === "file" ? await db.file.findFirst({ where }) : null;
  if (!t) throw new Error(`That ${type} was not found in this course.`);
  return "name" in t ? t.name : t.title;
}

export type ItemFields = { type: string; title: string; refId: number | null; url: string; indent: number; requirement: string | null; published: boolean };

// A new item goes at the end of its module. When editing, the kind and the thing it points to stay as they are.
export async function saveItem(x: { sectionId: number; moduleId: number; id?: number; actorId: number; fields: ItemFields }) {
  const f = x.fields;
  const mod = await inSection(db.module.findFirst({ where: { id: x.moduleId, sectionId: x.sectionId } }), "module");
  const before = x.id ? await inSection(db.moduleItem.findFirst({ where: { id: x.id, moduleId: mod.id } }), "item") : null;
  const type = before?.type ?? f.type;
  if (!(ITEM_TYPES as readonly string[]).includes(type)) throw new Error("Pick what kind of item to add.");
  if (!Number.isInteger(f.indent) || f.indent < 0 || f.indent > 5) throw new Error("Indent must be from 0 to 5.");
  const requirement = cleanRequirement(type, f.requirement);

  let title = f.title.trim(), refId = before?.refId ?? null, url: string | null = before?.url ?? null;
  if (type === "header" || type === "link") {
    if (!title) throw new Error(type === "header" ? "Give the header some text." : "Give the link a title.");
  }
  if (type === "link") {
    url = f.url.trim();
    if (!isWebUrl(url)) throw new Error("A link must start with http:// or https://.");
  }
  if (!before && !["header", "link"].includes(type)) {
    refId = f.refId;
    const own = await refTitle(x.sectionId, type, refId);
    title = type === "file" ? title || own : own; // an assignment, page, quiz or discussion keeps its own name
  } else if (before && (!title || !["header", "link", "file"].includes(type))) title = before.title;

  const data = { title, refId, url, indent: f.indent, requirement, published: f.published };
  if (before) return db.moduleItem.update({ where: { id: before.id }, data });
  const saved = await db.moduleItem.create({ data: { ...data, type, moduleId: mod.id, position: await db.moduleItem.count({ where: { moduleId: mod.id } }) } });
  await log(x.actorId, x.sectionId, null, `Added ${type} "${title}" to module "${mod.name}"${f.published ? "" : " (unpublished)"}`);
  return saved;
}

export async function deleteItem(x: { sectionId: number; id: number; actorId: number }) {
  const i = await inSection(db.moduleItem.findFirst({ where: { id: x.id, module: { sectionId: x.sectionId } }, include: { module: true } }), "item");
  await db.moduleItemCompletion.deleteMany({ where: { itemId: i.id } });
  await db.sharedItem.deleteMany({ where: { itemId: i.id } });
  await db.moduleItem.delete({ where: { id: i.id } });
  await renumberItems(i.moduleId);
  await log(x.actorId, x.sectionId, `Item "${i.title}" in module "${i.module.name}"`, "Removed");
}

export async function indentItem(x: { sectionId: number; id: number; delta: number }) {
  const i = await inSection(db.moduleItem.findFirst({ where: { id: x.id, module: { sectionId: x.sectionId } } }), "item");
  await db.moduleItem.update({ where: { id: i.id }, data: { indent: Math.max(0, Math.min(5, i.indent + x.delta)) } });
}

// Drag and drop, and "Move to...": the item goes into `toModuleId` at `index` (counting without it).
export async function moveItem(x: { sectionId: number; id: number; toModuleId: number; index: number; actorId: number }) {
  const i = await inSection(db.moduleItem.findFirst({ where: { id: x.id, module: { sectionId: x.sectionId } }, include: { module: true } }), "item");
  const to = await inSection(db.module.findFirst({ where: { id: x.toModuleId, sectionId: x.sectionId } }), "module");
  const order = placeAt((await db.moduleItem.findMany({ where: { moduleId: to.id }, orderBy: { position: "asc" }, select: { id: true } })).map((o) => o.id), i.id, x.index);
  await db.$transaction([
    db.moduleItem.update({ where: { id: i.id }, data: { moduleId: to.id } }),
    ...order.map((id, position) => db.moduleItem.update({ where: { id }, data: { position } })),
  ]);
  if (i.moduleId !== to.id) await renumberItems(i.moduleId);
  await log(x.actorId, x.sectionId, `Item "${i.title}" in module "${i.module.name}" at place ${i.position + 1}`, `Moved to module "${to.name}" at place ${order.indexOf(i.id) + 1}`);
}

// A copy of the thing an item points to (an assignment, page, quiz or discussion), as a draft in `toSectionId`. A file is shared, not copied.
async function cloneRef(type: string, refId: number | null, toSectionId: number, actorId: number, sameCourse: boolean): Promise<number | null> {
  if (refId == null) return null;
  const copy = (t: string) => (sameCourse ? `${t} Copy` : t);
  if (type === "assignment") {
    const a = without(await db.assignment.findUniqueOrThrow({ where: { id: refId } }), "id", "sectionId", "groupId", "rubricId", "createdAt");
    return (await db.assignment.create({ data: { ...a, sectionId: toSectionId, title: copy(a.title), published: false } })).id;
  }
  if (type === "page") {
    const p = without(await db.page.findUniqueOrThrow({ where: { id: refId } }), "id", "sectionId", "slug", "updatedAt");
    const title = copy(p.title);
    const slug = pageSlug(title, (await db.page.findMany({ where: { sectionId: toSectionId }, select: { slug: true } })).map((x) => x.slug));
    return (await db.page.create({ data: { ...p, sectionId: toSectionId, title, slug, published: false, frontPage: false } })).id;
  }
  if (type === "quiz") {
    const from = await db.quiz.findUniqueOrThrow({ where: { id: refId } });
    const q = without(from, "id", "sectionId", "assignmentId");
    // A graded quiz owns an assignment; the copy gets its own, never the original's.
    const assignmentId = from.assignmentId ? await cloneRef("assignment", from.assignmentId, toSectionId, actorId, sameCourse) : null;
    const made = await db.quiz.create({ data: { ...q, sectionId: toSectionId, assignmentId, title: copy(q.title), published: false } });
    // A group draws from an item bank. In another course the bank is copied too (once), so the copy never reads the old course.
    const banks = new Map<number, number>();
    const bankFor = async (id: number) => {
      if (from.sectionId === toSectionId) return id;
      if (!banks.has(id)) {
        const b = await db.questionBank.findUnique({ where: { id } });
        if (!b) return id; // the bank was deleted; the group stays as broken as the original
        const newBank = await db.questionBank.create({ data: { sectionId: toSectionId, title: b.title } });
        const inBank = await db.quizQuestion.findMany({ where: { bankId: id } });
        if (inBank.length) await db.quizQuestion.createMany({ data: inBank.map((k) => ({ bankId: newBank.id, position: k.position, type: k.type, points: k.points, data: k.data as Prisma.InputJsonValue })) });
        banks.set(id, newBank.id);
      }
      return banks.get(id)!;
    };
    const questions = await db.quizQuestion.findMany({ where: { quizId: refId } });
    const rows = [];
    for (const k of questions) {
      const data = k.type === "group" ? { ...(k.data as Record<string, unknown>), bankId: await bankFor(Number((k.data as { bankId?: number }).bankId)) } : k.data;
      rows.push({ quizId: made.id, position: k.position, type: k.type, points: k.points, data: data as Prisma.InputJsonValue });
    }
    if (rows.length) await db.quizQuestion.createMany({ data: rows });
    return made.id;
  }
  if (type === "discussion") {
    const d = without(await db.discussion.findUniqueOrThrow({ where: { id: refId } }), "id", "sectionId", "authorId", "createdAt", "assignmentId");
    // ponytail: the copy is ungraded (its assignment is not copied); turn grading on in its settings
    return (await db.discussion.create({ data: { ...d, sectionId: toSectionId, authorId: actorId, title: copy(d.title), published: false, graded: false } })).id;
  }
  return refId;
}

export async function duplicateItem(x: { sectionId: number; id: number; actorId: number }) {
  const i = await inSection(db.moduleItem.findFirst({ where: { id: x.id, module: { sectionId: x.sectionId } } }), "item");
  const refId = await cloneRef(i.type, i.refId, x.sectionId, x.actorId, true);
  const rest = without(i, "id");
  const made = await db.moduleItem.create({ data: { ...rest, refId, title: `${i.title} Copy`, position: i.position + 1 } });
  await renumberItemsAfter(i.moduleId, made.id, i.position + 1);
  return made;
}
// Put `id` at `index` in its module and number the rest around it.
async function renumberItemsAfter(moduleId: number, id: number, index: number) {
  const order = placeAt((await db.moduleItem.findMany({ where: { moduleId }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true } })).map((o) => o.id), id, index);
  await db.$transaction(order.map((o, position) => db.moduleItem.update({ where: { id: o }, data: { position } })));
}

export async function duplicateModule(x: { sectionId: number; id: number; actorId: number }) {
  const m = await inSection(db.module.findFirst({ where: { id: x.id, sectionId: x.sectionId }, include: { items: { orderBy: { position: "asc" } } } }), "module");
  const made = await db.module.create({ data: { sectionId: x.sectionId, name: `${m.name} Copy`, position: m.position + 1, published: false, unlockAt: m.unlockAt, requireSequential: m.requireSequential } });
  for (const i of m.items) {
    const refId = await cloneRef(i.type, i.refId, x.sectionId, x.actorId, true);
    await db.moduleItem.create({ data: { moduleId: made.id, position: i.position, indent: i.indent, type: i.type, title: i.title, refId, url: i.url, published: i.published, requirement: i.requirement } });
  }
  const order = placeAt((await db.module.findMany({ where: { sectionId: x.sectionId }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true } })).map((o) => o.id), made.id, m.position + 1);
  await db.$transaction(order.map((id, position) => db.module.update({ where: { id }, data: { position } })));
  await log(x.actorId, x.sectionId, null, `Duplicated module "${m.name}" (unpublished copy)`);
  return made;
}

// Copy an item into another course (or the same one). `toModuleId` 0 starts a new module there. Contents arrive as drafts.
export async function copyItemTo(x: { sectionId: number; id: number; toSectionId: number; toModuleId: number; actorId: number }) {
  const i = await inSection(db.moduleItem.findFirst({ where: { id: x.id, module: { sectionId: x.sectionId } } }), "item");
  const to = x.toModuleId
    ? await inSection(db.module.findFirst({ where: { id: x.toModuleId, sectionId: x.toSectionId } }), "module")
    : await db.module.create({ data: { sectionId: x.toSectionId, name: "Copied items", position: await db.module.count({ where: { sectionId: x.toSectionId } }) } });
  const refId = await cloneRef(i.type, i.refId, x.toSectionId, x.actorId, x.toSectionId === x.sectionId);
  const made = await db.moduleItem.create({ data: { moduleId: to.id, position: await db.moduleItem.count({ where: { moduleId: to.id } }), indent: 0, type: i.type, title: i.title, refId, url: i.url, published: false, requirement: null } });
  await log(x.actorId, x.toSectionId, null, `Copied ${i.type} "${i.title}" into module "${to.name}"`);
  return made;
}

// "Send To...": puts the item in a teacher or TA's Shared Content (Account), and tells them unless they turned that notice off.
export async function sendItem(x: { sectionId: number; id: number; toUserId: number; actorId: number }) {
  const i = await inSection(db.moduleItem.findFirst({ where: { id: x.id, module: { sectionId: x.sectionId } } }), "item");
  const staff = await db.enrollment.findFirst({ where: { sectionId: x.sectionId, userId: x.toUserId, role: { in: ["TEACHER", "TA"] }, status: "ACTIVE" } });
  if (!staff) throw new Error("You can send an item to a teacher or TA of this course.");
  const me = await db.user.findUniqueOrThrow({ where: { id: x.actorId }, select: { name: true } });
  await db.sharedItem.create({ data: { toUserId: x.toUserId, fromUserId: x.actorId, sectionId: x.sectionId, itemId: i.id, itemType: i.type, title: i.title } });
  await notify([{ userId: x.toUserId, kind: "shared_content", title: `${me.name} sent you "${i.title}"`, link: "/account/shared" }]);
}

export async function markViewed(itemId: number, userId: number, at: Date) {
  await db.moduleItemCompletion.upsert({ where: { itemId_userId: { itemId, userId } }, update: {}, create: { itemId, userId, viewedAt: at } });
}

// What each student has done with each item: opened it, handed work in, and the score. Read from the real submissions, quiz attempts and posts.
export async function factsFor(userIds: number[], items: { id: number; type: string; refId: number | null }[]): Promise<(userId: number) => (itemId: number) => Facts> {
  const of = (type: string) => items.filter((i) => i.type === type && i.refId != null).map((i) => i.refId!);
  const [views, subs, attempts, posts] = await Promise.all([
    db.moduleItemCompletion.findMany({ where: { userId: { in: userIds }, itemId: { in: items.map((i) => i.id) } }, select: { userId: true, itemId: true } }),
    db.submission.findMany({ where: { userId: { in: userIds }, assignmentId: { in: of("assignment") } }, include: { gradeEntries: { orderBy: { id: "desc" }, take: 1 } } }),
    db.quizAttempt.findMany({ where: { userId: { in: userIds }, quizId: { in: of("quiz") }, finishedAt: { not: null } }, select: { userId: true, quizId: true, score: true } }),
    db.discussionEntry.findMany({ where: { authorId: { in: userIds }, discussionId: { in: of("discussion") } }, select: { authorId: true, discussionId: true } }),
  ]);
  const viewed = new Set(views.map((v) => `${v.userId}:${v.itemId}`));
  return (userId) => (itemId) => {
    const it = items.find((i) => i.id === itemId);
    const f: Facts = { viewed: viewed.has(`${userId}:${itemId}`), submitted: false, score: null };
    if (!it || it.refId == null) return f;
    if (it.type === "assignment") {
      const s = subs.find((x) => x.userId === userId && x.assignmentId === it.refId);
      if (s) { f.submitted = s.status === "submitted" || s.status === "graded"; f.score = s.status === "graded" ? s.gradeEntries[0]?.score ?? null : null; }
    } else if (it.type === "quiz") {
      const a = attempts.filter((x) => x.userId === userId && x.quizId === it.refId);
      f.submitted = a.length > 0;
      f.score = a.length ? Math.max(...a.map((x) => x.score ?? 0)) : null;
    } else if (it.type === "discussion") f.submitted = posts.some((p) => p.authorId === userId && p.discussionId === it.refId);
    return f;
  };
}

// The modules of a course with each item's live title (an assignment renamed later shows its new name). A student gets only what is published:
// unpublished modules and items, and items whose assignment, page, quiz or discussion is not published yet, are left out.
export async function resolve(sectionId: number, studentView: boolean) {
  const modules = await db.module.findMany({
    where: { sectionId, ...(studentView ? { published: true } : {}) },
    orderBy: { position: "asc" },
    include: { items: { where: studentView ? { published: true } : {}, orderBy: { position: "asc" } } },
  });
  const refs = (type: string) => modules.flatMap((m) => m.items).filter((i) => i.type === type && i.refId != null).map((i) => i.refId!);
  const [assignments, quizzes, pages, discussions] = await Promise.all([
    db.assignment.findMany({ where: { id: { in: refs("assignment") } }, select: { id: true, title: true, points: true, dueAt: true, published: true } }),
    db.quiz.findMany({ where: { id: { in: refs("quiz") } }, select: { id: true, title: true, points: true, dueAt: true, published: true } }),
    db.page.findMany({ where: { id: { in: refs("page") } }, select: { id: true, title: true, published: true } }),
    db.discussion.findMany({ where: { id: { in: refs("discussion") } }, select: { id: true, title: true, published: true } }),
  ]);
  const live = { assignment: assignments, quiz: quizzes, page: pages, discussion: discussions } as Record<string, { id: number; title: string; published: boolean; points?: number; dueAt?: Date | null }[]>;
  return modules.map((m) => ({
    ...m,
    items: m.items.flatMap((i) => {
      const ref = live[i.type]?.find((r) => r.id === i.refId);
      if (studentView && ref && !ref.published) return [];
      return [{ ...i, title: ref?.title ?? i.title, points: ref?.points ?? null, dueAt: ref?.dueAt ?? null }];
    }),
  }));
}

export const toP = (m: Awaited<ReturnType<typeof resolve>>[number]): PModule => ({
  id: m.id, name: m.name, position: m.position, published: m.published, unlockAt: m.unlockAt, requireSequential: m.requireSequential, prereqIds: ids(m.prereqIds),
  items: m.items.map((i) => ({ id: i.id, position: i.position, published: i.published, requirement: i.requirement })),
});

// The ids of module items this student may not open yet: a locked module (unlock date, unfinished prerequisites) or a required item
// held back by "sequential". The Modules page, a click on an item and a direct /files link all use this one rule.
export async function lockedItemIds(sectionId: number, userId: number, now: Date): Promise<Set<number>> {
  const modules = await resolve(sectionId, true);
  const facts = (await factsFor([userId], modules.flatMap((m) => m.items)))(userId);
  const locked = new Set<number>();
  for (const st of moduleStates(modules.map(toP), facts, now).values()) for (const [id, i] of st.items) if (i.locked) locked.add(id);
  return locked;
}

// True when a page, assignment, quiz or discussion sits in a module and every module item holding it is locked for this student.
// In no module, or also in an open one, it is not locked. Pages, assignments, quizzes and discussions call this for a direct link.
export async function contentLocked(sectionId: number, userId: number, now: Date, type: "page" | "assignment" | "quiz" | "discussion", refId: number): Promise<boolean> {
  const held = await db.moduleItem.findMany({ where: { type, refId, published: true, module: { sectionId, published: true } }, select: { id: true } });
  if (!held.length) return false;
  const locked = await lockedItemIds(sectionId, userId, now);
  return held.every((i) => locked.has(i.id));
}

