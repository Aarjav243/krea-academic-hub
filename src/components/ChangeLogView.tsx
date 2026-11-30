"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Pagination, SimpleSelect, Text, TextInput } from "./ui";
import DateInput from "./DateInput";
import SortableTable, { type Column } from "./SortableTable";

type Row = { id: number; when: string; who: string; student: string; course: string; type: string; from: string; to: string; reason: string };
type Filters = { person: string; course: string; type: string; from: string; to: string };
type Props = { rows: Row[]; total: number; page: number; pages: number; types: string[]; filters: Filters };

const TYPE_LABEL: Record<string, string> = { attendance: "Attendance", grade: "Grade", final_grade: "Final grade", enrollment: "Enrolment" };

// Who changed what, when and why. Filters and pages are in the address, so the server applies them.
export default function ChangeLogView({ rows, total, page, pages, types, filters }: Props) {
  const router = useRouter();
  const [f, setF] = useState(filters);
  const go = (next: Filters, p = 1) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    if (p > 1) q.set("page", String(p));
    router.push(`/admin/change-log${q.size ? `?${q}` : ""}`);
  };
  const columns: Column<Row>[] = [
    { id: "when", label: "When", render: (r) => r.when },
    { id: "who", label: "Changed by", render: (r) => r.who },
    { id: "student", label: "Student", render: (r) => r.student },
    { id: "course", label: "Course", render: (r) => r.course },
    { id: "type", label: "Record", render: (r) => TYPE_LABEL[r.type] ?? r.type },
    { id: "change", label: "Change", render: (r) => `${r.from || "(none)"} → ${r.to}` },
    { id: "reason", label: "Reason", render: (r) => r.reason },
  ];
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); go(f); }} style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", margin: "0 0 16px" }}>
        <TextInput renderLabel="Person" value={f.person} onChange={(_e, v) => setF({ ...f, person: v })} width="12rem" />
        <TextInput renderLabel="Course code" value={f.course} onChange={(_e, v) => setF({ ...f, course: v })} width="9rem" />
        <SimpleSelect renderLabel="Record" value={f.type || "ALL"} onChange={(_e, d) => setF({ ...f, type: d.value === "ALL" ? "" : String(d.value) })} width="11rem">
          <SimpleSelect.Option id="ALL" value="ALL">All records</SimpleSelect.Option>
          {types.map((t) => <SimpleSelect.Option key={t} id={`t-${t}`} value={t}>{TYPE_LABEL[t] ?? t}</SimpleSelect.Option>)}
        </SimpleSelect>
        <DateInput label="From" value={f.from} onChange={(v) => setF({ ...f, from: v })} />
        <DateInput label="To" value={f.to} onChange={(v) => setF({ ...f, to: v })} />
        <Button type="submit" color="primary">Apply</Button>
        <Button onClick={() => { const empty = { person: "", course: "", type: "", from: "", to: "" }; setF(empty); go(empty); }}>Clear</Button>
      </form>
      <Text as="p" color="secondary">{total} {total === 1 ? "change" : "changes"}</Text>
      <SortableTable caption="Change log" columns={columns} rows={rows} rowKey={(r) => r.id} pageSize={25} />
      {pages > 1 && (
        <Pagination variant="compact" labelNext="Next page" labelPrev="Previous page" margin="small 0 0">
          {Array.from({ length: pages }, (_, i) => i + 1)
            .filter((n) => Math.abs(n - page) <= 3 || n === 1 || n === pages)
            .map((n) => <Pagination.Page key={n} current={n === page} onClick={() => go(filters, n)}>{n}</Pagination.Page>)}
        </Pagination>
      )}
    </>
  );
}
