import bcrypt from "bcryptjs";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { db } from "./db";
import { checkCredentials, hashPassword } from "./credentials";

const email = `cred-test-${Date.now()}@demo.krea-hub.test`;
let id = 0;

beforeAll(async () => {
  const u = await db.user.create({ data: { email, name: "Cred Test", passwordHash: await hashPassword("right-pw") } });
  id = u.id;
});
afterAll(async () => {
  await db.user.delete({ where: { id } });
});

test("right password returns the user id", async () => {
  expect(await checkCredentials(email, "right-pw")).toBe(id);
});

test("email is not case sensitive", async () => {
  expect(await checkCredentials(email.toUpperCase(), "right-pw")).toBe(id);
});

test("wrong password or unknown email returns null", async () => {
  expect(await checkCredentials(email, "wrong-pw")).toBeNull();
  expect(await checkCredentials("nobody@demo.krea-hub.test", "right-pw")).toBeNull();
});

test("an unknown email still costs one password check, so the timing does not show which emails exist", async () => {
  const compare = vi.spyOn(bcrypt, "compare");
  await checkCredentials("nobody@demo.krea-hub.test", "x");
  expect(compare).toHaveBeenCalledTimes(1);
  compare.mockRestore();
});

test("the password is stored hashed", async () => {
  const u = await db.user.findUniqueOrThrow({ where: { id } });
  expect(u.passwordHash).not.toContain("right-pw");
});
