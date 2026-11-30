import { describe, expect, test } from "vitest";
import { db } from "./db";

// No rows needed: the guard must throw before the query reaches the database.
const nope = /append-only/;

describe("append-only tables refuse update and delete", () => {
  const tables = [
    ["gradeEntry", db.gradeEntry],
    ["attendanceEntry", db.attendanceEntry],
    ["finalGradeEntry", db.finalGradeEntry],
    ["enrollmentChange", db.enrollmentChange],
    ["changeLog", db.changeLog],
  ] as const;

  for (const [name, table] of tables) {
    test(`${name}: update, upsert, delete`, async () => {
      const t = table as unknown as Record<string, (args: unknown) => Promise<unknown>>;
      await expect(t.update({ where: { id: 1 }, data: {} })).rejects.toThrow(nope);
      await expect(t.updateMany({ data: {} })).rejects.toThrow(nope);
      await expect(t.upsert({ where: { id: 1 }, create: {}, update: {} })).rejects.toThrow(nope);
      await expect(t.delete({ where: { id: 1 } })).rejects.toThrow(nope);
      await expect(t.deleteMany({})).rejects.toThrow(nope);
    });
  }

  test("enrollment: never deleted (a drop is a status change)", async () => {
    await expect(db.enrollment.delete({ where: { id: 1 } })).rejects.toThrow(nope);
    await expect(db.enrollment.deleteMany({})).rejects.toThrow(nope);
  });
});
