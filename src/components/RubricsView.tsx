"use client";

import Link from "next/link";
import { EmptyState, Heading, Text } from "./ui";
import LinkButton from "./LinkButton";
import type { loadRubrics } from "@/data/rubrics";

type Data = Awaited<ReturnType<typeof loadRubrics>>;

// The course's rubrics, newest first, with where each one is used.
export default function RubricsView({ data }: { data: Data }) {
  const base = `/courses/${data.sectionId}/rubrics`;
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 16px", gap: 12 }}>
        <Heading level="h1">Rubrics</Heading>
        {data.isStaff && <LinkButton href={`${base}/new`}>+ Add Rubric</LinkButton>}
      </div>
      {!data.isStaff ? (
        <EmptyState title="Rubrics are for teachers" message="You can see a rubric on any assignment that uses one." />
      ) : data.items.length ? (
        <ul aria-label="Rubrics" style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--border)", borderRadius: 4 }}>
          {data.items.map((r, i) => (
            <li key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "12px 16px", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <div>
                <Link href={`${base}/${r.id}`} style={{ color: "var(--brand)", fontWeight: 700 }}>{r.title}</Link>
                <div><Text size="small" color="secondary">{r.criteria} {r.criteria === 1 ? "criterion" : "criteria"} · {r.points} pts</Text></div>
              </div>
              <Text size="small" color="secondary">{r.assignments ? `Used by ${r.assignments} ${r.assignments === 1 ? "assignment" : "assignments"}` : "Not used yet"}</Text>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No rubrics yet" message="Add a rubric, then attach it to an assignment or a graded discussion." />
      )}
    </>
  );
}
