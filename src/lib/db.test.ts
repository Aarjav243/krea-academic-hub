import { expect, test } from "vitest";
import { db } from "./db";

test("database is reachable", async () => {
  expect(await db.demoSettings.count()).toBeGreaterThanOrEqual(0);
});
