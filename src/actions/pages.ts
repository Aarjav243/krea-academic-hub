"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { deletePage, patchPage, savePage, setHomePage } from "@/lib/pages-data";
import { can } from "@/lib/permissions";

type Result = { error?: string; slug?: string };

async function run(sectionId: number, work: () => Promise<Result | void>): Promise<Result> {
  try {
    const out = await work();
    revalidatePath(`/courses/${sectionId}`, "layout");
    return out ?? {};
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

export type PagePayload = { id: number | null; title: string; bodyHtml: string; published: boolean; editableBy: string; publishAt: string; frontPage: boolean };

// A teacher edits everything; a student may edit a page that lets students edit (the data layer checks which, and limits the change to title and text).
export async function savePageAction(sectionId: number, p: PagePayload): Promise<Result> {
  const target = await sectionTarget(sectionId);
  const actor = await authorize("course.view", target);
  return run(sectionId, async () => ({
    slug: await savePage({ sectionId, id: p.id ?? undefined, actorId: actor.id, isStaff: can(actor, "content.edit", target), fields: { title: p.title, bodyHtml: p.bodyHtml, published: p.published, editableBy: p.editableBy, publishAt: p.publishAt ? new Date(p.publishAt) : null, frontPage: p.frontPage } }),
  }));
}

export async function deletePageAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deletePage({ sectionId, id, actorId }));
}

export async function setPageFlagsAction(sectionId: number, id: number, change: { published?: boolean; frontPage?: boolean }): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => patchPage({ sectionId, id, actorId, change }));
}

export async function setHomePageAction(sectionId: number, value: string): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => setHomePage({ sectionId, value, actorId }));
}
