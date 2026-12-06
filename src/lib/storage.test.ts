import { execSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

// Big files go to disk piece by piece first (stageUpload), then a save action turns the ticket into a File row (openStaged + saveUpload).
const dir = mkdtempSync(join(tmpdir(), "krea-storage-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;
process.env.STORAGE_DIR = join(dir, "files");
const body = (n: number) => new Blob([new Uint8Array(n).fill(7)]).stream();

let st: typeof import("./storage");
let db: typeof import("./db").db;
let owner = 0, other = 0;

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  db = (await import("./db")).db;
  st = await import("./storage");
  owner = (await db.user.create({ data: { email: "o@t.test", name: "o", passwordHash: "x" } })).id;
  other = (await db.user.create({ data: { email: "p@t.test", name: "p", passwordHash: "x" } })).id;
}, 120_000);

afterAll(async () => {
  await db.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

test("a staged file can be saved once, only by the person who uploaded it", async () => {
  const token = await st.stageUpload(owner, body(3));
  await expect(st.openStaged(other, token, "notes.txt")).rejects.toThrow("That upload was not found.");
  await expect(st.openStaged(owner, "../../x", "notes.txt")).rejects.toThrow("That upload was not found.");
  const staged = await st.openStaged(owner, token, "notes.txt");
  expect(staged).toMatchObject({ name: "notes.txt", size: 3, type: "text/plain" });
  await expect(st.saveUpload(staged, owner, undefined, 2)).rejects.toThrow("bigger than"); // the action's own limit still applies
  const row = await st.saveUpload(staged, owner, undefined, st.MAX_UPLOAD, { listed: true });
  expect(row).toMatchObject({ ownerId: owner, name: "notes.txt", size: 3, listed: true });
  expect([...readFileSync(join(dir, "files", row.path))]).toEqual([7, 7, 7]);
  await expect(st.openStaged(owner, token, "notes.txt")).rejects.toThrow("That upload was not found."); // used up
});

test("a file over the limit is refused while it arrives and leaves nothing behind", async () => {
  await expect(st.stageUpload(owner, body(10), 5)).rejects.toThrow("bigger than");
  expect(readdirSync(join(dir, "files", "tmp"))).toEqual([]);
});
