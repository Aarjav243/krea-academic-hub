"use server";

import { revalidatePath } from "next/cache";
import { authorize, ForbiddenError, sectionTarget } from "@/lib/authorize";
import { db } from "@/lib/db";
import { checkQuota, createFolder, deleteItem, moveItem, renameItem, setHidden, type Scope } from "@/lib/files-data";
import { MAX_COURSE_FILE, saveUpload, stagedFrom } from "@/lib/storage";

type Result = { error?: string };
const MAX_OWN_FILE = 50 * 1024 * 1024; // one file in a person's own Files

// sectionId null = the signed-in person's own Files (anyone); otherwise the course's Files (staff only).
// Every action below starts with the same line: authorize("files.own") or authorize("content.edit", ...).
const scopeOf = (sectionId: number | null, actorId: number): Scope => (sectionId == null ? { ownerId: actorId } : { sectionId });
const where = (s: Scope) => ("sectionId" in s ? { sectionId: s.sectionId } : { sectionId: null, ownerId: s.ownerId });

async function run(sectionId: number | null, work: () => Promise<void>): Promise<Result> {
  try {
    await work();
  } catch (e) {
    if (e instanceof ForbiddenError) throw e;
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
  revalidatePath(sectionId == null ? "/files" : `/courses/${sectionId}/files`);
  return {};
}

// Form fields: upload (one or more, from addUploads), folder (id or empty). Returns the new files (the editor's Document button links to them).
export async function uploadFilesAction(sectionId: number | null, form: FormData): Promise<Result & { files?: { id: number; name: string }[] }> {
  const { id: actorId } = await (sectionId == null ? authorize("files.own") : authorize("content.edit", await sectionTarget(sectionId)));
  const scope = scopeOf(sectionId, actorId);
  const files: { id: number; name: string }[] = [];
  const r = await run(sectionId, async () => {
    const uploads = (await stagedFrom(form, actorId)).filter((f) => f.size > 0);
    if (!uploads.length) throw new Error("Choose a file to upload.");
    const folder = form.get("folder") ? Number(form.get("folder")) : null;
    if (folder != null && !(await db.folder.findFirst({ where: { id: folder, ...where(scope) } }))) throw new Error("That folder was not found.");
    for (const up of uploads) {
      if ("ownerId" in scope) await checkQuota(actorId, up.size);
      if (await db.file.count({ where: { ...where(scope), listed: true, folderId: folder, name: up.name } })) throw new Error(`"${up.name}" is already in this folder.`);
      const f = await saveUpload(up, actorId, "sectionId" in scope ? scope.sectionId : undefined, "sectionId" in scope ? MAX_COURSE_FILE : MAX_OWN_FILE, { listed: true, folderId: folder });
      files.push({ id: f.id, name: f.name });
    }
  });
  return r.error ? r : { files };
}

export async function createFolderAction(sectionId: number | null, parentId: number | null, name: string): Promise<Result> {
  const { id: actorId } = await (sectionId == null ? authorize("files.own") : authorize("content.edit", await sectionTarget(sectionId)));
  return run(sectionId, () => createFolder({ scope: scopeOf(sectionId, actorId), parentId, name, actorId }));
}
export async function renameAction(sectionId: number | null, kind: "file" | "folder", id: number, name: string): Promise<Result> {
  const { id: actorId } = await (sectionId == null ? authorize("files.own") : authorize("content.edit", await sectionTarget(sectionId)));
  return run(sectionId, () => renameItem({ scope: scopeOf(sectionId, actorId), kind, id, name, actorId }));
}
export async function moveAction(sectionId: number | null, kind: "file" | "folder", id: number, into: number | null): Promise<Result> {
  const { id: actorId } = await (sectionId == null ? authorize("files.own") : authorize("content.edit", await sectionTarget(sectionId)));
  return run(sectionId, () => moveItem({ scope: scopeOf(sectionId, actorId), kind, id, into, actorId }));
}
export async function deleteAction(sectionId: number | null, kind: "file" | "folder", id: number): Promise<Result> {
  const { id: actorId } = await (sectionId == null ? authorize("files.own") : authorize("content.edit", await sectionTarget(sectionId)));
  return run(sectionId, () => deleteItem({ scope: scopeOf(sectionId, actorId), kind, id, actorId }));
}
export async function setHiddenAction(sectionId: number, id: number, hidden: boolean): Promise<Result> {
  const { id: actorId } = await authorize("content.edit", await sectionTarget(sectionId));
  return run(sectionId, () => setHidden({ sectionId, id, hidden, actorId }));
}
