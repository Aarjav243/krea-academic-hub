"use client";

import { useState } from "react";
import { Button, Heading, Pill, SimpleSelect, Text, View } from "./ui";
import SortableTable, { type Column } from "./SortableTable";
import StatusPill from "./StatusPill";
import { toCsv, type ReportRow } from "@/lib/attendance-view";
import { saveTextFile } from "@/lib/download";

export type Summary = { present: number; absent: number; leave: number; held: number; pct: number | null; eligible: boolean };

// One student's day-by-day attendance: totals, a status filter, the table, and a CSV download. Used by the course Attendance tab and the Attendance section.
export default function AttendanceReport({ rows, stats, fileName, showCourse = false }: { rows: ReportRow[]; stats: Summary; fileName: string; showCourse?: boolean }) {
  const [filter, setFilter] = useState("ALL");
  const shown = rows.filter((r) => filter === "ALL" || r.status === filter);
  const columns: Column<ReportRow>[] = [
    ...(showCourse ? [{ id: "course", label: "Course", render: (r: ReportRow) => r.course, sortValue: (r: ReportRow) => r.course ?? "" }] : []),
    { id: "date", label: "Date", render: (r) => r.date },
    { id: "time", label: "Time", render: (r) => r.time },
    { id: "status", label: "Status", render: (r) => <StatusPill status={r.status} />, sortValue: (r) => r.status },
    { id: "source", label: "Source", render: (r) => r.source },
    { id: "device", label: "Device", render: (r) => r.device },
    { id: "punch", label: "Punch time", render: (r) => r.punchedAt },
    { id: "pct", label: "Running %", render: (r) => r.runningPct },
    { id: "note", label: "Changed by", render: (r) => r.note },
  ];
  const download = () => {
    const head = [...(showCourse ? ["Course"] : []), "Date", "Time", "Status", "Source", "Device", "Punch time", "Running %", "Changed by"];
    const csv = toCsv(head, shown.map((r) => [...(showCourse ? [r.course ?? ""] : []), r.date, r.time, r.status, r.source, r.device, r.punchedAt, r.runningPct, r.note]));
    saveTextFile(csv, fileName, "text/csv");
  };
  return (
    <>
      <View as="div" margin="0 0 medium">
        <Heading level="h2" margin="0 0 x-small">{stats.pct === null ? "No classes yet" : `${stats.pct}% attendance`}</Heading>
        <Text as="p">
          {stats.present} present, {stats.leave} on leave, {stats.absent} absent, out of {stats.held} classes.{" "}
          {!stats.eligible && <Pill color="danger">Not eligible for final exam</Pill>}
        </Text>
      </View>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-end", margin: "0 0 12px" }}>
        <SimpleSelect renderLabel="Show" value={filter} onChange={(_e, d) => setFilter(String(d.value))} width="12rem">
          <SimpleSelect.Option id="ALL" value="ALL">All classes</SimpleSelect.Option>
          <SimpleSelect.Option id="PRESENT" value="PRESENT">Present</SimpleSelect.Option>
          <SimpleSelect.Option id="ABSENT" value="ABSENT">Absent</SimpleSelect.Option>
          <SimpleSelect.Option id="LEAVE" value="LEAVE">Leave</SimpleSelect.Option>
        </SimpleSelect>
        <Button onClick={download}>Download CSV</Button>
      </div>
      <SortableTable caption="Attendance by class" columns={columns} rows={shown} rowKey={(r) => r.key} pageSize={15} />
    </>
  );
}
