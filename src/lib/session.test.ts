import { afterEach, describe, expect, test, vi } from "vitest";
import { sessionSecret, signToken, verifyToken } from "./session";

const secret = "test-secret";
const now = 1_000_000;

describe("signed session token", () => {
  test("round-trips the user id", () => {
    expect(verifyToken(signToken(42, secret, now), secret, now + 1000)).toBe(42);
  });

  test("rejects a changed user id", () => {
    const [, exp, sig] = signToken(42, secret, now).split(".");
    expect(verifyToken(`1.${exp}.${sig}`, secret, now)).toBeNull();
  });

  test("rejects a changed expiry", () => {
    const [id, , sig] = signToken(42, secret, now).split(".");
    expect(verifyToken(`${id}.${now * 9}.${sig}`, secret, now)).toBeNull();
  });

  test("rejects a wrong secret, garbage and an expired token", () => {
    const t = signToken(42, secret, now, 1000);
    expect(verifyToken(t, "other-secret", now)).toBeNull();
    expect(verifyToken("nonsense", secret, now)).toBeNull();
    expect(verifyToken("", secret, now)).toBeNull();
    expect(verifyToken(t, secret, now + 1001)).toBeNull();
  });
});

describe("session secret", () => {
  afterEach(() => vi.unstubAllEnvs());

  test("production without SESSION_SECRET refuses to start", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "");
    expect(() => sessionSecret()).toThrow(/SESSION_SECRET/);
  });

  test("production with SESSION_SECRET uses it; dev falls back to the demo default", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "abc");
    expect(sessionSecret()).toBe("abc");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SESSION_SECRET", "");
    expect(sessionSecret()).toContain("demo");
  });
});
