import { unstable_doesMiddlewareMatch as matches } from "next/experimental/testing/server";
import { expect, test } from "vitest";
import { config } from "./proxy";

test("the login page is open, but a path that only starts with 'login' is still checked", () => {
  expect(matches({ config, url: "/login" })).toBe(false);
  expect(matches({ config, url: "/login/" })).toBe(false);
  expect(matches({ config, url: "/login-anything" })).toBe(true);
  expect(matches({ config, url: "/loginx/secret" })).toBe(true);
  expect(matches({ config, url: "/courses/1" })).toBe(true);
  expect(matches({ config, url: "/_next/static/a.js" })).toBe(false);
});
