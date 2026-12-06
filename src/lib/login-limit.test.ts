import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, test, vi } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "krea-limit-"));
process.env.DATABASE_URL = `file:${join(dir, "test.db").replaceAll("\\", "/")}`;
const MIN = 60_000;
let l: typeof import("./login-limit");

beforeAll(async () => {
  execSync("npx prisma db push", { env: process.env, stdio: "pipe" });
  l = await import("./login-limit");
}, 120_000);

test("5 wrong tries lock an email for 10 minutes, then it opens again", async () => {
  const t0 = 1_000_000;
  for (let i = 0; i < 4; i++) await l.recordFail("a@t.test", t0 + i);
  expect(await l.tooManyFails("a@t.test", t0 + 10)).toBe(false);
  await l.recordFail("a@t.test", t0 + 5);
  expect(await l.tooManyFails("a@t.test", t0 + 10)).toBe(true);
  expect(await l.tooManyFails("a@t.test", t0 + 9 * MIN)).toBe(true);
  expect(await l.tooManyFails("a@t.test", t0 + 10 * MIN + 10)).toBe(false);
});

test("one email's tries do not lock another, and a good login clears the count", async () => {
  for (let i = 0; i < 5; i++) await l.recordFail("b@t.test", 1);
  expect(await l.tooManyFails("b@t.test", 2)).toBe(true);
  expect(await l.tooManyFails("c@t.test", 2)).toBe(false);
  await l.clearFails("b@t.test");
  expect(await l.tooManyFails("b@t.test", 2)).toBe(false);
});

test("the lock is shared: another copy of the app (fresh module) still sees it", async () => {
  for (let i = 0; i < 5; i++) await l.recordFail("d@t.test", 100);
  vi.resetModules();
  const other: typeof import("./login-limit") = await import("./login-limit");
  expect(await other.tooManyFails("d@t.test", 200)).toBe(true);
});
