import { expect, test } from "vitest";
import { checkCourse, checkDiscipline, checkNewUser, checkTerm, emailFor, nextRoll, sectionCode } from "./admin";

test("a new person needs a name, a valid email and a role", () => {
  expect(checkNewUser({ name: "Asha Rao", email: "asha.rao@demo.krea-hub.test", role: "STUDENT" })).toBeNull();
  expect(checkNewUser({ name: " ", email: "a@b.test", role: "TA" })).toMatch(/name/i);
  expect(checkNewUser({ name: "Asha", email: "not-an-email", role: "TA" })).toMatch(/email/i);
  expect(checkNewUser({ name: "Asha", email: "a@b.test", role: "HOD" as never })).toMatch(/role/i);
});

test("the email is made from the name and made unique", () => {
  expect(emailFor("Asha Rao", new Set())).toBe("asha.rao@demo.krea-hub.test");
  expect(emailFor("Dr. Asha  Rao", new Set(["asha.rao@demo.krea-hub.test"]))).toBe("asha.rao2@demo.krea-hub.test");
  expect(emailFor("Asha Rao", new Set(["asha.rao@demo.krea-hub.test", "asha.rao2@demo.krea-hub.test"]))).toBe("asha.rao3@demo.krea-hub.test");
});

test("the next roll number follows the highest one of that batch", () => {
  expect(nextRoll(2024, ["SIASUG2024-117", "SIASUG2024-009", "SIASUG2025-500"])).toBe("SIASUG2024-118");
  expect(nextRoll(2026, ["SIASUG2024-117"])).toBe("SIASUG2026-001");
});

test("course rules: code, title, credits, seats", () => {
  const ok = { code: "DATA310", title: "Deep Learning", credits: 4, seatLimit: 40 };
  expect(checkCourse(ok)).toBeNull();
  expect(checkCourse({ ...ok, code: "data310" })).toMatch(/code/i);
  expect(checkCourse({ ...ok, code: "D310" })).toMatch(/code/i);
  expect(checkCourse({ ...ok, title: "" })).toMatch(/title/i);
  expect(checkCourse({ ...ok, credits: 0 })).toMatch(/credits/i);
  expect(checkCourse({ ...ok, credits: 2.5 })).toMatch(/credits/i);
  expect(checkCourse({ ...ok, seatLimit: 0 })).toMatch(/seat/i);
});

test("section code follows the Krea pattern", () => {
  expect(sectionCode("DATA202", 2024, 7, "A")).toBe("DATA202_SIASUG 2024-28_T7_A");
  expect(sectionCode("ECON101", 2026, 1, "C")).toBe("ECON101_SIASUG 2026-30_T1_C");
});

test("term rules: both dates, end after start, no overlap", () => {
  const d = (m: number, day: number) => new Date(Date.UTC(2027, m - 1, day));
  const others = [{ start: d(1, 5), end: d(3, 30) }];
  expect(checkTerm({ name: "T2", start: d(4, 5), end: d(6, 30) }, others)).toBeNull();
  expect(checkTerm({ name: "", start: d(4, 5), end: d(6, 30) }, others)).toMatch(/name/i);
  expect(checkTerm({ name: "T2", start: d(6, 30), end: d(4, 5) }, others)).toMatch(/before/i);
  expect(checkTerm({ name: "T2", start: d(3, 1), end: d(6, 30) }, others)).toMatch(/overlap/i);
  expect(checkTerm({ name: "T2", start: new Date("x"), end: d(6, 30) }, others)).toMatch(/dates/i);
});

test("discipline rules: short capital code and a name", () => {
  expect(checkDiscipline({ code: "LING", name: "Linguistics" })).toBeNull();
  expect(checkDiscipline({ code: "ling", name: "Linguistics" })).toMatch(/code/i);
  expect(checkDiscipline({ code: "LING", name: "" })).toMatch(/name/i);
});
