import { mkdtempSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, expect, test, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const dir = mkdtempSync(join(tmpdir(), "krea-restore-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

// Only throw-away databases in a temp folder: restoreSnapshot empties every table it finds.
test("restore matches columns by name (not position) and puts the sample files back", async () => {
  const live = join(dir, "live.db"), snapDir = join(dir, "snap");
  vi.stubEnv("DEMO_MODE", "1");
  vi.stubEnv("DATABASE_URL", `file:${live.replaceAll("\\", "/")}`);
  vi.stubEnv("SNAPSHOT_DIR", snapDir);
  vi.stubEnv("STORAGE_DIR", join(dir, "storage"));
  const { mkdirSync } = await import("node:fs");
  mkdirSync(snapDir);
  const mk = (file: string, ddl: string, row: string) => { const d = new Database(file); d.exec(`${ddl}; ${row}`); d.close(); };
  mk(live, `CREATE TABLE "T" ("id" INTEGER PRIMARY KEY AUTOINCREMENT, "a" TEXT, "b" TEXT)`, `INSERT INTO "T" ("a","b") VALUES ('old-a','old-b')`);
  mk(join(snapDir, "seeded.db"), `CREATE TABLE "T" ("id" INTEGER PRIMARY KEY AUTOINCREMENT, "b" TEXT, "a" TEXT)`, `INSERT INTO "T" ("b","a") VALUES ('snap-b','snap-a')`); // same columns, other order

  const { restoreSnapshot } = await import("./insert");
  restoreSnapshot();

  const d = new Database(live);
  expect(d.prepare(`SELECT a, b FROM "T"`).all()).toEqual([{ a: "snap-a", b: "snap-b" }]);
  d.close();
  const { SAMPLE_FILES } = await import("./course-extras");
  for (const f of Object.values(SAMPLE_FILES)) expect(existsSync(join(dir, "storage", f.path))).toBe(true);
});
