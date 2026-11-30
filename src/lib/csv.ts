// One CSV cell for every export. Text that starts like a formula gets a leading ' so a spreadsheet shows it instead of running it.
// Real numbers (and text that is only a number, like "-5") are left alone.
const FORMULA = /^[=+\-@\t\r]/;
const NUMBER = /^[-+]?\d+(\.\d+)?$/;

export function csvCell(v: string | number) {
  let s = String(v);
  if (typeof v === "string" && FORMULA.test(s) && !NUMBER.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}
