"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import {
  copyItemTo, deleteItem, deleteModule, duplicateItem, duplicateModule, indentItem, moveItem, moveModule, saveItem, saveModule, sendItem, setPublished,
  type ItemFields,
} from "@/lib/modules-data";
import { MAX_COURSE_FILE, saveUpload, stagedFrom } from "@/lib/storage";

type Result = { error?: string };

// Every action here is for staff of the course (content.edit), checked first. A wrong input comes back as { error } for the form to show.
async function run(sectionId: number, work: () => Promise<unknown>): Promise<Result> {
  try {
    await work();
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  revalidatePath(`/courses/${sectionId}/modules`);
  return {};
}

export type ModulePayload = { id: number | null; name: string; unlockAt: string; requireSequential: boolean; prereqIds: number[]; published: boolean };
export async function saveModuleAction(sectionId: number, p: ModulePayload): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => saveModule({ sectionId, id: p.id ?? undefined, actorId, fields: { name: p.name, unlockAt: p.unlockAt ? new Date(p.unlockAt) : null, requireSequential: p.requireSequential, prereqIds: p.prereqIds, published: p.published } }));
}
export async function deleteModuleAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteModule({ sectionId, id, actorId }));
}
export async function moveModuleAction(sectionId: number, id: number, index: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => moveModule({ sectionId, id, index, actorId }));
}
export async function duplicateModuleAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => duplicateModule({ sectionId, id, actorId }));
}
export async function setPublishedAction(sectionId: number, kind: "module" | "item", id: number, published: boolean): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => setPublished({ sectionId, kind, id, published, actorId }));
}

export async function saveItemAction(sectionId: number, moduleId: number, id: number | null, fields: ItemFields): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => saveItem({ sectionId, moduleId, id: id ?? undefined, actorId, fields }));
}
export async function deleteItemAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => deleteItem({ sectionId, id, actorId }));
}
export async function moveItemAction(sectionId: number, id: number, toModuleId: number, index: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => moveItem({ sectionId, id, toModuleId, index, actorId }));
}
export async function indentItemAction(sectionId: number, id: number, delta: number): Promise<Result> {
  await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => indentItem({ sectionId, id, delta }));
}
export async function duplicateItemAction(sectionId: number, id: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => duplicateItem({ sectionId, id, actorId }));
}
export async function sendItemAction(sectionId: number, id: number, toUserId: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => sendItem({ sectionId, id, toUserId, actorId }));
}

// Copy To: the person must also be staff of the course they copy into.
export async function copyItemAction(sectionId: number, id: number, toSectionId: number, toModuleId: number): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  if (toSectionId !== sectionId) await authorize("content.edit", await sectionTarget(toSectionId));
  return run(toSectionId, () => copyItemTo({ sectionId, id, toSectionId, toModuleId, actorId }));
}

// A teacher adds a file (slides, notes, video, anything up to 200 MB). Form fields: upload (from addUploads), title, requirement, indent, published.
export async function uploadItemAction(sectionId: number, moduleId: number, form: FormData): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, async () => {
    const [upload] = await stagedFrom(form, actorId);
    if (!upload || upload.size === 0) throw new Error("Choose a file to upload.");
    const file = await saveUpload(upload, actorId, sectionId, MAX_COURSE_FILE, { listed: true, hidden: true }); // on the Files page, but only teachers see it there; students reach it through the module
    await saveItem({
      sectionId, moduleId, actorId,
      fields: { type: "file", title: String(form.get("title") ?? ""), refId: file.id, url: "", indent: Number(form.get("indent") ?? 0), requirement: String(form.get("requirement") ?? "") || null, published: form.get("published") === "true" },
    });
  });
}
