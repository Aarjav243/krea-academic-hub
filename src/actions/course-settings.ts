"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { copyCourse, exportContent, importContent, saveCrossList, saveDetails, saveFeatures, saveNav, setCoursePublished, type Details } from "@/lib/course-settings-data";

type Result = { error?: string };

// Every action below starts with authorize("content.edit", ...): only staff of the course change its settings.
async function run(sectionId: number, work: () => Promise<void>): Promise<Result> {
  try {
    await work();
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  revalidatePath(`/courses/${sectionId}`, "layout"); // the course menu is in the layout
  return {};
}

export async function saveDetailsAction(sectionId: number, details: Details): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => saveDetails({ sectionId, actorId, details }));
}
export async function setPublishedAction(sectionId: number, published: boolean): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => setCoursePublished({ sectionId, actorId, published }));
}
export async function saveNavAction(sectionId: number, order: string[], hidden: string[]): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => saveNav({ sectionId, actorId, order, hidden }));
}
export async function saveFeaturesAction(sectionId: number, features: Record<string, boolean>): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => saveFeatures({ sectionId, actorId, features }));
}
export async function saveCrossListAction(sectionId: number, codes: string[]): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => saveCrossList({ sectionId, actorId, codes }));
}

export async function exportAction(sectionId: number): Promise<{ text: string; name: string }> {
  await authorize("content.edit", await sectionTarget(sectionId));
  const data = await exportContent(sectionId);
  return { text: JSON.stringify(data, null, 2), name: `${data.from}-export.json` };
}
export async function importAction(sectionId: number, text: string): Promise<Result & { message?: string }> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  let message = "";
  const r = await run(sectionId, async () => {
    const a = await importContent({ sectionId, actorId, text });
    message = `Imported ${a.pages} pages, ${a.announcements} announcements and ${a.modules} modules.`;
  });
  return r.error ? r : { message };
}
export async function copyAction(sectionId: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  let copied = 0;
  const r = await run(sectionId, async () => { copied = (await copyCourse({ sectionId, actorId })).sectionId; });
  if (r.error) return r;
  redirect(`/courses/${copied}/settings`);
}
