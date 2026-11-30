// Saves an uploaded file under storage/ (kept out of git) and records it in the File table.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { db } from "./db";
import { mimeFromName } from "./files";
import { STORAGE_DIR } from "./storage-dir";

export const MAX_UPLOAD = 10 * 1024 * 1024; // a student's hand-in
export const MAX_COURSE_FILE = 200 * 1024 * 1024; // lecture slides, notes, recordings that a teacher shares (next.config.ts allows bodies this big)

// `extra`: listed = shows on a Files page; hidden = staff only there; folderId = which folder.
export async function saveUpload(file: File, ownerId: number, sectionId?: number, max = MAX_UPLOAD, extra: { listed?: boolean; hidden?: boolean; folderId?: number | null } = {}) {
  if (file.size > max) throw new Error(`That file is bigger than ${Math.round(max / 1024 / 1024)} MB.`);
  const clean = file.name.replace(/[^\w.\- ]/g, "_").slice(-100) || "file";
  const rel = `${randomUUID()}-${clean}`;
  await mkdir(STORAGE_DIR, { recursive: true });
  await writeFile(join(STORAGE_DIR, rel), Buffer.from(await file.arrayBuffer()));
  return db.file.create({ data: { ownerId, sectionId, name: clean, mime: mimeFromName(clean), size: file.size, path: rel, ...extra } });
}
