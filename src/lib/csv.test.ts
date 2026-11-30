import { expect, test } from "vitest";
import { csvCell } from "./csv";
import { toCsv as gradebookCsv } from "./gradebook";
import { toCsv as attendanceCsv } from "./attendance-view";

test("text that Excel would run as a formula gets a leading quote", () => {
  for (const bad of ["=1+1", "+1+1", "-cmd|' /C calc'!A0", "@SUM(A1)", "\tx", "\rx"]) expect(csvCell(bad)).toMatch(/^"?'/);
  expect(csvCell("=1+1")).toBe("'=1+1");
});

test("real numbers and ordinary text are left alone", () => {
  expect(csvCell(-5)).toBe("-5");
  expect(csvCell(9.5)).toBe("9.5");
  expect(csvCell("-5")).toBe("-5");
  expect(csvCell("85.5%")).toBe("85.5%");
  expect(csvCell("Meera Iyer")).toBe("Meera Iyer");
});

test("quotes, commas and line breaks are still wrapped", () => {
  expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
  expect(csvCell("=a,b")).toBe(`"'=a,b"`);
});

test("both exports use it", () => {
  expect(gradebookCsv([["Student"], ["=HYPERLINK(1)"]])).toBe("Student\r\n'=HYPERLINK(1)");
  expect(attendanceCsv(["Student"], [["@x"]])).toBe("Student\n'@x\n");
});
