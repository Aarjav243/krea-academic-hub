import { afterEach, expect, test, vi } from "vitest";

const set = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ set, get: vi.fn(), delete: vi.fn() }) }));
vi.mock("./db", () => ({ db: {} }));

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

test("the session cookie is Secure in production and still works over plain http in dev", async () => {
  const { startSession } = await import("./auth");
  vi.stubEnv("SESSION_SECRET", "s");
  vi.stubEnv("NODE_ENV", "production");
  await startSession(1);
  expect(set.mock.calls[0][2]).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax" });
  vi.stubEnv("NODE_ENV", "development");
  await startSession(1);
  expect(set.mock.calls[1][2]).toMatchObject({ secure: false });
});
