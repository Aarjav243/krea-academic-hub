import { afterEach, expect, test, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

afterEach(() => vi.unstubAllEnvs());

// The wipe is raw SQL on every table, so it must never run on a database that is not a demo.
test("without DEMO_MODE the wipe, the restore and the reseed all refuse before touching anything", async () => {
  vi.stubEnv("DEMO_MODE", "");
  vi.stubEnv("DATABASE_URL", "file:./does-not-exist/guard-test.db"); // never the real demo database, even if the guard is broken
  vi.stubEnv("SNAPSHOT_DIR", "does-not-exist/snapshot");
  const { restoreSnapshot, seedDatabase } = await import("./insert");
  expect(() => restoreSnapshot()).toThrow(/DEMO_MODE/);
  await expect(seedDatabase()).rejects.toThrow(/DEMO_MODE/);
});
