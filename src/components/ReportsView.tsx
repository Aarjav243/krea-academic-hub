"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Heading, Pill, SimpleSelect, Text } from "./ui";
import SortableTable, { type Column } from "./SortableTable";
import { toCsv } from "@/lib/attendance-view";
import { saveTextFile } from "@/lib/download";

type Row = { key: string; studentId: number; sectionId: number; name: string; rollNo: string; course: string; section: string; discipline: string; pct: number; attended: number; held: number };
type Summary = { sectionId: number; name: string; students: number; held: number; average: number | null; below: number };
type Props = {
  rows: Row[]; summary: Summary[]; canFilterByDiscipline: boolean;
  disciplines: { code: string; name: string }[]; sections: { id: number; name: string }[];
  selected: { discipline: string; sectionId: number | null };
};

// "Students below 75%" and a per-course summary, with filters for discipline and course section. The filters change the address, so the server re-checks permission.
export default function ReportsView({ rows, summary, canFilterByDiscipline, disciplines, sections, selected }: Props) {
  const router = useRouter();
  const go = (next: { discipline?: string; sectionId?: string }) => {
    const q = new URLSearchParams();
    const d = next.discipline ?? selected.discipline;
    const s = next.sectionId ?? (selected.sectionId ? String(selected.sectionId) : "");
    if (d) q.set("discipline", d);
    if (s) q.set("section", s);
    router.push(`/admin/reports${q.size ? `?${q}` : ""}`);
  };
  const columns: Column<Row>[] = [
    { id: "name", label: "Student", render: (r) => <><Text weight="bold">{r.name}</Text><br /><Text size="small" color="secondary">{r.rollNo}</Text></>, sortValue: (r) => r.name },
    { id: "course", label: "Course", render: (r) => <Link href={`/courses/${r.sectionId}/attendance`}>{r.course} {r.section}</Link>, sortValue: (r) => r.course },
    { id: "discipline", label: "Discipline", render: (r) => r.discipline, sortValue: (r) => r.discipline },
    { id: "attended", label: "Attended", render: (r) => `${r.attended} of ${r.held}` },
    { id: "pct", label: "Attendance", render: (r) => <Pill color="danger">{r.pct}%</Pill>, sortValue: (r) => r.pct },
  ];
  const sumCols: Column<Summary>[] = [
    { id: "name", label: "Course", render: (s) => <Link href={`/courses/${s.sectionId}/attendance`}>{s.name}</Link>, sortValue: (s) => s.name },
    { id: "students", label: "Students", render: (s) => s.students, sortValue: (s) => s.students },
    { id: "held", label: "Classes held", render: (s) => s.held, sortValue: (s) => s.held },
    { id: "avg", label: "Average", render: (s) => (s.average === null ? "" : `${s.average}%`), sortValue: (s) => s.average ?? -1 },
    { id: "below", label: "Below 75%", render: (s) => s.below, sortValue: (s) => s.below },
  ];
  const download = () => {
    const csv = toCsv(["Student", "Roll no", "Course", "Section", "Discipline", "Attended", "Held", "Attendance %"], rows.map((r) => [r.name, r.rollNo, r.course, r.section, r.discipline, String(r.attended), String(r.held), String(r.pct)]));
    saveTextFile(csv, "students-below-75.csv", "text/csv");
  };
  return (
    <>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", margin: "0 0 16px" }}>
        {canFilterByDiscipline && (
          <SimpleSelect renderLabel="Discipline" value={selected.discipline || "ALL"} onChange={(_e, d) => go({ discipline: d.value === "ALL" ? "" : String(d.value) })} width="16rem">
            <SimpleSelect.Option id="ALL" value="ALL">All disciplines</SimpleSelect.Option>
            {disciplines.map((d) => <SimpleSelect.Option key={d.code} id={`d-${d.code}`} value={d.code}>{d.name}</SimpleSelect.Option>)}
          </SimpleSelect>
        )}
        <SimpleSelect renderLabel="Course section" value={selected.sectionId ? String(selected.sectionId) : "ALL"} onChange={(_e, d) => go({ sectionId: d.value === "ALL" ? "" : String(d.value) })} width="22rem">
          <SimpleSelect.Option id="ALL" value="ALL">All courses</SimpleSelect.Option>
          {sections.map((s) => <SimpleSelect.Option key={s.id} id={`s-${s.id}`} value={String(s.id)}>{s.name}</SimpleSelect.Option>)}
        </SimpleSelect>
        <Button onClick={download} interaction={rows.length ? "enabled" : "disabled"}>Download CSV</Button>
      </div>
      <Heading level="h2" margin="0 0 small">Students below 75%</Heading>
      {rows.length ? <SortableTable caption="Students below 75%" columns={columns} rows={rows} rowKey={(r) => r.key} pageSize={20} /> : <Text as="p" color="secondary">No student is below 75% here.</Text>}
      <Heading level="h2" margin="large 0 small">Attendance by course</Heading>
      <SortableTable caption="Attendance by course" columns={sumCols} rows={summary} rowKey={(s) => s.sectionId} pageSize={20} />
    </>
  );
}
