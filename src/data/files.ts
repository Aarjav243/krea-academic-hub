import { canOpenDiscussionFile } from "@/lib/discussions-data";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { getActor } from "@/lib/auth";
import { authorize, sectionTarget } from "@/lib/authorize";
import { demoNow } from "@/lib/assignment";
import { db } from "@/lib/db";
import { getToday } from "@/lib/demo-clock";
import { folderPath } from "@/lib/files";
import { canOpenAttachment } from "@/lib/inbox-data";
import { usedBytes } from "@/lib/files-data";
import { STORAGE_DIR } from "@/lib/storage-dir";
import { isSharedStudio } from "@/lib/studio-data";
import { lockedItemIds } from "@/lib/modules-data";
import { can } from "@/lib/permissions";

// An uploaded file's bytes, or why not. The owner may open it; so may staff of the course it was uploaded to. Nobody else
// (except as noted below for feedback files).
export async function loadFile(id: number): Promise<{ status: 401 | 403 | 404 } | { name: string; mime: string; path: string; size: number }> {
  // public: the check is inside (signed in, then owner or course staff), because it depends on who owns the file
  const actor = await getActor();
  if (!actor) return { status: 401 };
  const file = await db.file.findUnique({ where: { id } });
  if (!file) return { status: 404 };
  // (an attachment of an Inbox conversation may also be opened by the others in that conversation)
  const allowed = file.ownerId === actor.id || (file.sectionId != null && can(actor, "grade.write", await sectionTarget(file.sectionId))) || (await canOpenAttachment(id, actor.id));
  // a file a grader attached to a comment may also be opened by the student whose work it is about
  const onMyWork = !allowed && (await db.submissionComment.findFirst({ where: { fileId: id, submission: { userId: actor.id } }, select: { id: true } }));
  // a file a teacher put in a published module may be opened by the course once the module is open for them: its unlock date has
  // passed and its prerequisites are done (the same rule as the Modules page).
  // (everything below needs the course to be published, like the course pages; Student View may still look)
  const courseOpen = file.sectionId != null && ((await db.section.findUnique({ where: { id: file.sectionId }, select: { published: true } }))?.published || actor.preview != null);
  const items = !allowed && !onMyWork && courseOpen && file.sectionId != null && can(actor, "course.view", await sectionTarget(file.sectionId))
    ? await db.moduleItem.findMany({ where: { type: "file", refId: id, published: true, module: { sectionId: file.sectionId, published: true } }, select: { id: true } })
    : [];
  const locked = items.length ? await lockedItemIds(file.sectionId!, actor.id, demoNow(await getToday())) : new Set<number>();
  const inModule = items.some((i) => !locked.has(i.id));
  // a file on the course Files page that the teacher has not hidden
  const onFilesPage = !allowed && !onMyWork && !inModule && file.listed && !file.hidden && courseOpen && file.sectionId != null && can(actor, "course.view", await sectionTarget(file.sectionId));
  // a Studio recording a teacher made for the course (a student's own recording is not covered: only its owner and staff open it)
  const studio = !allowed && !onMyWork && !inModule && !onFilesPage && courseOpen && file.sectionId != null && can(actor, "course.view", await sectionTarget(file.sectionId)) && (await isSharedStudio(id));
  // a file attached to a discussion post, for members of that course
  const onPost = !allowed && !onMyWork && !inModule && !onFilesPage && !studio && (await canOpenDiscussionFile(id, actor.id));
  if (!allowed && !onMyWork && !inModule && !onFilesPage && !studio && !onPost) return { status: 403 };
  const path = join(STORAGE_DIR, file.path);
  return { name: file.name, mime: file.mime, path, size: (await stat(path)).size };
}

// The Files page of a course (sectionId) or of the signed-in person (no sectionId), for one folder (null = the top).
// Students see the files a teacher has not hidden. Teachers see everything, with a Hidden mark.
export async function loadFiles(sectionId: number | null, folderId: number | null) {
  const target = sectionId == null ? {} : await sectionTarget(sectionId);
  const actor = await authorize(sectionId == null ? "files.own" : "course.view", target);
  const isStaff = sectionId != null && can(actor, "content.edit", target);
  const scope = sectionId == null ? { sectionId: null, ownerId: actor.id } : { sectionId };
  const [folders, files] = await Promise.all([
    db.folder.findMany({ where: scope, orderBy: { name: "asc" } }),
    db.file.findMany({ where: { ...scope, listed: true, ...(sectionId != null && !isStaff ? { hidden: false } : {}) }, orderBy: { name: "asc" } }),
  ]);
  const owners = new Map((await db.user.findMany({ where: { id: { in: [...new Set(files.map((f) => f.ownerId))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const here = folderId != null && folders.some((f) => f.id === folderId) ? folderId : null;
  return {
    sectionId, isStaff, canEdit: sectionId == null || isStaff, folderId: here,
    path: folderPath(folders, here).map((f) => ({ id: f.id, name: f.name })),
    allFolders: folders.map((f) => ({ id: f.id, parentId: f.parentId, name: f.name })),
    folders: folders.filter((f) => f.parentId === here).map((f) => ({ id: f.id, name: f.name, items: files.filter((x) => x.folderId === f.id).length + folders.filter((x) => x.parentId === f.id).length })),
    files: files.filter((f) => f.folderId === here).map((f) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, createdAt: f.createdAt, by: owners.get(f.ownerId) ?? "", hidden: f.hidden })),
    used: sectionId == null ? await usedBytes(actor.id) : null,
  };
}
