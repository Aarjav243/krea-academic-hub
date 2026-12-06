// Saves an uploaded file under storage/ (kept out of git) and records it in the File table.
import { createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { db } from "./db";
import { mimeFromName } from "./files";
import { STORAGE_DIR } from "./storage-dir";

export const MAX_UPLOAD = 10 * 1024 * 1024; // a student's hand-in (sent with the form; next.config.ts allows bodies this big)
export const MAX_COURSE_FILE = 200 * 1024 * 1024; // lecture slides, notes, recordings that a teacher shares (sent first to /upload, see stageUpload)

const tooBig = (max: number) => new Error(`That file is bigger than ${Math.round(max / 1024 / 1024)} MB.`);

// A big file already on disk (from stageUpload), waiting for a save action to keep it.
export type Staged = { staged: string; name: string; size: number; type: string };

// `extra`: listed = shows on a Files page; hidden = staff only there; folderId = which folder.
export async function saveUpload(file: File | Staged, ownerId: number, sectionId?: number, max = MAX_UPLOAD, extra: { listed?: boolean; hidden?: boolean; folderId?: number | null } = {}) {
  if (file.size > max) throw tooBig(max);
  const clean = file.name.replace(/[^\w.\- ]/g, "_").slice(-100) || "file";
  const rel = `${randomUUID()}-${clean}`;
  await mkdir(STORAGE_DIR, { recursive: true });
  if ("staged" in file) await rename(file.staged, join(STORAGE_DIR, rel)); // already on disk: just move it, no copy in memory
  else await writeFile(join(STORAGE_DIR, rel), Buffer.from(await file.arrayBuffer()));
  return db.file.create({ data: { ownerId, sectionId, name: clean, mime: mimeFromName(clean), size: file.size, path: rel, ...extra } });
}

// The owner's id is in the name, so a ticket only works for the person who uploaded it.
const TMP = join(STORAGE_DIR, "tmp");
const stagedPath = (ownerId: number, token: string) => join(TMP, `${ownerId}-${token}`);

// Writes a request body to disk piece by piece (never the whole file in memory) and returns a ticket for openStaged.
export async function stageUpload(ownerId: number, body: ReadableStream<Uint8Array>, max = MAX_COURSE_FILE) {
  await mkdir(TMP, { recursive: true });
  for (const f of await readdir(TMP)) { // tickets nobody used within a day (the save failed or the tab closed)
    const p = join(TMP, f);
    const at = (await stat(p).catch(() => null))?.mtimeMs;
    if (at && Date.now() - at > 86_400_000) await rm(p, { force: true });
  }
  const token = randomUUID();
  const path = stagedPath(ownerId, token);
  let n = 0;
  const limit = new Transform({ transform(chunk: Buffer, _enc, done) { n += chunk.length; done(n > max ? tooBig(max) : null, chunk); } });
  try {
    await pipeline(Readable.fromWeb(body as import("node:stream/web").ReadableStream), limit, createWriteStream(path));
  } catch (e) {
    await rm(path, { force: true });
    throw e;
  }
  return token;
}

// Turns a ticket back into the file it stands for. `name` is the name the person chose (the type comes from it, not from the browser).
export async function openStaged(ownerId: number, token: string, name: string): Promise<Staged> {
  const path = /^[0-9a-f-]{36}$/.test(token) ? stagedPath(ownerId, token) : null;
  const info = path ? await stat(path).catch(() => null) : null;
  if (!path || !info?.isFile()) throw new Error("That upload was not found. Try again.");
  return { staged: path, name, size: info.size, type: mimeFromName(name) };
}

// The big files a save action was sent: the "upload" fields that addUploads (upload-client.ts) put in the form.
export function stagedFrom(form: FormData, ownerId: number) {
  return Promise.all(form.getAll("upload").map((v) => {
    let x: { token?: unknown; name?: unknown } = {};
    try { x = JSON.parse(String(v)); } catch {}
    return openStaged(ownerId, String(x.token ?? ""), String(x.name ?? ""));
  }));
}
