// Turns attendance cells into plain text rows for the tables and the CSV file. Pure: safe to import anywhere.
import type { Cell } from "./attendance-data";
import { csvCell } from "./csv";
import { fmtDate, fmtDateTime, fmtTime } from "./format";

export type ReportRow = {
  key: string;
  course?: string; // set on the student's all-courses report
  date: string;
  time: string;
  status: "PRESENT" | "ABSENT" | "LEAVE";
  source: string; // Biometric, Manual, or "No punch"
  device: string;
  punchedAt: string;
  runningPct: string;
  note: string; // who changed it and why
};

export const sourceLabel = (c: Pick<Cell, "source" | "status" | "rawStatus">) =>
  c.source === "BIOMETRIC" ? "Biometric" : c.source === "MANUAL" ? "Manual" : c.status === "LEAVE" ? "Approved leave" : "No punch";

export function reportRows(cells: Cell[], course?: string, names?: Map<number, string>): ReportRow[] {
  return cells.map((c) => ({
    key: `${course ?? ""}:${c.sessionId}`,
    course,
    date: fmtDate(c.date),
    time: `${fmtTime(c.startsAt)}–${fmtTime(c.endsAt)}`,
    status: c.status,
    source: sourceLabel(c),
    device: c.device ?? "",
    punchedAt: c.punchedAt ? fmtDateTime(c.punchedAt) : "",
    runningPct: c.runningPct === null ? "" : `${c.runningPct}%`,
    note: c.manual ? `${names?.get(c.manual.byId) ?? "Staff"}${c.manual.reason ? `: ${c.manual.reason}` : ""}` : "",
  }));
}

export const toCsv = (head: string[], rows: string[][]) => [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
