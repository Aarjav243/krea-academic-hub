"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Checkbox, Heading, ScreenReaderContent, SimpleSelect, Table, Text } from "./ui";
import { courseTotal } from "@/lib/gradebook";
import type { loadCourseGrades } from "@/data/gradebook";

type Data = Extract<Awaited<ReturnType<typeof loadCourseGrades>>, { staff: true }>;

// Gradebook > Individual View: one student at a time, with a link to SpeedGrader for each assignment.
export default function IndividualGradebook({ data }: { data: Data }) {
  const [i, setI] = useState(0);
  const [onlyGraded, setOnlyGraded] = useState(true);
  const row = data.rows[i];
  if (!row) return <Text as="p">There are no students in this course yet.</Text>;
  const total = courseTotal(data.assignments.map((a, k) => ({ points: a.points, groupId: a.groupId, score: row.cells[k].score, excused: row.cells[k].excused })), data.groups, data.weighted, onlyGraded).pct;
  return (
    <>
      <div style={{ display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap", margin: "0 0 12px" }}>
        <div style={{ width: 300 }}>
          <SimpleSelect renderLabel={<ScreenReaderContent>Student</ScreenReaderContent>} value={String(i)} onChange={(_e, d) => setI(Number(d.value))}>
            {data.rows.map((r, k) => <SimpleSelect.Option key={r.studentId} id={`s-${r.studentId}`} value={String(k)}>{r.name}</SimpleSelect.Option>)}
          </SimpleSelect>
        </div>
        <Button disabled={i === 0} onClick={() => setI(i - 1)}>Previous student</Button>
        <Button disabled={i === data.rows.length - 1} onClick={() => setI(i + 1)}>Next student</Button>
        <Checkbox label="Calculate based only on graded assignments" checked={onlyGraded} onChange={(e) => setOnlyGraded(e.target.checked)} />
      </div>
      <Heading level="h2" margin="0 0 x-small">{row.name}</Heading>
      <Text as="p">Roll no {row.rollNo || "–"} · Total: <strong>{total == null ? "–" : `${total}%`}</strong></Text>
      <Table caption={`Grades for ${row.name}`}>
        <Table.Head>
          <Table.Row>
            <Table.ColHeader id="ind-a">Assignment</Table.ColHeader>
            <Table.ColHeader id="ind-g">Group</Table.ColHeader>
            <Table.ColHeader id="ind-t">Status</Table.ColHeader>
            <Table.ColHeader id="ind-s">Score</Table.ColHeader>
          </Table.Row>
        </Table.Head>
        <Table.Body>
          {data.assignments.map((a, k) => {
            const c = row.cells[k];
            return (
              <Table.Row key={a.id}>
                <Table.RowHeader><Link href={`/courses/${data.sectionId}/gradebook/speed_grader?assignment=${a.id}&student=${row.studentId}`}>{a.title}</Link></Table.RowHeader>
                <Table.Cell>{data.groups.find((g) => g.id === a.groupId)?.name ?? "–"}</Table.Cell>
                <Table.Cell>{c.tag ? c.tag[0].toUpperCase() + c.tag.slice(1) : ""}</Table.Cell>
                <Table.Cell>{c.excused ? "Excused" : c.score ?? "–"} / {a.points}</Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      </Table>
    </>
  );
}
