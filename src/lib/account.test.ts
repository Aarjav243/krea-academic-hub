import { expect, test } from "vitest";
import { NOTICE_KINDS, cleanProfile, fakeQr, keepNotices, offKinds } from "./account";

test("a turned-off kind is dropped, other kinds stay", () => {
  const rows = [{ userId: 1, kind: "graded" }, { userId: 1, kind: "announcement" }, { userId: 2, kind: "graded" }];
  const off = new Map([[1, new Set(["graded"])]]);
  expect(keepNotices(rows, off)).toEqual([{ userId: 1, kind: "announcement" }, { userId: 2, kind: "graded" }]);
});

test("the saved list of off kinds ignores unknown names and blanks", () => {
  expect([...offKinds("graded,,nonsense,announcement")].sort()).toEqual(["announcement", "graded"]);
  expect(offKinds("").size).toBe(0);
});

test("every kind the site sends has a label", () => {
  const kinds = NOTICE_KINDS.map((k) => k.kind);
  for (const k of ["new_assignment", "graded", "announcement", "announcement_reply", "leave_decision", "shared_content", "report", "feedback_reminder"]) expect(kinds).toContain(k);
});

test("profile: trims, limits length, keeps only web links", () => {
  const p = cleanProfile({ pronouns: "  she/her ", bio: "x".repeat(600), links: [{ title: "Site", url: "https://a.test" }, { title: "Bad", url: "javascript:alert(1)" }, { title: "", url: "http://b.test" }] });
  expect(p.pronouns).toBe("she/her");
  expect(p.bio).toHaveLength(500);
  expect(p.links).toEqual([{ title: "Site", url: "https://a.test" }, { title: "http://b.test", url: "http://b.test" }]);
  expect(cleanProfile({ pronouns: "", bio: "", links: Array.from({ length: 9 }, (_, i) => ({ title: `l${i}`, url: "https://a.test" })) }).links).toHaveLength(5);
});

test("the fake QR is a square grid, the same for the same person and different for another", () => {
  const a = fakeQr(7);
  expect(a).toHaveLength(25);
  expect(a.every((r) => r.length === 25)).toBe(true);
  expect(fakeQr(7)).toEqual(a);
  expect(fakeQr(8)).not.toEqual(a);
  expect(a[0].slice(0, 7).every(Boolean)).toBe(true); // finder square corner
});
