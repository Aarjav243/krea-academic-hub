import { notFound, redirect } from "next/navigation";
import { demoNow } from "@/lib/assignment";
import { authorize, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { canEditPage, homeTarget, pageVisible } from "@/lib/pages";
import { contentLocked } from "@/lib/modules-data";
import { can, type Actor, type Target } from "@/lib/permissions";

// Staff (content.edit), members, and the demo clock, for an actor already checked with authorize().
async function facts(actor: Actor, target: Target, sectionId: number) {
  const isStaff = can(actor, "content.edit", target);
  const member = isStaff || (await db.enrollment.count({ where: { userId: actor.id, sectionId, status: "ACTIVE" } })) > 0;
  return { isStaff, member, now: demoNow(await getToday()) };
}

// The Pages index. A student sees only the pages that are published and whose publish-at date has come.
export async function loadPages(sectionId: number) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { isStaff, now } = await facts(actor, target, sectionId);
  const [rows, section] = await Promise.all([
    db.page.findMany({ where: { sectionId }, orderBy: { title: "asc" } }),
    db.section.findUniqueOrThrow({ where: { id: sectionId }, select: { homePage: true } }),
  ]);
  const hasFront = rows.some((p) => p.frontPage);
  return {
    sectionId, isStaff, hasFront,
    homePage: homeTarget(section.homePage, hasFront),
    pages: rows.filter((p) => isStaff || pageVisible(p, now)).map((p) => ({ id: p.id, slug: p.slug, title: p.title, published: p.published, frontPage: p.frontPage, editableBy: p.editableBy, publishAt: p.publishAt, updatedAt: p.updatedAt })),
  };
}

// One page by slug, or the front page for the slug "front_page". A student asking for a hidden page gets "not found".
export async function loadPage(sectionId: number, slug: string) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { isStaff, member, now } = await facts(actor, target, sectionId);
  const p = await db.page.findFirst({ where: slug === "front_page" ? { sectionId, frontPage: true } : { sectionId, slug } });
  if (!p || (!isStaff && !pageVisible(p, now))) notFound();
  if (!isStaff && (await contentLocked(sectionId, actor.id, now, "page", p.id))) redirect(`/courses/${sectionId}/modules`); // in a module that is not open yet
  return { sectionId, isStaff, canEdit: member && canEditPage(p.editableBy, isStaff), id: p.id, slug: p.slug, title: p.title, bodyHtml: p.bodyHtml, published: p.published, frontPage: p.frontPage, editableBy: p.editableBy, publishAt: p.publishAt, updatedAt: p.updatedAt };
}

// The edit form: a blank page for slug null.
export async function loadPageForm(sectionId: number, slug: string | null) {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  const { isStaff, member, now } = await facts(actor, target, sectionId);
  const p = slug ? await db.page.findFirst({ where: slug === "front_page" ? { sectionId, frontPage: true } : { sectionId, slug } }) : null;
  if (!p) {
    if (slug || !isStaff) notFound();
    return { sectionId, isStaff, id: null, slug: null, title: "", bodyHtml: "", published: false, editableBy: "teachers", publishAt: null as Date | null, frontPage: false };
  }
  if (!member || !canEditPage(p.editableBy, isStaff) || (!isStaff && !pageVisible(p, now))) notFound();
  return { sectionId, isStaff, id: p.id as number | null, slug: p.slug as string | null, title: p.title, bodyHtml: p.bodyHtml, published: p.published, editableBy: p.editableBy, publishAt: p.publishAt, frontPage: p.frontPage };
}
