import { db } from "./db";
import { canAttach } from "./drive";

const shape = (f: { id: number; name: string; kind: string; modifiedAt: Date }) => ({ id: f.id, name: f.name, kind: f.kind, modifiedAt: f.modifiedAt });

// What the Drive page shows: files a teacher shared with this course, and the person's own (made-up) Drive.
export async function listDrive(sectionId: number, userId: number) {
  const [shared, mine] = await Promise.all([
    db.driveFile.findMany({ where: { sectionId }, orderBy: { modifiedAt: "desc" } }),
    db.driveFile.findMany({ where: { ownerId: userId, sectionId: null }, orderBy: { modifiedAt: "desc" } }),
  ]);
  return { shared: shared.map(shape), mine: mine.map(shape) };
}

// Throws unless the person may attach this Drive file to work in this course (see canAttach).
export async function checkDriveFile(fileId: number, userId: number, sectionId: number) {
  const f = await db.driveFile.findUnique({ where: { id: fileId } });
  if (!f || !canAttach(f, userId, sectionId)) throw new Error("That Drive file is not available to you.");
  return f;
}
