import { afterEach, expect, test, vi } from "vitest";

const startSession = vi.fn();
const resetDemo = vi.fn(async () => "restored");
vi.mock("@/lib/auth", () => ({ startSession, endSession: vi.fn() }));
vi.mock("@/lib/credentials", () => ({ checkCredentials: vi.fn(async () => 1) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/seed/insert", () => ({ resetDemo }));
vi.mock("@/lib/authorize", () => ({ authorize: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {} }));

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

test("without DEMO_MODE the one-click login and the public reset both refuse", async () => {
  vi.stubEnv("DEMO_MODE", "");
  const { demoLoginAction } = await import("./auth");
  const { resetDemoFromLoginAction } = await import("./demo");
  const fd = new FormData();
  fd.set("role", "Admin");
  expect((await demoLoginAction({}, fd)).error).toMatch(/switched off/);
  expect((await resetDemoFromLoginAction()).error).toMatch(/switched off/);
  expect(startSession).not.toHaveBeenCalled();
  expect(resetDemo).not.toHaveBeenCalled();
});

test("without DEMO_MODE even the admin reset refuses (a real launch must not be wipeable)", async () => {
  vi.stubEnv("DEMO_MODE", "");
  const { resetDemoAction } = await import("./demo");
  expect((await resetDemoAction()).error).toMatch(/switched off/);
  expect(resetDemo).not.toHaveBeenCalled();
});

test("with DEMO_MODE=1 both work", async () => {
  vi.stubEnv("DEMO_MODE", "1");
  const { demoLoginAction } = await import("./auth");
  const { resetDemoFromLoginAction, resetDemoAction } = await import("./demo");
  expect((await resetDemoAction()).message).toMatch(/back to the start/);
  const fd = new FormData();
  fd.set("role", "Admin");
  await expect(demoLoginAction({}, fd)).rejects.toThrow("REDIRECT");
  expect(startSession).toHaveBeenCalled();
  expect((await resetDemoFromLoginAction()).message).toMatch(/back to the start/);
});
