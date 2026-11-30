"use client";

import { useState } from "react";
import { ScreenReaderContent, SortableTable, Text, TextInput } from "./ui";
import { fmtDateTime } from "@/lib/format";
import type { loadGradeHistory } from "@/data/gradebook";

type Row = Awaited<ReturnType<typeof loadGradeHistory>>[number];

// Gradebook History: every grade change, newest first (read only; the log is append-only).
export default function GradeHistoryView({ rows }: { rows: Row[] }) {
  const [q, setQ] = useState("");
  const shown = rows.filter((r) => `${r.student} ${r.grader} ${r.to} ${r.reason}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <div style={{ width: 280, margin: "0 0 12px" }}>
        <TextInput type="search" renderLabel={<ScreenReaderContent>Search history</ScreenReaderContent>} placeholder="Search student, grader or reason" value={q} onChange={(_e, v) => setQ(v)} />
      </div>
      {shown.length === 0 ? <Text as="p">No grade changes yet.</Text> : (
        <SortableTable
          caption="Gradebook history" rows={shown} rowKey={(r) => r.id} pageSize={25}
          columns={[
            { id: "h-at", label: "Date", render: (r) => fmtDateTime(r.at), sortValue: (r) => r.at.getTime() },
            { id: "h-student", label: "Student", render: (r) => r.student, sortValue: (r) => r.student },
            { id: "h-grader", label: "Grader", render: (r) => r.grader, sortValue: (r) => r.grader },
            { id: "h-to", label: "Change", render: (r) => (r.from ? `${r.from} → ${r.to}` : r.to) },
            { id: "h-why", label: "Reason", render: (r) => r.reason || "–" },
          ]}
        />
      )}
    </>
  );
}
