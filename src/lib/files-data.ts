// Folder and file changes on the Files pages (tasks.md 3.11). Callers have already checked who may do it (see src/actions/files.ts).
// A scope is one course's files (staff) or one person's own files. Changes to a course's files leave a ChangeLog row with record type "file".
import { db } from "./db";
import { canMoveFolder, checkName, QUOTA } from "./files";

export type Scope = { sectionId: number } | { ownerId: number };
const inCourse = (s: Scope): s is { sectionId: number } => "sectionId" in s;

const folderWhere = (s: Scope) => (inCourse(s) ? { sectionId: s.sectionId } : { sectionId: null, ownerId: s.ownerId });
const fileWhere = (s: Scope) => ({ ...folderWhere(s), listed: true });

const log = async (s: Scope, actorId: number, oldValue: string | null, newValue: string) => {
  if (inCourse(s)) await db.changeLog.create({ data: { actorId, recordType: "file", sectionId: s.sectionId, oldValue, newValue } });
};

async function findFolder(s: Scope, id: number) {
  const f = await db.folder.findFirst({ where: { id, ...folderWhere(s) } });
  if (!f) throw new Error("That folder was not found.");
  return f;
}
async function findFile(s: Scope, id: number) {
  const f = await db.file.findFirst({ where: { id, ...fileWhere(s) } });
  if (!f) throw new Error("That file was not found.");
  return f;
}
async function checkParent(s: Scope, parentId: number | null) {
  if (parentId != null) await findFolder(s, parentId);
}

// Bytes a person has in their own Files.
export async function usedBytes(ownerId: number) {
  return (await db.file.aggregate({ where: fileWhere({ ownerId }), _sum: { size: true } }))._sum.size ?? 0;
}

// Throws when `add` more bytes would go over the person's quota.
export async function checkQuota(ownerId: number, add: number) {
  if ((await usedBytes(ownerId)) + add > QUOTA) throw new Error("Your Files are full. Delete something first.");
}

export async function createFolder(x: { scope: Scope; parentId: number | null; name: string; actorId: number }) {
  await checkParent(x.scope, x.parentId);
  const siblings = await db.folder.findMany({ where: { ...folderWhere(x.scope), parentId: x.parentId }, select: { name: true } });
  const name = checkName(x.name, siblings.map((f) => f.name));
  await db.folder.create({ data: { ...(inCourse(x.scope) ? { sectionId: x.scope.sectionId } : { ownerId: x.scope.ownerId }), parentId: x.parentId, name } });
  await log(x.scope, x.actorId, null, `Folder "${name}" added`);
}

export async function renameItem(x: { scope: Scope; kind: "file" | "folder"; id: number; name: string; actorId: number }) {
  if (x.kind === "folder") {
    const f = await findFolder(x.scope, x.id);
    const siblings = await db.folder.findMany({ where: { ...folderWhere(x.scope), parentId: f.parentId, NOT: { id: f.id } }, select: { name: true } });
    const name = checkName(x.name, siblings.map((s) => s.name));
    await db.folder.update({ where: { id: f.id }, data: { name } });
    return log(x.scope, x.actorId, `Folder "${f.name}"`, `Folder "${name}"`);
  }
  const f = await findFile(x.scope, x.id);
  const siblings = await db.file.findMany({ where: { ...fileWhere(x.scope), folderId: f.folderId, NOT: { id: f.id } }, select: { name: true } });
  const name = checkName(x.name, siblings.map((s) => s.name));
  await db.file.update({ where: { id: f.id }, data: { name } });
  await log(x.scope, x.actorId, `File "${f.name}"`, `File "${name}"`);
}

// `into` null = the top of the Files page.
export async function moveItem(x: { scope: Scope; kind: "file" | "folder"; id: number; into: number | null; actorId: number }) {
  await checkParent(x.scope, x.into);
  if (x.kind === "folder") {
    const f = await findFolder(x.scope, x.id);
    const all = await db.folder.findMany({ where: folderWhere(x.scope), select: { id: true, parentId: true, name: true } });
    if (!canMoveFolder(all, f.id, x.into)) throw new Error("A folder cannot go inside itself.");
    checkName(f.name, all.filter((o) => o.parentId === x.into && o.id !== f.id).map((o) => o.name));
    await db.folder.update({ where: { id: f.id }, data: { parentId: x.into } });
    return log(x.scope, x.actorId, `Folder "${f.name}"`, `Folder "${f.name}" moved`);
  }
  const f = await findFile(x.scope, x.id);
  const clash = await db.file.findMany({ where: { ...fileWhere(x.scope), folderId: x.into, NOT: { id: f.id } }, select: { name: true } });
  checkName(f.name, clash.map((o) => o.name));
  await db.file.update({ where: { id: f.id }, data: { folderId: x.into } });
  await log(x.scope, x.actorId, `File "${f.name}"`, `File "${f.name}" moved`);
}

// Only an empty folder, and only a file nothing else points to, can be deleted (a hand-in, a comment or a module may use it).
export async function deleteItem(x: { scope: Scope; kind: "file" | "folder"; id: number; actorId: number }) {
  if (x.kind === "folder") {
    const f = await findFolder(x.scope, x.id);
    if ((await db.folder.count({ where: { parentId: f.id } })) + (await db.file.count({ where: { folderId: f.id } })) > 0) throw new Error("Empty the folder first.");
    await db.folder.delete({ where: { id: f.id } });
    return log(x.scope, x.actorId, `Folder "${f.name}"`, "Folder deleted");
  }
  const f = await findFile(x.scope, x.id);
  const used =
    (await db.moduleItem.count({ where: { type: "file", refId: f.id } })) + (await db.submissionAttempt.count({ where: { fileId: f.id } })) +
    (await db.submissionComment.count({ where: { fileId: f.id } })) + (await db.leaveRequest.count({ where: { fileId: f.id } }));
  if (used > 0) throw new Error("This file is used in the course (a module, a hand-in or a comment), so it cannot be deleted.");
  await db.file.delete({ where: { id: f.id } }); // ponytail: the bytes stay in storage/ (seeded files share one copy); add a cleanup job if the disk fills
  await log(x.scope, x.actorId, `File "${f.name}"`, "File deleted");
}

export async function setHidden(x: { sectionId: number; id: number; hidden: boolean; actorId: number }) {
  const scope = { sectionId: x.sectionId };
  const f = await findFile(scope, x.id);
  if (f.hidden === x.hidden) return;
  await db.file.update({ where: { id: f.id }, data: { hidden: x.hidden } });
  await log(scope, x.actorId, `File "${f.name}"`, x.hidden ? "Hidden from students" : "Shown to students");
}
