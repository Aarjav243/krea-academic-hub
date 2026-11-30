"use client";

import { useState } from "react";
import { Heading, Table, Text } from "./ui";
import { trajectoryLabel } from "@/lib/grades";
import type { TermBlock } from "@/lib/mark-list";

const fmt = (n: number | null) => (n === null ? "–" : n.toFixed(2));

// The mark list (task 2.21): one table per term, with a filter by term and by course type.
export default function MarkList({ terms, types, totalCredits, cgpa }: { terms: TermBlock[]; types: string[]; totalCredits: number; cgpa: number | null }) {
  const [term, setTerm] = useState("");
  const [type, setType] = useState("");
  const shown = terms.filter((t) => !term || String(t.termId) === term);
  return (
    <>
      <div style={{ display: "flex", gap: 16, margin: "0 0 16px" }}>
        <label>Term <select aria-label="Filter by term" value={term} onChange={(e) => setTerm(e.target.value)}><option value="">All terms</option>{terms.map((t) => <option key={t.termId} value={t.termId}>Term {t.number}</option>)}</select></label>
        <label>Course type <select aria-label="Filter by course type" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{types.map((t) => <option key={t}>{t}</option>)}</select></label>
      </div>
      {shown.map((t) => (
        <section key={t.termId} aria-label={`Term ${t.number}`} style={{ margin: "0 0 24px" }}>
          <Heading level="h3" margin="0 0 x-small">Term {t.number}</Heading>
          <Text size="small" color="secondary">{t.name}</Text>
          <Table caption={`Term ${t.number} courses`}>
            <Table.Head>
              <Table.Row>
                <Table.ColHeader id="c">Course</Table.ColHeader>
                <Table.ColHeader id="l">Grade</Table.ColHeader>
                <Table.ColHeader id="cr">Credits</Table.ColHeader>
                <Table.ColHeader id="tr">Trajectory</Table.ColHeader>
              </Table.Row>
            </Table.Head>
            <Table.Body>
              {t.rows.filter((r) => !type || r.type === type).map((r) => (
                <Table.Row key={r.enrollmentId} id={`attempt-${r.enrollmentId}`}>
                  <Table.Cell>{r.code} {r.title}<br /><Text size="small" color="secondary">{r.type}</Text></Table.Cell>
                  <Table.Cell>
                    {r.letter ?? "In progress"}
                    {r.retakenBy !== null && <> <a href={`#attempt-${r.retakenBy}`}>Retaken</a></>}
                  </Table.Cell>
                  <Table.Cell>{r.credits}</Table.Cell>
                  <Table.Cell>{r.trajectory ? trajectoryLabel(r.trajectory) : "–"}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
          <Text weight="bold" as="p">Term {t.number} Credits : {t.credits} | TGPA : {fmt(t.tgpa)}</Text>
        </section>
      ))}
      <Text weight="bold" as="p">Total Credits : {totalCredits} | CGPA : {fmt(cgpa)}</Text>
    </>
  );
}
