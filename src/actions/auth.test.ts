import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, expect, test, vi } from "vitest";

// Wrong tries are counted in the database, so this test gets its own empty one (never prisma/dev.db).
process.env.DATABASE_URL = `file:${join(mkdtempSync(join(tmpdir(), "krea-auth-")), "test.db").replaceAll("\\", "/")}`;
beforeAll(() => void execSync("npx prisma db push", { env: process.env, stdio: "pipe" }), 120_000);

const startSession = vi.fn();
const checkCredentials = vi.fn<(email: string, password: string) => Promise<number | null>>(async () => null);
vi.mock("@/lib/auth", () => ({ startSession, endSession: vi.fn() }));
vi.mock("@/lib/credentials", () => ({ checkCredentials }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); } }));

afterEach(() => {
  vi.clearAllMocks();
  checkCredentials.mockReset().mockResolvedValue(null); // also drops a queued once-value a test never used
});

const form = (email: string, password: string) => {
  const fd = new FormData();
  fd.set("email", email);
  fd.set("password", password);
  return fd;
};

test("after 5 wrong tries the 6th is refused without even checking the password", async () => {
  const { signInAction } = await import("./auth");
  for (let i = 0; i < 5; i++) expect((await signInAction({}, form("x@t.test", "bad"))).error).toMatch(/Wrong email/);
  checkCredentials.mockResolvedValueOnce(7); // the right password now would work...
  const res = await signInAction({}, form("X@t.test ", "right")); // ...but the email (any case) is locked
  expect(res.error).toMatch(/Too many/);
  expect(checkCredentials).toHaveBeenCalledTimes(5);
  expect(startSession).not.toHaveBeenCalled();
});

test("a good login works and clears earlier wrong tries", async () => {
  const { signInAction } = await import("./auth");
  for (let i = 0; i < 3; i++) await signInAction({}, form("y@t.test", "bad"));
  checkCredentials.mockResolvedValueOnce(9);
  await expect(signInAction({}, form("y@t.test", "right"))).rejects.toThrow("REDIRECT");
  expect(startSession).toHaveBeenCalledWith(9);
  for (let i = 0; i < 4; i++) expect((await signInAction({}, form("y@t.test", "bad"))).error).toMatch(/Wrong email/); // count started again from 0
});

test("the one-click demo login is not limited, so nobody can lock the demo buttons", async () => {
  vi.stubEnv("DEMO_MODE", "1");
  const { signInAction, demoLoginAction } = await import("./auth");
  for (let i = 0; i < 6; i++) await signInAction({}, form("rahul.verma@demo.krea-hub.test", "bad"));
  checkCredentials.mockResolvedValueOnce(1);
  const fd = new FormData();
  fd.set("role", "Admin");
  await expect(demoLoginAction({}, fd)).rejects.toThrow("REDIRECT");
  vi.unstubAllEnvs();
});
