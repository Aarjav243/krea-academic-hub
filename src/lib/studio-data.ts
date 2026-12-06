import { db } from "./db";
import { MAX_COURSE_FILE, saveUpload, type Staged } from "./storage";
import { validateStudio } from "./studio";

// Saves a recording as a file (not listed on the Files page) plus a Studio row. `shared` = made by staff, so the whole course may play it.
export async function saveStudio(x: { sectionId: number; ownerId: number; title: string; file: File | Staged; shared: boolean }) {
  const bad = validateStudio({ title: x.title, mime: x.file.type, size: x.file.size });
  if (bad) throw new Error(bad);
  const file = await saveUpload(x.file, x.ownerId, x.sectionId, MAX_COURSE_FILE, { listed: false });
  return (await db.studioMedia.create({ data: { sectionId: x.sectionId, ownerId: x.ownerId, title: x.title.trim(), fileId: file.id, shared: x.shared } })).id;
}

// A person's own recordings in one course, newest first.
export async function listStudio(sectionId: number, ownerId: number) {
  const rows = await db.studioMedia.findMany({ where: { sectionId, ownerId }, orderBy: { id: "desc" } });
  return rows.map((m) => ({ id: m.id, title: m.title, fileId: m.fileId, shared: m.shared, createdAt: m.createdAt }));
}

// All of a person's recordings in every course (for the editor's Insert > Media list).
export async function listMyStudio(ownerId: number) {
  const rows = await db.studioMedia.findMany({ where: { ownerId }, orderBy: { id: "desc" } });
  return rows.map((m) => ({ id: m.id, title: m.title, fileId: m.fileId }));
}

// The file id of a recording the person may attach to a comment in this course: their own, made in this course.
export async function checkStudio(id: number, userId: number, sectionId: number) {
  const m = await db.studioMedia.findUnique({ where: { id } });
  if (!m || m.ownerId !== userId || m.sectionId !== sectionId) throw new Error("That recording is not available to you.");
  return m.fileId;
}

// True when staff made this file for the course, so anyone who can view the course may play it (see loadFile).
export async function isSharedStudio(fileId: number) {
  return (await db.studioMedia.count({ where: { fileId, shared: true } })) > 0;
}
