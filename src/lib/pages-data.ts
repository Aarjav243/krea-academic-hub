// Page writes and the Choose Home Page setting (tasks.md 3.2). Callers have already checked who may do it (see src/actions/pages.ts).
// Changes to what students can see (add, delete, publish, front page, home page) leave a ChangeLog row with record type "page".
import { db } from "./db";
import { deleteItem } from "./modules-data";
import { canEditPage, EDITORS, HOME_PAGES, pageSlug } from "./pages";
import { checkLength } from "./text-limits";

const log = (actorId: number, sectionId: number, oldValue: string | null, newValue: string) => db.changeLog.create({ data: { actorId, recordType: "page", sectionId, oldValue, newValue } });

export type PageFields = { title: string; bodyHtml: string; published: boolean; editableBy: string; publishAt: Date | null; frontPage: boolean };

async function inSection(sectionId: number, id: number) {
  const p = await db.page.findFirst({ where: { id, sectionId } });
  if (!p) throw new Error("That page was not found in this course.");
  return p;
}

// Staff may change everything. Anyone else (a student on a page that lets students edit) may change only the title and the text.
export async function savePage(x: { sectionId: number; id?: number; actorId: number; isStaff: boolean; fields: PageFields }) {
  const f = x.fields;
  const title = f.title.trim();
  if (!title) throw new Error("Give the page a title.");
  checkLength(title, f.bodyHtml);
  const before = x.id ? await inSection(x.sectionId, x.id) : null;
  if (!before && !x.isStaff) throw new Error("Only teachers can add a page.");
  if (before && !canEditPage(before.editableBy, x.isStaff)) throw new Error("Only teachers can edit this page.");

  if (before && !x.isStaff) {
    if (!(await db.enrollment.count({ where: { userId: x.actorId, sectionId: x.sectionId, status: "ACTIVE" } }))) throw new Error("Only members of this course can edit its pages.");
    await db.page.update({ where: { id: before.id }, data: { title, bodyHtml: f.bodyHtml, updatedAt: new Date() } });
    await log(x.actorId, x.sectionId, `Page "${before.title}"`, `Page "${title}" edited`);
    return before.slug;
  }

  if (!EDITORS.some(([k]) => k === f.editableBy)) throw new Error("Choose who can edit this page.");
  if (f.frontPage && !f.published) throw new Error("The front page must be published.");
  if (f.frontPage && f.publishAt) throw new Error("The front page cannot wait for a publish date.");
  const data = { title, bodyHtml: f.bodyHtml, published: f.published, editableBy: f.editableBy, publishAt: f.publishAt, frontPage: f.frontPage, updatedAt: new Date() };

  const clearOtherFront = () => (f.frontPage ? db.page.updateMany({ where: { sectionId: x.sectionId, frontPage: true, NOT: { id: before?.id ?? 0 } }, data: { frontPage: false } }) : null);
  if (!before) {
    const slug = pageSlug(title, (await db.page.findMany({ where: { sectionId: x.sectionId }, select: { slug: true } })).map((p) => p.slug));
    await clearOtherFront();
    await db.page.create({ data: { ...data, sectionId: x.sectionId, slug } });
    await log(x.actorId, x.sectionId, null, `Added page "${title}"${f.published ? "" : " (unpublished)"}${f.frontPage ? ", front page" : ""}`);
    return slug;
  }
  await clearOtherFront();
  await db.page.update({ where: { id: before.id }, data });
  const changes = [
    before.title !== title && `renamed from "${before.title}"`,
    before.bodyHtml !== f.bodyHtml && "text edited",
    before.published !== f.published && (f.published ? "published" : "unpublished"),
    (before.publishAt?.getTime() ?? 0) !== (f.publishAt?.getTime() ?? 0) && "publish date changed",
    before.editableBy !== f.editableBy && `editing set to ${f.editableBy}`,
    before.frontPage !== f.frontPage && (f.frontPage ? "made the front page" : "no longer the front page"),
  ].filter(Boolean);
  if (changes.length) await log(x.actorId, x.sectionId, `Page "${before.title}"`, `Page "${title}": ${changes.join(", ")}`);
  return before.slug;
}

// Publish, unpublish and Use as Front Page from the index: the same rules as the full form.
export async function patchPage(x: { sectionId: number; id: number; actorId: number; change: Partial<Pick<PageFields, "published" | "frontPage">> }) {
  const p = await inSection(x.sectionId, x.id);
  const fields: PageFields = { title: p.title, bodyHtml: p.bodyHtml, published: p.published, editableBy: p.editableBy, publishAt: p.publishAt, frontPage: p.frontPage, ...x.change };
  if (x.change.frontPage) { fields.published = true; fields.publishAt = null; } // making a page the front page publishes it
  if (x.change.published === false && p.frontPage) throw new Error("The front page cannot be unpublished. Pick another front page first.");
  await savePage({ sectionId: x.sectionId, id: x.id, actorId: x.actorId, isStaff: true, fields });
}

// A deleted page also leaves every module it was listed in.
export async function deletePage(x: { sectionId: number; id: number; actorId: number }) {
  const p = await inSection(x.sectionId, x.id);
  const items = await db.moduleItem.findMany({ where: { type: "page", refId: p.id, module: { sectionId: x.sectionId } }, select: { id: true } });
  for (const i of items) await deleteItem({ sectionId: x.sectionId, id: i.id, actorId: x.actorId });
  await db.page.delete({ where: { id: p.id } });
  await log(x.actorId, x.sectionId, `Page "${p.title}"`, "Deleted");
}

export async function setHomePage(x: { sectionId: number; value: string; actorId: number }) {
  if (!HOME_PAGES.some(([k]) => k === x.value)) throw new Error("Choose one of the home page options.");
  if (x.value === "front" && !(await db.page.findFirst({ where: { sectionId: x.sectionId, frontPage: true } }))) throw new Error("Choose a front page first.");
  const s = await db.section.findUniqueOrThrow({ where: { id: x.sectionId }, select: { homePage: true } });
  if (s.homePage === x.value) return;
  await db.section.update({ where: { id: x.sectionId }, data: { homePage: x.value } });
  await log(x.actorId, x.sectionId, `Home page: ${s.homePage}`, `Home page: ${x.value}`);
}
